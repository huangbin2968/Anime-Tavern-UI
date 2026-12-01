/**
 * Optional bridge to the host's existing chat controls.
 * This is a DOM compatibility adapter, not a replacement for host generation APIs.
 * Selectors are feature-detected and must be verified against each host version.
 */
export function findNativeChatControls(doc = globalThis.document) {
  if (!doc?.querySelector) return null;
  const input = doc.querySelector("#send_textarea, textarea[name='message'], textarea[data-testid='chat-input']");
  const send = doc.querySelector("#send_but, button[data-testid='send-button']");
  const stop = doc.querySelector("#mes_stop, button[data-testid='stop-button']");
  if (!input || !send) return null;
  return { input, send, stop };
}

export function sendThroughNativeControls(text, controls = findNativeChatControls()) {
  const message = String(text ?? "").trim();
  if (!message || !controls?.input || !controls?.send) return false;
  if (controls.input.disabled || controls.send.disabled) return false;
  controls.input.focus?.();
  controls.input.value = message;
  const EventCtor = controls.input.ownerDocument?.defaultView?.Event ?? globalThis.Event;
  controls.input.dispatchEvent(new EventCtor("input", { bubbles: true }));
  controls.input.dispatchEvent(new EventCtor("change", { bubbles: true }));
  controls.send.click();
  return true;
}

export function stopThroughNativeControls(controls = findNativeChatControls()) {
  if (!controls?.stop || controls.stop.disabled) return false;
  controls.stop.click();
  return true;
}
