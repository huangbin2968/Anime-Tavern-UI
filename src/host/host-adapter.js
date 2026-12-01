/**
 * Detect supported host contracts without coupling core modules to host internals.
 * TauriTavern is preferred; SillyTavern is a compatibility fallback.
 */
export async function detectHost(scope = globalThis) {
  const tauriHost = scope.__TAURITAVERN__;

  if (tauriHost) {
    const ready = tauriHost.ready ?? scope.__TAURITAVERN_MAIN_READY__;
    if (ready) await ready;

    const api = scope.__TAURITAVERN__?.api;
    return {
      kind: "tauritavern",
      api: api ?? {},
      capabilities: {
        extensionStore: Boolean(api?.extension?.store),
        layout: Boolean(api?.layout),
        chatSurface: Boolean(api?.chatSurface),
      },
    };
  }

  const sillyTavern = scope.SillyTavern;
  if (sillyTavern && typeof sillyTavern.getContext === "function") {
    const context = sillyTavern.getContext();
    return {
      kind: "sillytavern",
      context,
      capabilities: {
        extensionSettings: Boolean(context?.extensionSettings),
        eventSource: Boolean(context?.eventSource),
      },
    };
  }

  throw new Error("Unsupported host: no recognized TauriTavern or SillyTavern contract was found.");
}
