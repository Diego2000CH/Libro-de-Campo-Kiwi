import { initializeApp } from 'firebase/app';
import {
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import appletFirebaseConfig from '../../firebase-applet-config.json';

function cleanEnv(value: string | undefined): string {
  return (value || '').trim().replace(/^["']|["']$/g, '');
}

interface RuntimeFirebaseConfig {
  projectId?: string;
  apiKey?: string;
  authDomain?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

const runtimeCfg: RuntimeFirebaseConfig | null =
  typeof window !== 'undefined'
    ? ((window as unknown as { __FIREBASE_RUNTIME_CONFIG__?: RuntimeFirebaseConfig | null })
        .__FIREBASE_RUNTIME_CONFIG__ ?? null)
    : null;

const envProjectId = cleanEnv(runtimeCfg?.projectId || import.meta.env.VITE_FIREBASE_PROJECT_ID);
const envApiKey = cleanEnv(runtimeCfg?.apiKey || import.meta.env.VITE_FIREBASE_API_KEY);
const envAuthDomain = cleanEnv(runtimeCfg?.authDomain || import.meta.env.VITE_FIREBASE_AUTH_DOMAIN);
const envStorageBucket = cleanEnv(runtimeCfg?.storageBucket || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET);
const envMessagingSenderId = cleanEnv(
  runtimeCfg?.messagingSenderId || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID
);
const envAppId = cleanEnv(runtimeCfg?.appId || import.meta.env.VITE_FIREBASE_APP_ID);
const envDatabaseId = cleanEnv(runtimeCfg?.firestoreDatabaseId || import.meta.env.VITE_FIREBASE_DATABASE_ID);

const useCustomEnvConfig = Boolean(envProjectId && envApiKey);

const resolvedFirebaseConfig = useCustomEnvConfig
  ? {
      projectId: envProjectId,
      apiKey: envApiKey,
      authDomain: envAuthDomain || `${envProjectId}.firebaseapp.com`,
      storageBucket: envStorageBucket || `${envProjectId}.firebasestorage.app`,
      messagingSenderId: envMessagingSenderId,
      appId: envAppId,
      firestoreDatabaseId: envDatabaseId || '(default)',
    }
  : appletFirebaseConfig;

const app = initializeApp({
  apiKey: resolvedFirebaseConfig.apiKey,
  authDomain: resolvedFirebaseConfig.authDomain,
  projectId: resolvedFirebaseConfig.projectId,
  storageBucket: resolvedFirebaseConfig.storageBucket,
  messagingSenderId: resolvedFirebaseConfig.messagingSenderId,
  appId: resolvedFirebaseConfig.appId,
});

const resolvedDatabaseId = (resolvedFirebaseConfig.firestoreDatabaseId || '').trim();
const useNamedDatabase = Boolean(resolvedDatabaseId && resolvedDatabaseId !== '(default)');

// CRITICAL: Include firestoreDatabaseId when targeting named/Enterprise databases.
// Use experimentalAutoDetectLongPolling so Firestore uses fast streaming when available
// and automatically falls back to long-polling behind restrictive proxies, iframes, or iOS Safari.
export const db = (() => {
  try {
    return useNamedDatabase
      ? initializeFirestore(app, { experimentalAutoDetectLongPolling: true }, resolvedDatabaseId)
      : initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
  } catch {
    return useNamedDatabase ? getFirestore(app, resolvedDatabaseId) : getFirestore(app);
  }
})();

export const activeFirebaseProjectId = resolvedFirebaseConfig.projectId;
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

googleAuthProvider.setCustomParameters({
  prompt: 'select_account',
});

export const authPersistenceReady: Promise<void> =
  typeof window !== 'undefined'
    ? setPersistence(auth, browserSessionPersistence).catch((err) => {
        console.warn('No se pudo activar persistencia por sesión de Firebase Auth:', err);
      })
    : Promise.resolve();

async function testConnection(retried = false): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      if (!retried) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        return testConnection(true);
      }
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
