import { auditAssetIntegrity } from "./asset-integrity.js";
import { IMAGE_MIME_TYPES, validateImageContent } from "./asset-store.js";

const SUPPORTED_TYPES = new Set(IMAGE_MIME_TYPES);

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function classifyUsage(paths) {
  const joined = paths.join(" ").toLowerCase();
  if (/portrait|avatar|expression/.test(joined)) return "character";
  if (/scene|background|wallpaper/.test(joined)) return "scene";
  if (/theme/.test(joined)) return "theme";
  return paths.length ? "other" : "unreferenced";
}

function classifyRecord(record) {
  const metadata = isObject(record.metadata) ? record.metadata : {};
  const candidate = [metadata.usage, metadata.category, metadata.ownerType]
    .find((value) => typeof value === "string" && value.trim());
  return candidate ? candidate.trim().slice(0, 80) : "uncategorized";
}

async function digestBlob(blob, cryptoImpl) {
  if (!cryptoImpl?.subtle?.digest || typeof blob?.arrayBuffer !== "function") return null;
  const bytes = await blob.arrayBuffer();
  const digest = await cryptoImpl.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

function validRecordShape(record) {
  return isObject(record)
    && typeof record.id === "string" && record.id.trim() !== ""
    && typeof record.type === "string"
    && Number.isFinite(record.size) && record.size > 0
    && Number.isFinite(record.createdAt)
    && isObject(record.metadata);
}

function validBlob(record) {
  return typeof Blob !== "undefined"
    && record.blob instanceof Blob
    && record.blob.size === record.size
    && record.blob.type === record.type;
}

function usageCounts(audit, records) {
  const paths = new Map(audit.references.map((item) => [item.id, item.paths]));
  const result = {};
  for (const record of records) {
    const usage = classifyUsage(paths.get(record.id) ?? []);
    result[usage] = (result[usage] ?? 0) + 1;
  }
  return result;
}

/**
 * Read-only storage inspection. Any incomplete listing or failed record read
 * marks the report incomplete; callers must not enable cleanup from it.
 */
export async function inspectAssetLibrary({
  assetStore,
  settings,
  cryptoImpl = globalThis.crypto,
  storageEstimate = () => globalThis.navigator?.storage?.estimate?.(),
  batchSize = 8,
  yieldControl = () => new Promise((resolve) => setTimeout(resolve, 0)),
} = {}) {
  if (!assetStore || typeof assetStore.list !== "function" || typeof assetStore.listTrash !== "function") {
    throw new TypeError("A complete asset store with recycle-bin listing is required.");
  }
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 128) {
    throw new RangeError("Asset inspection batch size must be between 1 and 128.");
  }

  const [records, trashRecords] = await Promise.all([assetStore.list(), assetStore.listTrash()]);
  if (!Array.isArray(records) || !Array.isArray(trashRecords)) {
    throw new TypeError("Asset and recycle-bin listings must both be complete arrays.");
  }
  const audit = auditAssetIntegrity(settings, records);
  const activeIds = new Set(records.map((record) => record?.id).filter((id) => typeof id === "string"));
  const issues = [];
  const hashes = new Map();
  const hashFailures = [];
  const typeCounts = {};
  const metadataUsageCounts = {};
  let activeBytes = 0;
  let trashBytes = 0;
  let recoverableTrashBytes = 0;
  let validActive = 0;
  let validTrash = 0;

  for (let offset = 0; offset < records.length; offset += batchSize) {
    const batch = records.slice(offset, offset + batchSize);
    for (const record of batch) {
      if (!validRecordShape(record)) {
        issues.push({ area: "active", id: record?.id ?? null, code: "INVALID_RECORD", message: "素材记录结构或元数据无效。" });
        continue;
      }
      activeBytes += record.size;
      typeCounts[record.type] = (typeCounts[record.type] ?? 0) + 1;
      const usage = classifyRecord(record);
      metadataUsageCounts[usage] = (metadataUsageCounts[usage] ?? 0) + 1;
      if (!SUPPORTED_TYPES.has(record.type)) {
        issues.push({ area: "active", id: record.id, code: "UNSUPPORTED_TYPE", message: "素材类型不在当前支持列表中。" });
        continue;
      }
      if (!validBlob(record)) {
        issues.push({ area: "active", id: record.id, code: "BLOB_METADATA_MISMATCH", message: "Blob 缺失，或其大小/MIME 与记录元数据不一致。" });
        continue;
      }
      try {
        await validateImageContent(record.blob);
      } catch (error) {
        issues.push({ area: "active", id: record.id, code: "BLOB_CONTENT_INVALID", message: error?.message || "素材内容无法通过格式签名检查。" });
        continue;
      }
      validActive += 1;
      try {
        const hash = await digestBlob(record.blob, cryptoImpl);
        if (hash) {
          const key = `${record.type}:${hash}`;
          const matches = hashes.get(key) ?? [];
          matches.push(record.id);
          hashes.set(key, matches);
        }
      } catch (error) {
        hashFailures.push({ id: record.id, message: error?.message || "SHA-256 读取失败" });
      }
    }
    if (offset + batchSize < records.length) await yieldControl();
  }

  const duplicateGroups = [...hashes.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([key, ids]) => ({ type: key.slice(0, key.indexOf(":")), ids: [...ids] }));

  const trashIssues = [];
  for (let offset = 0; offset < trashRecords.length; offset += batchSize) {
    for (const record of trashRecords.slice(offset, offset + batchSize)) {
      if (!validRecordShape(record) || !validBlob(record) || !SUPPORTED_TYPES.has(record.type)
        || !Number.isFinite(record.trashedAt)) {
        trashIssues.push({ id: record?.id ?? null, code: "INVALID_TRASH_RECORD", message: "回收站记录或素材内容无效。" });
        continue;
      }
      try {
        await validateImageContent(record.blob);
      } catch (error) {
        trashIssues.push({ id: record.id, code: "INVALID_TRASH_CONTENT", message: error?.message || "回收站素材内容无法通过格式签名检查。" });
        continue;
      }
      trashBytes += record.size;
      if (activeIds.has(record.id)) {
        trashIssues.push({ id: record.id, code: "RESTORE_ID_CONFLICT", message: "活动素材中已存在相同 ID，当前不可直接恢复。" });
        continue;
      }
      recoverableTrashBytes += record.size;
      validTrash += 1;
    }
    if (offset + batchSize < trashRecords.length) await yieldControl();
  }

  let quota = null;
  let quotaError = null;
  try {
    const estimate = await storageEstimate?.();
    if (estimate && Number.isFinite(estimate.usage) && Number.isFinite(estimate.quota)) {
      quota = { usage: estimate.usage, quota: estimate.quota, available: Math.max(0, estimate.quota - estimate.usage) };
    }
  } catch (error) {
    quotaError = error?.message || "浏览器未能提供存储容量信息。";
  }

  const incomplete = issues.length > 0 || trashIssues.length > 0
    || hashFailures.length > 0 || !audit.safeToConsiderCleanup;
  return {
    generatedAt: new Date().toISOString(),
    complete: !incomplete,
    safeToConsiderCleanup: !incomplete,
    summary: {
      activeCount: records.length,
      validActive,
      activeBytes,
      trashCount: trashRecords.length,
      validTrash,
      trashBytes,
      recoverableTrashBytes,
      duplicateGroups: duplicateGroups.length,
      issueCount: issues.length + trashIssues.length + hashFailures.length,
    },
    categories: {
      byMimeType: typeCounts,
      byMetadataUsage: metadataUsageCounts,
      byReferenceUsage: usageCounts(audit, records),
    },
    duplicates: {
      algorithm: "SHA-256",
      available: Boolean(cryptoImpl?.subtle?.digest),
      groups: duplicateGroups,
      unverifiedCount: hashFailures.length + (cryptoImpl?.subtle?.digest ? 0 : validActive),
    },
    quota,
    quotaError,
    integrity: {
      missingReferences: audit.missing,
      orphaned: audit.orphaned,
      invalidReferences: audit.invalidReferences,
    },
    issues,
    trashIssues,
    hashFailures,
    policy: {
      readOnly: true,
      automaticDeletion: false,
      automaticRepair: false,
      automaticPurge: false,
    },
  };
}
