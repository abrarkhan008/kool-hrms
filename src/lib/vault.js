// IndexedDB vault for large offline-safe storage, 90-day daily snapshots,
// and persisted FileSystemDirectoryHandle (Chrome/Edge office folder auto-save).

const DB_NAME = "kool_hrms_vault_v1";
const DB_VERSION = 1;
const STORE = "vault";

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function vaultGet(key) {
  try {
    const db = await openDb();
    if (!db) return null;
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function vaultSet(key, val) {
  try {
    const db = await openDb();
    if (!db) return false;
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(val, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function vaultKeys(prefix = "") {
  try {
    const db = await openDb();
    if (!db) return [];
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).getAllKeys();
      req.onsuccess = () => {
        const keys = (req.result || []).map(String);
        resolve(prefix ? keys.filter((k) => k.startsWith(prefix)) : keys);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function saveDailyVaultSnapshot(dateKey, slimState) {
  await vaultSet("state_latest", slimState);
  await vaultSet(`daily:${dateKey}`, {
    date: dateKey,
    savedAt: new Date().toISOString(),
    state: slimState,
  });
  // keep up to 90 days in IndexedDB
  const keys = (await vaultKeys("daily:")).sort();
  if (keys.length > 90) {
    try {
      const db = await openDb();
      if (db) {
        const tx = db.transaction(STORE, "readwrite");
        const st = tx.objectStore(STORE);
        keys.slice(0, keys.length - 90).forEach((k) => st.delete(k));
      }
    } catch {
      /* ignore cleanup */
    }
  }
}
