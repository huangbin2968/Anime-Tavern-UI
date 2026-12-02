export function createDisposalScope({
  schedule = globalThis.setTimeout,
  cancel = globalThis.clearTimeout,
} = {}) {
  const cleanups = [];
  const timers = new Set();
  let disposed = false;

  function add(cleanup) {
    if (typeof cleanup !== "function") throw new TypeError("Cleanup must be a function.");
    if (disposed) {
      cleanup();
      return () => {};
    }
    cleanups.push(cleanup);
    return () => {
      const index = cleanups.indexOf(cleanup);
      if (index >= 0) cleanups.splice(index, 1);
    };
  }

  function timeout(callback, delay) {
    if (disposed) return null;
    let timer;
    timer = schedule(() => {
      timers.delete(timer);
      if (!disposed) callback();
    }, delay);
    timers.add(timer);
    return timer;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const timer of timers) {
      try { cancel(timer); } catch {}
    }
    timers.clear();
    for (const cleanup of cleanups.splice(0).reverse()) {
      try { cleanup(); } catch (error) {
        console.error("[Anime Tavern UI] cleanup failed.", error);
      }
    }
  }

  return {
    add,
    timeout,
    dispose,
    get disposed() { return disposed; },
  };
}
