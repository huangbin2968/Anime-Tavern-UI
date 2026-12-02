import { collectAssetReferences } from "./asset-settings.js";
import { IMAGE_MIME_TYPES, MAX_IMAGE_BYTES, validateImageContent } from "./asset-store.js";

const BACKUP_FORMAT = "anime-tavern-ui-backup";
const BACKUP_VERSION = 1;
const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
const ASSET_ID_PATTERN = /^[A-Za-z0-9._-]{1,160}$/;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  if (typeof value !== "string" || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new TypeError("Backup image data is not valid base64.");
  }
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function assertSafeAssetId(id) {
  if (typeof id !== "string" || !ASSET_ID_PATTERN.test(id)) {
    throw new TypeError("Backup contains an invalid image asset ID.");
  }
}

export async function createSettingsBackup(settings, assetStore) {
  if (!isRecord(settings)) throw new TypeError("Settings must be an object.");
  const references = collectAssetReferences(settings);
  const assets = [];
  let totalBytes = 0;

  for (const id of references) {
    assertSafeAssetId(id);
    const record = await assetStore.get(id);
    if (!record?.blob) throw new Error(`Cannot back up missing image asset: ${id}`);
    if (!IMAGE_MIME_TYPES.includes(record.type) || record.blob.size > MAX_IMAGE_BYTES) {
      throw new Error(`Image asset cannot be included in backup: ${id}`);
    }
    await validateImageContent(record.blob);
    const bytes = new Uint8Array(await record.blob.arrayBuffer());
    totalBytes += bytes.byteLength;
    if (totalBytes > MAX_BACKUP_BYTES) throw new RangeError("Backup exceeds the 50 MB size limit.");
    assets.push({
      id,
      type: record.type,
      name: typeof record.name === "string" ? record.name.slice(0, 180) : "",
      data: bytesToBase64(bytes),
    });
  }

  const serialized = JSON.stringify({
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    settings: structuredClone(settings),
    assets,
  });
  if (new TextEncoder().encode(serialized).byteLength > MAX_BACKUP_BYTES) {
    throw new RangeError("Backup exceeds the 50 MB file size limit.");
  }
  return serialized;
}

export async function restoreSettingsBackup(serialized, assetStore) {
  if (typeof serialized !== "string" || serialized.length > MAX_BACKUP_BYTES * 1.5) {
    throw new RangeError("Backup file is invalid or exceeds the 50 MB size limit.");
  }
  if (new TextEncoder().encode(serialized).byteLength > MAX_BACKUP_BYTES) {
    throw new RangeError("Backup file exceeds the 50 MB size limit.");
  }
  const backup = JSON.parse(serialized);
  if (!isRecord(backup) || backup.format !== BACKUP_FORMAT || backup.formatVersion !== BACKUP_VERSION) {
    throw new TypeError("This is not a supported Anime Tavern UI backup.");
  }
  if (!isRecord(backup.settings) || !Array.isArray(backup.assets)) {
    throw new TypeError("Backup is missing settings or image assets.");
  }

  const referencedIds = collectAssetReferences(backup.settings);
  const payloads = new Map();
  let totalBytes = 0;
  for (const asset of backup.assets) {
    if (!isRecord(asset)) throw new TypeError("Backup contains an invalid image record.");
    assertSafeAssetId(asset.id);
    if (payloads.has(asset.id)) throw new TypeError("Backup contains duplicate image asset IDs.");
    if (!IMAGE_MIME_TYPES.includes(asset.type)) throw new TypeError("Backup contains an unsupported image type.");
    const bytes = base64ToBytes(asset.data);
    totalBytes += bytes.byteLength;
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES || totalBytes > MAX_BACKUP_BYTES) {
      throw new RangeError("Backup image data exceeds the allowed size.");
    }
    payloads.set(asset.id, { ...asset, bytes });
  }
  for (const id of referencedIds) {
    if (!payloads.has(id)) throw new Error(`Backup is missing referenced image asset: ${id}`);
  }

  const idMap = new Map();
  const created = [];
  try {
    for (const id of referencedIds) {
      const asset = payloads.get(id);
      const blob = new Blob([asset.bytes], { type: asset.type });
      await validateImageContent(blob);
      const reference = await assetStore.put(blob, { name: asset.name, restoredFrom: id });
      idMap.set(id, reference.id);
      created.push(reference.id);
    }

    function remap(value) {
      if (typeof value === "string" && value.startsWith("asset://")) {
        const oldId = value.slice("asset://".length);
        const newId = idMap.get(oldId);
        if (!newId) throw new Error(`Backup references an unknown image asset: ${oldId}`);
        return `asset://${newId}`;
      }
      if (Array.isArray(value)) return value.map(remap);
      if (isRecord(value)) {
        const result = {};
        for (const [key, child] of Object.entries(value)) {
          if (["__proto__", "prototype", "constructor"].includes(key)) continue;
          result[key] = remap(child);
        }
        return result;
      }
      return value;
    }

    const restoredSettings = remap(structuredClone(backup.settings));
    // Restoring a backup is not fresh consent to read private character or chat data.
    restoredSettings.permissions = {
      ...restoredSettings.permissions,
      characterData: false,
      chatContent: false,
    };
    return restoredSettings;
  } catch (error) {
    await Promise.allSettled(created.map((id) => assetStore.delete(id)));
    throw error;
  }
}

export const SETTINGS_BACKUP_FORMAT = BACKUP_FORMAT;
export const SETTINGS_BACKUP_VERSION = BACKUP_VERSION;
