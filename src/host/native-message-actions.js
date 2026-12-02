const ACTION_SELECTORS = {
  edit: [".mes_edit", "[data-message-action='edit']"],
  delete: [".mes_delete", ".mes_del", "[data-message-action='delete']"],
  regenerate: [".mes_continue", ".mes_regenerate", "[data-message-action='regenerate']"],
  previous: [".mes_swipe_left", "[data-message-action='previous']"],
  next: [".mes_swipe", ".mes_swipe_right", "[data-message-action='next']"],
};

function getMessageId(element) {
  return element?.dataset?.mesid
    ?? element?.dataset?.messageId
    ?? element?.getAttribute?.("mesid")
    ?? element?.getAttribute?.("data-mesid")
    ?? element?.getAttribute?.("data-message-id");
}

function isUsableNativeControl(button) {
  if (!button || button.disabled || button.hidden) return false;
  if (button.getAttribute?.("aria-disabled") === "true") return false;
  if (button.isConnected === false) return false;
  return typeof button.click === "function";
}

function findMatchingControls(message, selector) {
  if (typeof message.querySelectorAll === "function") {
    return [...message.querySelectorAll(selector)];
  }
  const fallback = message.querySelector?.(selector);
  return fallback ? [fallback] : [];
}

export function findNativeMessageElement(doc, messageId) {
  if (!doc?.querySelectorAll || messageId === null || messageId === undefined) return null;
  const wanted = String(messageId);
  return [...doc.querySelectorAll(".mes, [data-message-id], [data-mesid]")].find(
    (element) => {
      const id = getMessageId(element);
      return id !== null && id !== undefined && String(id) === wanted;
    },
  ) ?? null;
}

export function findNativeMessageAction(doc, messageId, action) {
  const selectors = ACTION_SELECTORS[action];
  if (!selectors) return null;
  const message = findNativeMessageElement(doc, messageId);
  if (!message?.querySelector) return null;
  for (const selector of selectors) {
    const button = findMatchingControls(message, selector).find(isUsableNativeControl);
    if (button) return button;
  }
  return null;
}

/** Delegate message operations to the host's own message toolbar. */
export function invokeNativeMessageAction(messageId, action, doc = globalThis.document) {
  const button = findNativeMessageAction(doc, messageId, action);
  if (!button) return false;
  try {
    button.click();
    return true;
  } catch {
    return false;
  }
}

export function getNativeMessageActionAvailability(messageId, doc = globalThis.document) {
  return Object.fromEntries(
    Object.keys(ACTION_SELECTORS).map((action) => [
      action,
      Boolean(findNativeMessageAction(doc, messageId, action)),
    ]),
  );
}
