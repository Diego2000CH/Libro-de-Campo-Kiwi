import { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { AppStateData, UsuarioPredio } from '../types/campo';
import { auth, db } from './firebase';
import { compactStateForJsonBin, expandStateFromJsonBin, getUtf8ByteLength } from '../services/cloudSync';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  emailToMemberId,
  isValidEmailAddress,
  mapNivelAccesoToSharedRole,
  normalizeEmail,
  SHARED_ORCHARD_ID,
  SharedMemberRole,
} from './sharedAccess';
import { getNivelAcceso } from '../utils/permissions';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function validateFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline: operando con caché local hasta recuperar conexión.');
      return false;
    }
    return true;
  }
}

// Firestore does not allow undefined property values in native Maps
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        clean[k] = stripUndefined(v);
      }
    }
    return clean as T;
  }
  return value;
}

function sanitizeUid(uid: string): string {
  return uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

function prepareStateDataForFirestore(state: AppStateData): Record<string, unknown> {
  let prepared: Record<string, unknown> = stripUndefined({ ...state }) as unknown as Record<string, unknown>;
  if (getUtf8ByteLength(JSON.stringify(prepared)) > 800_000) {
    prepared = stripUndefined(compactStateForJsonBin(state));
  }
  if (getUtf8ByteLength(JSON.stringify(prepared)) > 960_000) {
    prepared = stripUndefined(
      compactStateForJsonBin(state, { keepAutoCount: 60, stripPushSubs: true, stripPhotos: true })
    );
  }
  return prepared;
}

function extractExplotacionMeta(state: AppStateData) {
  const nombreFundo =
    (state.explotacion?.nombreFundo || 'Fundo La Cabaña').trim().slice(0, 120) || 'Fundo La Cabaña';
  const latitud =
    typeof state.explotacion?.latitud === 'number' &&
    state.explotacion.latitud >= -90 &&
    state.explotacion.latitud <= 90
      ? state.explotacion.latitud
      : -39.628593;
  const longitud =
    typeof state.explotacion?.longitud === 'number' &&
    state.explotacion.longitud >= -180 &&
    state.explotacion.longitud <= 180
      ? state.explotacion.longitud
      : -72.461085;
  return { nombreFundo, latitud, longitud };
}

export async function syncUserProfileToFirestore(user: User): Promise<void> {
  const safeUid = sanitizeUid(user.uid);
  const path = `users/${safeUid}`;
  const ref = doc(db, 'users', safeUid);

  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Usuario').slice(0, 120);
    const email = (user.email || 'usuario@huerto.cl').slice(0, 200);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: safeUid,
        email,
        displayName,
        role: 'usuario',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        email,
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadOrchardFromFirestore(uid: string): Promise<AppStateData | null> {
  const safeUid = sanitizeUid(uid);
  const path = `orchards/${safeUid}`;
  const ref = doc(db, 'orchards', safeUid);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data && data.stateData && typeof data.stateData === 'object') {
      return expandStateFromJsonBin(data.stateData as AppStateData);
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function checkSharedMemberAccessFromFirestore(
  email: string
): Promise<{ activo: boolean; role: SharedMemberRole } | null> {
  if (!isValidEmailAddress(email)) return null;
  const memberId = await emailToMemberId(email);
  const path = `shared_orchards/${SHARED_ORCHARD_ID}/members/${memberId}`;
  const ref = doc(db, 'shared_orchards', SHARED_ORCHARD_ID, 'members', memberId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data && typeof data.role === 'string') {
      return {
        activo: data.activo === true,
        role: data.role as SharedMemberRole,
      };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loadSharedOrchardFromFirestore(): Promise<AppStateData | null> {
  const path = `shared_orchards/${SHARED_ORCHARD_ID}`;
  const ref = doc(db, 'shared_orchards', SHARED_ORCHARD_ID);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data && data.stateData && typeof data.stateData === 'object') {
      return expandStateFromJsonBin(data.stateData as AppStateData);
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSharedOrchardToFirestore(
  user: User,
  state: AppStateData
): Promise<void> {
  const safeUid = sanitizeUid(user.uid);
  const userEmail = normalizeEmail(user.email) || 'usuario@huerto.cl';
  const path = `shared_orchards/${SHARED_ORCHARD_ID}`;
  const ref = doc(db, 'shared_orchards', SHARED_ORCHARD_ID);
  const { nombreFundo, latitud, longitud } = extractExplotacionMeta(state);
  const cleanStateData = prepareStateDataForFirestore(state);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        orchardId: SHARED_ORCHARD_ID,
        ownerId: safeUid,
        ownerEmail: userEmail.slice(0, 200),
        nombreFundo,
        latitud,
        longitud,
        stateData: cleanStateData,
        updatedByUid: safeUid,
        updatedByEmail: userEmail.slice(0, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        nombreFundo,
        latitud,
        longitud,
        stateData: cleanStateData,
        updatedByUid: safeUid,
        updatedByEmail: userEmail.slice(0, 200),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToSharedOrchard(
  onState: (state: AppStateData) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `shared_orchards/${SHARED_ORCHARD_ID}`;
  const ref = doc(db, 'shared_orchards', SHARED_ORCHARD_ID);

  return onSnapshot(
    ref,
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data?.stateData && typeof data.stateData === 'object') {
          onState(expandStateFromJsonBin(data.stateData as AppStateData));
        }
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (structuredErr) {
        if (onError) {
          onError(structuredErr instanceof Error ? structuredErr : new Error(String(structuredErr)));
        }
      }
    }
  );
}

export async function syncSharedMembersToFirestore(
  adminUser: User,
  usuarios: UsuarioPredio[],
  revokedEmails: string[] = []
): Promise<void> {
  const safeUid = sanitizeUid(adminUser.uid);
  const entriesMap = new Map<
    string,
    { email: string; displayName: string; role: SharedMemberRole; activo: boolean }
  >();

  // Siempre garantizar entrada activa del Administrador principal
  entriesMap.set(BOOTSTRAPPED_ADMIN_EMAIL, {
    email: BOOTSTRAPPED_ADMIN_EMAIL,
    displayName: adminUser.displayName?.trim() || 'Administrador Principal',
    role: 'administrador',
    activo: true,
  });

  for (const u of usuarios) {
    const norm = normalizeEmail(u.email);
    if (!isValidEmailAddress(norm)) continue;
    if (norm === BOOTSTRAPPED_ADMIN_EMAIL) continue;
    entriesMap.set(norm, {
      email: norm,
      displayName: (u.nombre || norm.split('@')[0] || 'Usuario').trim().slice(0, 120) || 'Usuario',
      role: mapNivelAccesoToSharedRole(getNivelAcceso(u)),
      activo: true,
    });
  }

  for (const entry of entriesMap.values()) {
    const memberId = await emailToMemberId(entry.email);
    const path = `shared_orchards/${SHARED_ORCHARD_ID}/members/${memberId}`;
    const ref = doc(db, 'shared_orchards', SHARED_ORCHARD_ID, 'members', memberId);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          email: entry.email,
          displayName: entry.displayName,
          role: entry.role,
          activo: entry.activo,
          addedByUid: safeUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          displayName: entry.displayName,
          role: entry.role,
          activo: entry.activo,
          addedByUid: safeUid,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  // Revocación síncrona inmediata para correos eliminados o modificados
  for (const rawRevoked of revokedEmails) {
    const norm = normalizeEmail(rawRevoked);
    if (!isValidEmailAddress(norm) || norm === BOOTSTRAPPED_ADMIN_EMAIL || entriesMap.has(norm)) {
      continue;
    }
    const memberId = await emailToMemberId(norm);
    const path = `shared_orchards/${SHARED_ORCHARD_ID}/members/${memberId}`;
    const ref = doc(db, 'shared_orchards', SHARED_ORCHARD_ID, 'members', memberId);
    try {
      await deleteDoc(ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}
