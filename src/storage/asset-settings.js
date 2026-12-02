const ASSET_PREFIX = "asset://";
const IMAGE_DATA_PREFIX = "data:image/";

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function dataUrlToBlob(dataUrl) {
  return fetch(dataUrl).then((response) => {
    if (!response.ok) throw new Error("Could not decode stored image data.");
    return response.blob();
  });
}

/**
 * Converts legacy inline images into IndexedDB records. Settings are only
 * returned after every image has been stored; callers persist the result once.
 */
export async function migrateInlineImages(settings, assetStore, dataUrlCache = new Map()) {
  const next = structuredClone(settings);
  const created = [];
  const createdCacheKeys = [];

  async function visit(value, path = []) {
    if (typeof value === "string" && value.startsWith(IMAGE_DATA_PREFIX)) {
      const cached = dataUrlCache.get(value);
      if (cached) return cached;
      const blob = await dataUrlToBlob(value);
      const reference = await assetStore.put(blob, { migratedFrom: path.join(".") });
      created.push(reference.id);
      const durableReference = ASSET_PREFIX + reference.id;
      dataUrlCache.set(value, durableReference);
      createdCacheKeys.push(value);
      return durableReference;
    }
    if (Array.isArray(value)) {
      const result = [];
      for (let index = 0; index < value.length; index += 1) {
        result.push(await visit(value[index], [...path, String(index)]));
      }
      return result;
    }
    if (isRecord(value)) {
      const result = {};
      for (const [key, child] of Object.entries(value)) {
        result[key] = await visit(child, [...path, key]);
      }
      return result;
    }
    return value;
  }

  try {
    return { settings: await visit(next), created };
  } catch (error) {
    await Promise.allSettled(created.map((id) => assetStore.delete(id)));
    for (const key of createdCacheKeys) dataUrlCache.delete(key);
    throw error;
  }
}

/**
 * Creates temporary browser object URLs for asset references before the UI
 * mounts. The returned map is also used to convert runtime URLs back to IDs.
 */
export async function hydrateAssetUrls(settings, assetStore, urlApi = globalThis.URL) {
  const next = structuredClone(settings);
  const urlToReference = new Map();
  const createdUrls = [];

  async function visit(value) {
    if (typeof value === "string" && value.startsWith(ASSET_PREFIX)) {
      const id = value.slice(ASSET_PREFIX.length);
      const record = await assetStore.get(id);
      if (!record?.blob) throw new Error(`Stored image asset is missing: ${id}`);
      const url = urlApi.createObjectURL(record.blob);
      createdUrls.push(url);
      urlToReference.set(url, value);
      return url;
    }
    if (Array.isArray(value)) {
      const result = [];
      for (const child of value) result.push(await visit(child));
      return result;
    }
    if (isRecord(value)) {
      const result = {};
      for (const [key, child] of Object.entries(value)) result[key] = await visit(child);
      return result;
    }
    return value;
  }

  try {
    return {
      settings: await visit(next),
      urlToReference,
      revoke() { for (const url of createdUrls) urlApi.revokeObjectURL(url); },
    };
  } catch (error) {
    for (const url of createdUrls) urlApi.revokeObjectURL(url);
    throw error;
  }
}

/** Converts object URLs used by the live UI back to durable asset references. */
export function dehydrateAssetUrls(settings, urlToReference) {
  function visit(value) {
    if (typeof value === "string") return urlToReference.get(value) ?? value;
    if (Array.isArray(value)) return value.map(visit);
    if (isRecord(value)) {
      const result = {};
      for (const [key, child] of Object.entries(value)) result[key] = visit(child);
      return result;
    }
    return value;
  }
  return visit(settings);
}


/** Collects durable asset IDs referenced by a settings snapshot. */
export function collectAssetReferences(settings) {
  const references = new Set();
  function visit(value) {
    if (typeof value === "string" && value.startsWith(ASSET_PREFIX)) {
      references.add(value.slice(ASSET_PREFIX.length));
      return;
    }
    if (Array.isArray(value)) {
      for (const child of value) visit(child);
      return;
    }
    if (isRecord(value)) {
      for (const child of Object.values(value)) visit(child);
    }
  }
  visit(settings);
  return references;
}

/** Deletes orphaned image records only after the corresponding settings save succeeds. */
export async function removeUnreferencedAssets(settings, assetStore, dataUrlCache) {
  const references = collectAssetReferences(settings);
  const records = await assetStore.list();
  const orphaned = records.filter((record) => !references.has(record.id));
  const results = await Promise.allSettled(orphaned.map((record) => assetStore.delete(record.id)));
  if (dataUrlCache) {
    const deletedReferences = new Set(
      results.flatMap((result, index) => result.status === "fulfilled"
        ? [`asset://${orphaned[index].id}`]
        : []),
    );
    for (const [dataUrl, reference] of dataUrlCache) {
      if (deletedReferences.has(reference)) dataUrlCache.delete(dataUrl);
    }
  }
  return {
    removed: results.filter((result) => result.status === "fulfilled").length,
    failed: results.filter((result) => result.status === "rejected").length,
  };
}
