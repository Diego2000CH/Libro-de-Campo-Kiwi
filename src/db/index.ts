import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isSqlConfigured(): boolean {
  const hasConnString = Boolean(process.env.DATABASE_URL?.trim());
  const hasDiscrete = Boolean(process.env.SQL_HOST?.trim() && process.env.SQL_DB_NAME?.trim());
  return hasConnString || hasDiscrete;
}

export function isTransientSqlConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { code?: string; message?: string; cause?: unknown };
  const code = String(anyErr.code || '');
  const msg = String(anyErr.message || '').toLowerCase();

  if (
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === 'EPIPE' ||
    code === '57P01' || // admin_shutdown
    code === '57P02' || // crash_shutdown
    code === '57P03' || // cannot_connect_now (starting up / scaling from zero)
    code === '08003' || // connection_does_not_exist
    code === '08006' // connection_failure
  ) {
    return true;
  }

  if (
    msg.includes('connection terminated unexpectedly') ||
    msg.includes('connection terminated') ||
    msg.includes('client has encountered a connection error') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('socket hang up') ||
    msg.includes('the database system is starting up')
  ) {
    return true;
  }

  if (anyErr.cause && anyErr.cause !== err) {
    return isTransientSqlConnectionError(anyErr.cause);
  }

  return false;
}

export async function withSqlRetry<T>(operation: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries && isTransientSqlConnectionError(error)) {
        const delayMs = 350 * (attempt + 1);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    const useSsl =
      process.env.SQL_SSL === 'true' ||
      (databaseUrl ? /sslmode=require|render\.com/i.test(databaseUrl) : false);

    global._postgresPool = new Pool(
      databaseUrl
        ? {
            connectionString: databaseUrl,
            ssl: useSsl ? { rejectUnauthorized: false } : undefined,
            max: 10,
            idleTimeoutMillis: 15000,
            connectionTimeoutMillis: 20000,
            keepAlive: true,
            keepAliveInitialDelayMillis: 10000,
            allowExitOnIdle: true,
          }
        : {
            host: process.env.SQL_HOST,
            user: process.env.SQL_USER,
            password: process.env.SQL_PASSWORD,
            database: process.env.SQL_DB_NAME,
            max: 10,
            idleTimeoutMillis: 15000,
            connectionTimeoutMillis: 20000,
            keepAlive: true,
            keepAliveInitialDelayMillis: 10000,
            allowExitOnIdle: true,
          }
    );

    global._postgresPool.on('error', (err) => {
      if (isTransientSqlConnectionError(err)) {
        // pg.Pool automatically discards broken idle clients and opens a fresh one on the next query
        console.warn('Idle SQL pool client closed by server; pool will reconnect automatically.');
        return;
      }
      const message = err instanceof Error ? err.message : String(err);
      console.error('SQL pool error:', message);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
