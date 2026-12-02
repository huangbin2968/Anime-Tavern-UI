const DATABASE_NAME = "anime-tavern-ui-assets";
const DATABASE_VERSION = 2;
const OBJECT_STORE = "assets";
const TRASH_STORE = "asset-trash";
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_MIME_TYPES = Object.freeze([
  "image/png", "image/jpeg", "image/webp", "image/gif",
]);

export function validateImageAsset(file, { allowedTypes = IMAGE_MIME_TYPES, maxBytes = MAX_IMAGE_BYTES } = {}) {
  if (!file || typeof file !== "object") throw new TypeError("An image file is required.");
  if (!allowedTypes.includes(file.type)) throw new TypeError("Unsupported image format.");
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > maxBytes) {
    throw new RangeError(`Image size must be between 1 byte and ${maxBytes} bytes.`);
  }
  return true;
}


export async function validateImageContent(file) {
  if (typeof file.arrayBuffer !== "function") throw new TypeError("Image content cannot be inspected.");
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const starts = (...signature) => signature.every((value, index) => bytes[index] === value);
  let valid = false;
  if (file.type === "image/png") valid = starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (file.type === "image/jpeg") valid = starts(0xff, 0xd8, 0xff);
  if (file.type === "image/gif") {
    const header = String.fromCharCode(...bytes.slice(0, 6));
    valid = header === "GIF87a" || header === "GIF89a";
  }
  if (file.type === "image/webp") {
    valid = String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
      && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  if (!valid) throw new TypeError("Image content does not match its declared format.");
  return true;
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB request failed."));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || new Error("IndexedDB transaction aborted."));
    transaction.onerror = () => reject(transaction.error || new Error("IndexedDB transaction failed."));
  });
}

export async function openAssetDatabase(indexedDBImpl = globalThis.indexedDB) {
  if (!indexedDBImpl?.open) throw new Error("IndexedDB is unavailable in this host.");
  const request = indexedDBImpl.open(DATABASE_NAME, DATABASE_VERSION);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains(OBJECT_STORE)) {
      db.createObjectStore(OBJECT_STORE, { keyPath: "id" });
    }
    if (!db.objectStoreNames.contains(TRASH_STORE)) {
      db.createObjectStore(TRASH_STORE, { keyPath: "id" });
    }
  };
  const db = await requestResult(request);
  return {
    async put(record) {
      const tx = db.transaction(OBJECT_STORE, "readwrite");
      tx.objectStore(OBJECT_STORE).put(record);
      await transactionDone(tx);
    },
    async get(id) {
      const tx = db.transaction(OBJECT_STORE, "readonly");
      const result = await requestResult(tx.objectStore(OBJECT_STORE).get(id));
      await transactionDone(tx);
      return result ?? null;
    },
    async delete(id) {
      const tx = db.transaction(OBJECT_STORE, "readwrite");
      tx.objectStore(OBJECT_STORE).delete(id);
      await transactionDone(tx);
    },
    async moveToTrash(id, trashedAt = Date.now()) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction([OBJECT_STORE, TRASH_STORE], "readwrite");
        const assets = tx.objectStore(OBJECT_STORE);
        const trash = tx.objectStore(TRASH_STORE);
        let failure = null;
        tx.oncomplete = () => resolve(true);
        tx.onabort = () => reject(failure || tx.error || new Error("Recycle-bin transaction aborted."));
        tx.onerror = () => reject(failure || tx.error || new Error("Recycle-bin transaction failed."));
        const assetRequest = assets.get(id);
        assetRequest.onsuccess = () => {
          const record = assetRequest.result;
          if (!record) {
            failure = new Error("Asset no longer exists; it was not moved to the recycle bin.");
            tx.abort();
            return;
          }
          const trashRequest = trash.get(id);
          trashRequest.onsuccess = () => {
            if (trashRequest.result) {
              failure = new Error("Asset already exists in the recycle bin.");
              tx.abort();
              return;
            }
            trash.put({ ...record, trashedAt });
            assets.delete(id);
          };
        };
      });
    },
    async listTrash() {
      const tx = db.transaction(TRASH_STORE, "readonly");
      const result = await requestResult(tx.objectStore(TRASH_STORE).getAll());
      await transactionDone(tx);
      return result;
    },
    async restoreFromTrash(id) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction([OBJECT_STORE, TRASH_STORE], "readwrite");
        const assets = tx.objectStore(OBJECT_STORE);
        const trash = tx.objectStore(TRASH_STORE);
        let failure = null;
        let restored = false;
        tx.oncomplete = () => resolve(restored);
        tx.onabort = () => reject(failure || tx.error || new Error("Recycle-bin restore aborted."));
        tx.onerror = () => reject(failure || tx.error || new Error("Recycle-bin restore failed."));
        const trashRequest = trash.get(id);
        trashRequest.onsuccess = () => {
          const record = trashRequest.result;
          if (!record) {
            tx.abort();
            return;
          }
          const assetRequest = assets.get(id);
          assetRequest.onsuccess = () => {
            if (assetRequest.result) {
              failure = new Error("An asset with this identifier already exists; restore was stopped.");
              tx.abort();
              return;
            }
            const { trashedAt, ...restoredRecord } = record;
            assets.put(restoredRecord);
            trash.delete(id);
            restored = true;
          };
        };
      });
    },
    async purgeFromTrash(id) {
      const tx = db.transaction(TRASH_STORE, "readwrite");
      tx.objectStore(TRASH_STORE).delete(id);
      await transactionDone(tx);
      return true;
    },
    async list() {
      const tx = db.transaction(OBJECT_STORE, "readonly");
      const result = await requestResult(tx.objectStore(OBJECT_STORE).getAll());
      await transactionDone(tx);
      return result;
    },
    close() { db.close(); },
  };
}

export function createAssetStore({ database, indexedDBImpl, idFactory } = {}) {
  let databasePromise = database ? Promise.resolve(database) : null;
  const getDatabase = () => {
    databasePromise ??= openAssetDatabase(indexedDBImpl);
    return databasePromise;
  };
  const makeId = idFactory ?? (() => globalThis.crypto?.randomUUID?.()
    ?? `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

  return {
    async put(file, metadata = {}) {
      validateImageAsset(file);
      await validateImageContent(file);
      const id = makeId();
      const record = {
        id,
        blob: file,
        type: file.type,
        size: file.size,
        name: typeof file.name === "string" ? file.name.slice(0, 180) : "",
        createdAt: Date.now(),
        metadata: { ...metadata },
      };
      await (await getDatabase()).put(record);
      return { id, type: record.type, size: record.size, name: record.name };
    },
    async get(id) {
      if (typeof id !== "string" || !id) return null;
      return (await getDatabase()).get(id);
    },
    async delete(id) {
      if (typeof id !== "string" || !id) return false;
      await (await getDatabase()).delete(id);
      return true;
    },
    async moveToTrash(id, trashedAt = Date.now()) {
      if (typeof id !== "string" || !id) throw new TypeError("A valid asset identifier is required.");
      return (await getDatabase()).moveToTrash(id, trashedAt);
    },
    async listTrash() {
      return (await getDatabase()).listTrash();
    },
    async restoreFromTrash(id) {
      if (typeof id !== "string" || !id) return false;
      return (await getDatabase()).restoreFromTrash(id);
    },
    async purgeFromTrash(id) {
      if (typeof id !== "string" || !id) return false;
      return (await getDatabase()).purgeFromTrash(id);
    },
    async list() {
      return (await getDatabase()).list();
    },
    async close() {
      if (databasePromise) (await databasePromise).close?.();
    },
  };
}
