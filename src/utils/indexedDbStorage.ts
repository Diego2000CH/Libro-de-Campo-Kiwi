import type { AppStateData } from '../types/campo';

const DB_NAME = 'fundo_la_cabana_idb_v1';
const DB_VERSION = 1;
const STORE_NAME = 'orchard_snapshots';
const STATE_KEY = 'current_state';

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openOrchardDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('IndexedDB not available'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
  });
}

export async function saveStateToIndexedDb(data: AppStateData): Promise<boolean> {
  if (!isIndexedDbAvailable()) return false;
  try {
    const db = await openOrchardDb();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(
        {
          savedAt: new Date().toISOString(),
          state: data,
        },
        STATE_KEY
      );
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    });
  } catch {
    return false;
  }
}

export async function loadStateFromIndexedDb(): Promise<AppStateData | null> {
  if (!isIndexedDbAvailable()) return null;
  try {
    const db = await openOrchardDb();
    return await new Promise<AppStateData | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => {
        const res = req.result as { state?: AppStateData } | AppStateData | undefined;
        db.close();
        if (res && typeof res === 'object' && 'state' in res && res.state) {
          resolve(res.state);
        } else if (res && typeof res === 'object' && 'explotacion' in res) {
          resolve(res as AppStateData);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}

export async function getDeviceStorageEstimate(): Promise<{
  supported: boolean;
  usageBytes?: number;
  quotaBytes?: number;
}> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      return {
        supported: true,
        usageBytes: est.usage,
        quotaBytes: est.quota,
      };
    }
  } catch {
    // Ignorar en navegadores sin API storage.estimate
  }
  return { supported: false };
}
