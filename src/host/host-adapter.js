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

function toImageList(message) {
  const candidates = [
    message?.image,
    message?.extra?.image,
    ...(Array.isArray(message?.images) ? message.images : []),
    ...(Array.isArray(message?.extra?.images) ? message.extra.images : []),
  ];
  const urls = candidates.map((item) =>
    typeof item === "string" ? item : toText(item?.url ?? item?.src)
  ).filter((value) =>
    value.startsWith("/") || value.startsWith("https://") || value.startsWith("http://")
  );
  return [...new Set(urls)].slice(0, 8);
}
function toText(value) {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

export function readHostSnapshot(host, {
  messageLimit = 60,
  permissions = {},
} = {}) {
  const allowCharacters = permissions.characterData === true;
  const allowChat = permissions.chatContent === true;
  const context = host?.context
    ?? (typeof globalThis.SillyTavern?.getContext === "function"
      ? globalThis.SillyTavern.getContext()
      : null);

  if (!context || (!allowCharacters && !allowChat)) {
    return {
      characters: [], messages: [], activeCharacter: null, activeCharacterId: null,
      activeName: "数据访问未授权", activeDescription: "",
      isGroup: false, groupId: null, userName: "你", messageCount: 0,
      permissions: { characterData: allowCharacters, chatContent: allowChat },
    };
  }

  const sourceCharacters = allowCharacters && Array.isArray(context.characters)
    ? context.characters
    : [];
  const characters = sourceCharacters.map((character, index) => ({
    id: index,
    name: toText(character?.name) || `角色 ${index + 1}`,
    description: toText(character?.description),
    avatar: toText(character?.avatar),
  }));

  const groupId = allowChat ? (context.groupId ?? context.selected_group ?? null) : null;
  const isGroup = groupId !== null && groupId !== undefined && groupId !== "";
  const activeCharacterId = allowCharacters && Number.isInteger(context.characterId)
    ? context.characterId
    : null;
  const activeCharacter = !isGroup && activeCharacterId !== null
    ? characters[activeCharacterId] ?? null
    : null;
  const group = allowCharacters && isGroup && Array.isArray(context.groups)
    ? context.groups.find((entry) => String(entry?.id) === String(groupId))
    : null;

  const sourceMessages = allowChat && Array.isArray(context.chat) ? context.chat : [];
  const normalizeSpeakerName = (value) => toText(value).trim().toLocaleLowerCase();
  const characterByName = new Map(characters.map((character) => [normalizeSpeakerName(character.name), character]));
  const messages = sourceMessages.slice(-Math.max(1, messageLimit)).map((message, index) => {
    const name = toText(message?.name);
    const senderCharacter = !message?.is_user ? characterByName.get(normalizeSpeakerName(name)) : null;
    return {
    id: sourceMessages.length - Math.min(sourceMessages.length, messageLimit) + index,
    name,
    avatar: senderCharacter?.avatar ?? "",
    text: toText(message?.mes),
    isUser: Boolean(message?.is_user),
    isSystem: Boolean(message?.is_system),
    isAssistant: !message?.is_user && !message?.is_system,
    sendDate: toText(message?.send_date),
    images: toImageList(message),
    isEdited: Boolean(message?.extra?.edit_date || message?.extra?.edited),
    swipeIndex: Number.isInteger(message?.swipe_id) ? message.swipe_id : null,
    swipeCount: Array.isArray(message?.swipes) ? message.swipes.length : 0,
  };
  });

  return {
    characters,
    messages,
    activeCharacter,
    activeCharacterId,
    activeName: allowCharacters
      ? (isGroup
        ? toText(group?.name) || "群组聊天"
        : activeCharacter?.name || toText(context.name2) || "当前聊天")
      : (allowChat ? "当前聊天" : "数据访问未授权"),
    activeDescription: allowCharacters
      ? (isGroup ? "群组聊天" : activeCharacter?.description || "")
      : "",
    isGroup,
    groupId: isGroup ? String(groupId) : null,
    userName: allowChat ? toText(context.name1) || "你" : "你",
    messageCount: allowChat ? sourceMessages.length : 0,
    isGenerating: Boolean(context.isGenerating ?? context.is_generation ?? false),
    permissions: { characterData: allowCharacters, chatContent: allowChat },
  };
}

const REFRESH_EVENTS = [
  "MESSAGE_SENT", "MESSAGE_RECEIVED", "MESSAGE_EDITED", "MESSAGE_DELETED",
  "MESSAGE_SWIPED", "CHAT_CHANGED", "CHAT_CREATED", "CHARACTER_EDITED",
  "CHARACTER_DELETED", "CHARACTER_DUPLICATED", "CHARACTER_RENAMED",
  "GROUP_UPDATED", "GROUP_CHAT_CREATED", "GROUP_CHAT_DELETED",
  "GENERATION_STARTED", "GENERATION_ENDED", "GENERATION_STOPPED",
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
