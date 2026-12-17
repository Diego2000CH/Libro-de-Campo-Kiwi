import { NivelAcceso, UsuarioPredio } from '../types/campo';
import { getNivelAcceso } from '../utils/permissions';

export const SHARED_ORCHARD_ID = 'fundo-la-cabana';
export const SHARED_ORCHARD_SQL_UID = 'shared-orchard-fundo-la-cabana';
export const BOOTSTRAPPED_ADMIN_EMAIL = 'diegopereiraramirez@gmail.com';

export type SharedMemberRole =
  | 'administrador'
  | 'editor_campo'
  | 'editor_selectivo'
  | 'solo_lectura';

export function normalizeEmail(email?: string | null): string {
  return (email || '').trim().toLowerCase();
}

export function isValidEmailAddress(email?: string | null): boolean {
  const norm = normalizeEmail(email);
  return norm.length >= 3 && norm.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm);
}

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  return normalizeEmail(email) === BOOTSTRAPPED_ADMIN_EMAIL;
}

export async function emailToMemberId(email: string): Promise<string> {
  const norm = normalizeEmail(email);
  const encoded = new TextEncoder().encode(norm);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function mapNivelAccesoToSharedRole(nivel: NivelAcceso): SharedMemberRole {
  switch (nivel) {
    case 'admin':
      return 'administrador';
    case 'editor_campo':
      return 'editor_campo';
    case 'editor_selectivo':
      return 'editor_selectivo';
    case 'solo_lectura':
    default:
      return 'solo_lectura';
  }
}

export function mapSharedRoleToNivelAcceso(role?: string | null): NivelAcceso {
  switch (role) {
    case 'administrador':
      return 'admin';
    case 'editor_campo':
      return 'editor_campo';
    case 'editor_selectivo':
      return 'editor_selectivo';
    case 'solo_lectura':
    default:
      return 'solo_lectura';
  }
}

export function findAuthorizedUsuarioByEmail(
  usuarios: UsuarioPredio[],
  email?: string | null
): UsuarioPredio | undefined {
  const norm = normalizeEmail(email);
  if (!norm) return undefined;
  return usuarios.find((u) => normalizeEmail(u.email) === norm);
}

export function resolveGoogleUserPredio(params: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  usuarios: UsuarioPredio[];
  firestoreMemberRole?: SharedMemberRole | null;
}): { authorized: true; user: UsuarioPredio } | { authorized: false; email: string } {
  const emailNorm = normalizeEmail(params.email);
  const matched = findAuthorizedUsuarioByEmail(params.usuarios, emailNorm);

  if (isBootstrappedAdminEmail(emailNorm)) {
    const adminTemplate =
      matched || params.usuarios.find((u) => getNivelAcceso(u) === 'admin');
    return {
      authorized: true,
      user: {
        ...(adminTemplate || {
          id: `fb-${params.uid.slice(0, 12)}`,
          rut: 'Google Admin',
          password: '',
          rol: 'administrador',
          nivelAcceso: 'admin',
          carnetSAGVigente: true,
          telefono: '',
          cargo: 'Administrador General de Campo',
        }),
        nombre: params.displayName?.trim() || adminTemplate?.nombre || 'Diego Pereira (Admin)',
        email: emailNorm,
        rol: 'administrador',
        nivelAcceso: 'admin',
      },
    };
  }

  if (matched) {
    return {
      authorized: true,
      user: {
        ...matched,
        nombre: params.displayName?.trim() || matched.nombre,
        email: emailNorm,
      },
    };
  }

  if (params.firestoreMemberRole) {
    const nivel = mapSharedRoleToNivelAcceso(params.firestoreMemberRole);
    return {
      authorized: true,
      user: {
        id: `fb-${params.uid.slice(0, 12)}`,
        nombre: params.displayName?.trim() || emailNorm.split('@')[0] || 'Usuario Google',
        rut: 'Google Auth',
        email: emailNorm,
        password: '',
        rol:
          nivel === 'admin'
            ? 'administrador'
            : nivel === 'editor_campo'
            ? 'encargado_campo'
            : 'solo_lectura',
        nivelAcceso: nivel,
        carnetSAGVigente: false,
        telefono: '',
        cargo: 'Miembro Autorizado Google',
      },
    };
  }

  return {
    authorized: false,
    email: emailNorm,
  };
}

export const SESSION_USER_KEY = 'fundo_session_user';
export const SESSION_AUTH_METHOD_KEY = 'fundo_auth_method';
export type AuthSessionMethod = 'google' | 'local';

const AUTH_IN_PROGRESS_WINDOW_KEY = '__FUNDO_AUTH_IN_PROGRESS_AT__';
const AUTH_IN_PROGRESS_MAX_MS = 90_000;

export function sanitizeSessionUser(user: UsuarioPredio): UsuarioPredio {
  return {
    ...user,
    password: '',
  };
}

export function writeStoredSession(
  user: UsuarioPredio,
  method: AuthSessionMethod
): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(sanitizeSessionUser(user)));
    sessionStorage.setItem(SESSION_AUTH_METHOD_KEY, method);
  } catch {
    // Ignorar errores de sessionStorage en modo privado
  }
}

export function clearStoredSession(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(SESSION_USER_KEY);
    sessionStorage.removeItem(SESSION_AUTH_METHOD_KEY);
  } catch {
    // Ignorar errores de sessionStorage en modo privado
  }
}

export function readStoredSession(): {
  user: UsuarioPredio;
  method: AuthSessionMethod;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const rawUser = sessionStorage.getItem(SESSION_USER_KEY);
    const rawMethod = sessionStorage.getItem(SESSION_AUTH_METHOD_KEY);
    if (!rawUser) {
      return null;
    }
    if (rawMethod !== 'google' && rawMethod !== 'local') {
      // Sesiones heredadas sin método explícito verificado se descartan para exigir credenciales
      clearStoredSession();
      return null;
    }
    const parsed = JSON.parse(rawUser) as Partial<UsuarioPredio> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.id !== 'string' ||
      !parsed.id.trim() ||
      typeof parsed.nombre !== 'string' ||
      !parsed.nombre.trim()
    ) {
      clearStoredSession();
      return null;
    }
    return {
      user: sanitizeSessionUser(parsed as UsuarioPredio),
      method: rawMethod,
    };
  } catch {
    clearStoredSession();
    return null;
  }
}

export function hasActiveStoredSession(): boolean {
  return readStoredSession() !== null;
}

export function setGlobalAuthInProgress(active: boolean): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as Record<string, unknown>;
  if (active) {
    win[AUTH_IN_PROGRESS_WINDOW_KEY] = Date.now();
  } else {
    delete win[AUTH_IN_PROGRESS_WINDOW_KEY];
  }
}

export function isGlobalAuthInProgress(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as Record<string, unknown>;
  const startedAt = win[AUTH_IN_PROGRESS_WINDOW_KEY];
  if (typeof startedAt !== 'number' || !Number.isFinite(startedAt)) return false;
  if (Date.now() - startedAt > AUTH_IN_PROGRESS_MAX_MS) {
    delete win[AUTH_IN_PROGRESS_WINDOW_KEY];
    return false;
  }
  return true;
}

