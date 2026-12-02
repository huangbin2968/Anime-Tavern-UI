const ASSET_PREFIX = "asset://";

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function formatPath(path) {
  return path.length ? `/${path.map((part) => String(part).replaceAll("~", "~0").replaceAll("/", "~1")).join("/")}` : "$";
}

/**
 * Audits durable asset:// references against the complete asset-store listing.
 * This function is deliberately read-only: it never changes settings or assets.
 * A failed/incomplete listing must be treated as an error, not as an empty store.
 */
export function auditAssetIntegrity(settings, records) {
  if (!Array.isArray(records)) {
    throw new TypeError("A complete asset-store record list is required.");
  }

  const recordsById = new Map();
  for (const record of records) {
    if (!isRecord(record) || typeof record.id !== "string" || !record.id.trim()) {
      throw new TypeError("Asset store contains a record with an invalid identifier.");
    }
    if (recordsById.has(record.id)) {
      throw new TypeError(`Asset store contains a duplicate identifier: ${record.id}`);
    }
    recordsById.set(record.id, record);
  }

  const pathsById = new Map();
  const invalidReferences = [];
  const ancestors = new WeakSet();

  function visit(value, path = []) {
    if (typeof value === "string" && value.startsWith(ASSET_PREFIX)) {
      const id = value.slice(ASSET_PREFIX.length);
      if (!id.trim() || id !== id.trim()) {
        invalidReferences.push({ path: formatPath(path), value });
        return;
      }
      const paths = pathsById.get(id) ?? [];
      paths.push(formatPath(path));
      pathsById.set(id, paths);
      return;
    }
    if (value === null || typeof value !== "object") return;
    if (ancestors.has(value)) {
      throw new TypeError("Settings contain a circular structure; asset audit was stopped.");
    }
    ancestors.add(value);
    if (Array.isArray(value)) {
      value.forEach((child, index) => visit(child, [...path, index]));
    } else {
      for (const [key, child] of Object.entries(value)) visit(child, [...path, key]);
    }
    ancestors.delete(value);
  }

  visit(settings);

  const references = [...pathsById.entries()].map(([id, paths]) => ({
    id,
    count: paths.length,
    paths: [...paths],
  }));
  const missing = references
    .filter(({ id }) => !recordsById.has(id))
    .map((item) => ({ ...item }));
  const orphaned = [...recordsById.values()]
    .filter(({ id }) => !pathsById.has(id))
    .map(({ id, name = "", type = "", size = 0, createdAt = null }) => ({
      id, name, type, size, createdAt,
    }));

  return {
    generatedAt: new Date().toISOString(),
    safeToConsiderCleanup: invalidReferences.length === 0 && missing.length === 0,
    summary: {
      stored: recordsById.size,
      referenced: references.length,
      missing: missing.length,
      orphaned: orphaned.length,
      invalidReferences: invalidReferences.length,
      repeatedReferences: references.filter(({ count }) => count > 1).length,
    },
    references,
    missing,
    orphaned,
    invalidReferences,
  };
}
