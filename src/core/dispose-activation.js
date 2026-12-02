/**
 * Runs each extension teardown task independently so one faulty disposer
 * cannot prevent the remaining resources from being released.
 */
export function disposeActivationResources({
  disposeUi,
  revokeAssets,
  closeAssetStore,
  onError = () => {},
} = {}) {
  for (const cleanup of [disposeUi, revokeAssets, closeAssetStore]) {
    if (typeof cleanup !== "function") continue;
    try {
      const result = cleanup();
      if (result && typeof result.then === "function") {
        Promise.resolve(result).catch((error) => {
          try { onError(error); } catch {}
        });
      }
    } catch (error) {
      try { onError(error); } catch {}
    }
  }
}
