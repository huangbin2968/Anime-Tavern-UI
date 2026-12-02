/**
 * Build a compact visual-novel cast from the latest assistant speakers.
 * Keeps at most three distinct speakers, ordered from oldest to newest.
 */
export function selectNovelCast(messages = [], activeCharacter = null, limit = 3, focusedSpeakerName = "") {
  const recent = [];
  const latestByName = new Map();
  const lastIndexByName = new Map();
  const source = Array.isArray(messages) ? messages : [];
  for (let index = source.length - 1; index >= 0; index -= 1) {
    const message = source[index];
    if (!message?.isAssistant || !message.name) continue;
    const name = String(message.name);
    const key = name.trim().toLocaleLowerCase();
    if (!key || latestByName.has(key)) continue;
    const speaker = {
      name,
      avatar: typeof message.avatar === "string" ? message.avatar : "",
    };
    latestByName.set(key, speaker);
    lastIndexByName.set(key, index);
    recent.push(speaker);
  }

  const max = Math.max(1, Math.floor(Number(limit) || 3));
  let selected = recent.slice(0, max);
  const focusedKey = String(focusedSpeakerName ?? "").trim().toLocaleLowerCase();
  if (focusedKey && !selected.some((speaker) => speaker.name.trim().toLocaleLowerCase() === focusedKey)) {
    const focusedSpeaker = latestByName.get(focusedKey);
    if (focusedSpeaker) {
      selected = [...selected.slice(0, max - 1), focusedSpeaker];
      selected.sort((a, b) =>
        (lastIndexByName.get(a.name.trim().toLocaleLowerCase()) ?? -1)
        - (lastIndexByName.get(b.name.trim().toLocaleLowerCase()) ?? -1)
      );
    }
  } else {
    selected.reverse();
  }

  if (!selected.length && activeCharacter?.name) {
    selected.push({
      name: String(activeCharacter.name),
      avatar: typeof activeCharacter.avatar === "string" ? activeCharacter.avatar : "",
    });
  }
  return selected;
}


/**
 * Assign distinct stage slots to supporting characters without overlapping
 * the focused character. Saved positions are preferred when still available.
 */
export function assignNovelPositions(members = [], activePosition = "center", positionSettings = {}) {
  const slots = ["left", "center", "right"];
  const focused = slots.includes(activePosition) ? activePosition : "center";
  const available = slots.filter((slot) => slot !== focused);
  const used = new Set();
  return members.slice(0, available.length).map((member, index) => {
    const preferred = positionSettings?.[member.name];
    const position = available.includes(preferred) && !used.has(preferred)
      ? preferred
      : available.find((slot) => !used.has(slot)) || available[index];
    used.add(position);
    return position;
  });
}


/**
 * Resolve the portrait expression for the current speaker without mutating
 * the user's saved expression choice. A dedicated "speaking" asset is used
 * only while that character is the latest speaker.
 */
export function resolveNovelExpression(profile = {}, isSpeaking = false) {
  const expressions = profile?.expressions && typeof profile.expressions === "object"
    ? profile.expressions
    : {};
  if (isSpeaking && typeof expressions.speaking === "string" && expressions.speaking) {
    return "speaking";
  }
  return typeof profile?.activeExpression === "string" && profile.activeExpression
    ? profile.activeExpression
    : "normal";
}

/** Only idle and speaking are durable character action states. */
export function normalizeNovelAction(action) {
  return action === "speaking" ? "speaking" : "idle";
}

/** Enter and exit are one-shot visual transitions, not persisted states. */
export function isTransientNovelAction(action) {
  return action === "enter" || action === "exit";
}
