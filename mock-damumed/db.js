const KMIS_DB_NAME = "AqbobekKmisDB";
const KMIS_DB_VERSION = 1;
const KMIS_SNAPSHOT_KEY = "main";

function openKmisDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB недоступен"));
      return;
    }

    const request = indexedDB.open(KMIS_DB_NAME, KMIS_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("snapshots")) db.createObjectStore("snapshots", { keyPath: "id" });
      if (!db.objectStoreNames.contains("auditLogs")) db.createObjectStore("auditLogs", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function withStore(storeName, mode, callback) {
  return openKmisDatabase().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const result = callback(store);
        tx.oncomplete = () => {
          db.close();
          resolve(result);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      })
  );
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

window.KmisDB = {
  async loadSnapshot() {
    const row = await withStore("snapshots", "readonly", (store) => requestToPromise(store.get(KMIS_SNAPSHOT_KEY)));
    return row?.data || null;
  },

  async saveSnapshot(data) {
    const payload = {
      id: KMIS_SNAPSHOT_KEY,
      data,
      updatedAt: new Date().toISOString(),
    };
    await withStore("snapshots", "readwrite", (store) => store.put(payload));
  },

  async appendAuditLog(entry) {
    await withStore("auditLogs", "readwrite", (store) => store.put(entry));
  },

  async loadAuditLogs() {
    return withStore("auditLogs", "readonly", (store) => requestToPromise(store.getAll()));
  },
};
