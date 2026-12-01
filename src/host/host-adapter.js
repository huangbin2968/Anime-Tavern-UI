/**
 * Host boundary for SillyTavern-compatible state and TauriTavern enhancements.
 * The UI consumes normalized snapshots and never mutates host chat data.
 */
export async function detectHost(scope = globalThis) {
  const tauriHost = scope.__TAURITAVERN__;

  if (tauriHost) {
    const ready = tauriHost.ready ?? scope.__TAURITAVERN_MAIN_READY__;
    if (ready) await ready;
    const api = scope.__TAURITAVERN__?.api ?? {};
    const context = typeof scope.SillyTavern?.getContext === "function"
      ? scope.SillyTavern.getContext()
      : null;

    return {
      kind: "tauritavern",
      api,
      context,
      capabilities: {
        extensionStore: Boolean(api.extension?.store),
        layout: Boolean(api.layout),
        chatSurface: Boolean(api.chatSurface),
        chatHandle: Boolean(api.chat?.current?.handle),
        nativeCharacterNavigation: typeof context?.openCharacterChat === "function",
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
        nativeCharacterNavigation: typeof context?.openCharacterChat === "function",
      },
    };
  }

  throw new Error("Unsupported host: no recognized TauriTavern or SillyTavern contract was found.");
}

function toText(value) {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

export function readHostSnapshot(host, { messageLimit = 60 } = {}) {
  const context = host?.context
    ?? (typeof globalThis.SillyTavern?.getContext === "function"
      ? globalThis.SillyTavern.getContext()
      : null);

  if (!context) {
    return { characters: [], messages: [], activeCharacter: null, activeName: "", isGroup: false };
  }

  const sourceCharacters = Array.isArray(context.characters) ? context.characters : [];
  const characters = sourceCharacters.map((character, index) => ({
    id: index,
    name: toText(character?.name) || `角色 ${index + 1}`,
    description: toText(character?.description),
    avatar: toText(character?.avatar),
    data: character,
  }));

  const groupId = context.groupId ?? context.selected_group ?? null;
  const isGroup = groupId !== null && groupId !== undefined && groupId !== "";
  const activeCharacterId = Number.isInteger(context.characterId)
    ? context.characterId
    : (Number.isInteger(context.this_chid) ? context.this_chid : null);
  const activeCharacter = !isGroup && activeCharacterId !== null
    ? characters[activeCharacterId] ?? null
    : null;
  const group = isGroup && Array.isArray(context.groups)
    ? context.groups.find((entry) => String(entry?.id) === String(groupId))
    : null;

  const sourceMessages = Array.isArray(context.chat) ? context.chat : [];
  const messages = sourceMessages.slice(-Math.max(1, messageLimit)).map((message, index) => ({
    id: sourceMessages.length - Math.min(sourceMessages.length, messageLimit) + index,
    name: toText(message?.name),
    text: toText(message?.mes),
    isUser: Boolean(message?.is_user),
    isSystem: Boolean(message?.is_system),
    isAssistant: !message?.is_user && !message?.is_system,
    sendDate: toText(message?.send_date),
  }));

  return {
    characters,
    messages,
    activeCharacter,
    activeCharacterId,
    activeName: isGroup
      ? toText(group?.name) || "群组聊天"
      : activeCharacter?.name || toText(context.name2) || "",
    activeDescription: isGroup ? "群组聊天" : activeCharacter?.description || "",
    isGroup,
    groupId: isGroup ? String(groupId) : null,
    userName: toText(context.name1) || "你",
    messageCount: sourceMessages.length,
  };
}

const REFRESH_EVENTS = [
  "MESSAGE_SENT", "MESSAGE_RECEIVED", "MESSAGE_EDITED", "MESSAGE_DELETED",
  "MESSAGE_SWIPED", "CHAT_CHANGED", "CHAT_CREATED", "CHARACTER_EDITED",
  "CHARACTER_DELETED", "CHARACTER_DUPLICATED", "CHARACTER_RENAMED",
  "GROUP_UPDATED", "GROUP_CHAT_CREATED", "GROUP_CHAT_DELETED",
];

export function subscribeHostEvents(host, listener) {
  const context = host?.context;
  const source = context?.eventSource;
  const types = context?.eventTypes ?? context?.event_types ?? {};
  if (!source || typeof source.on !== "function") return () => {};

  const subscriptions = [];
  for (const key of REFRESH_EVENTS) {
    const eventName = types[key];
    if (typeof eventName !== "string" || !eventName) continue;
    const handler = (...args) => listener({ type: key, args });
    source.on(eventName, handler);
    subscriptions.push([eventName, handler]);
  }

  return () => {
    for (const [eventName, handler] of subscriptions) {
      if (typeof source.removeListener === "function") {
        source.removeListener(eventName, handler);
      }
    }
  };
}

export function openNativeCharacter(host, characterId) {
  const context = host?.context;
  if (typeof context?.openCharacterChat !== "function") return false;
  context.openCharacterChat(characterId);
  return true;
}
