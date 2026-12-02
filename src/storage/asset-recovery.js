import { auditAssetIntegrity } from "./asset-integrity.js";

function normalizeSelectedIds(selectedIds, orphanedIds) {
  if (selectedIds === undefined) return [...orphanedIds];
  if (!Array.isArray(selectedIds) || selectedIds.length === 0) {
    throw new TypeError("Select at least one orphaned asset before preparing deletion.");
  }
  if (new Set(selectedIds).size !== selectedIds.length) {
    throw new TypeError("The deletion selection contains duplicate asset identifiers.");
  }
  for (const id of selectedIds) {
    if (typeof id !== "string" || !orphanedIds.has(id)) {
      throw new Error(`Asset ${String(id)} is referenced or is not in the current orphan list.`);
    }
  }
  return [...selectedIds];
}

function assetFingerprint(record) {
  return JSON.stringify({
    id: record.id,
    name: record.name ?? "",
    type: record.type ?? "",
    size: record.size ?? 0,
    createdAt: record.createdAt ?? null,
  });
}

/**
 * Produces a review-only deletion plan. No asset-store writes occur here.
 * Only assets proven orphaned by a complete audit can be selected.
 */
export function createAssetDeletionPreview(settings, records, selectedIds) {
  const audit = auditAssetIntegrity(settings, records);
  if (!audit.safeToConsiderCleanup) {
    throw new Error("Asset references are incomplete or invalid; deletion preview is blocked.");
  }
  const orphanedById = new Map(audit.orphaned.map((item) => [item.id, item]));
  const selected = normalizeSelectedIds(selectedIds, new Set(orphanedById.keys()));
  const recordsById = new Map(records.map((record) => [record.id, record]));
  return {
    format: "anime-tavern-ui-asset-deletion-preview",
    version: 1,
    createdAt: new Date().toISOString(),
    selectedIds: selected,
    items: selected.map((id) => ({
      ...orphanedById.get(id),
      fingerprint: assetFingerprint(recordsById.get(id)),
    })),
    auditSummary: { ...audit.summary },
  };
}

/**
 * Re-audits immediately before moving assets. Each move is transactional in
 * IndexedDB; already moved items are restored if a later move fails.
 */
export async function movePreviewedAssetsToTrash({ assetStore, getSettings, preview, now = Date.now }) {
  if (!assetStore || typeof assetStore.list !== "function"
    || typeof assetStore.moveToTrash !== "function"
    || typeof assetStore.restoreFromTrash !== "function") {
    throw new TypeError("The asset store does not support safe recycle-bin operations.");
  }
  if (preview?.format !== "anime-tavern-ui-asset-deletion-preview"
    || preview.version !== 1 || !Array.isArray(preview.items)
    || !Array.isArray(preview.selectedIds) || preview.selectedIds.length === 0) {
    throw new TypeError("A valid, explicit asset deletion preview is required.");
  }
  const records = await assetStore.list();
  const freshPreview = createAssetDeletionPreview(
    await getSettings(),
    records,
    preview.selectedIds,
  );
  const oldById = new Map(preview.items.map((item) => [item.id, item]));
  for (const item of freshPreview.items) {
    const previous = oldById.get(item.id);
    if (!previous || previous.fingerprint !== item.fingerprint) {
      throw new Error(`Asset ${item.id} changed after preview; prepare a new preview.`);
    }
  }

  const moved = [];
  try {
    for (const id of freshPreview.selectedIds) {
      await assetStore.moveToTrash(id, now());
      moved.push(id);
    }
  } catch (error) {
    const rollbackErrors = [];
    for (const id of moved.reverse()) {
      try { await assetStore.restoreFromTrash(id); }
      catch (rollbackError) { rollbackErrors.push(rollbackError); }
    }
    if (rollbackErrors.length) {
      throw new AggregateError([error, ...rollbackErrors], "Asset move failed and recycle-bin rollback was incomplete.");
    }
    throw error;
  }
  return { moved: [...freshPreview.selectedIds], movedAt: now() };
}

export async function restoreTrashedAsset(assetStore, id) {
  if (!assetStore || typeof assetStore.restoreFromTrash !== "function") {
    throw new TypeError("The asset store does not support recycle-bin restore.");
  }
  return assetStore.restoreFromTrash(id);
}

export async function permanentlyDeleteTrashedAsset(assetStore, id, { confirm = false } = {}) {
  if (confirm !== true) throw new Error("Permanent deletion requires explicit confirmation.");
  if (!assetStore || typeof assetStore.purgeFromTrash !== "function") {
    throw new TypeError("The asset store does not support permanent recycle-bin deletion.");
  }
  return assetStore.purgeFromTrash(id);
}
