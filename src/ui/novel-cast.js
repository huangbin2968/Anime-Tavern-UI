/**
 * Build a compact visual-novel cast from the latest assistant speakers.
 * Keeps at most three distinct speakers, ordered from oldest to newest.
 */
export function selectNovelCast(messages = [], activeCharacter = null, limit = 3) {
  const recent = [];
  const seen = new Set();
  for (const message of [...messages].reverse()) {
    if (!message?.isAssistant || !message.name) continue;
    const key = String(message.name).trim().toLocaleLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    recent.push({
      name: String(message.name),
      avatar: typeof message.avatar === "string" ? message.avatar : "",
    });
    if (recent.length >= Math.max(1, limit)) break;
  }
  recent.reverse();
  if (!recent.length && activeCharacter?.name) {
    recent.push({
      name: String(activeCharacter.name),
      avatar: typeof activeCharacter.avatar === "string" ? activeCharacter.avatar : "",
    });
  }
  return recent;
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


/** Only idle and speaking are durable character action states. */
export function normalizeNovelAction(action) {
  return action === "speaking" ? "speaking" : "idle";
}

/** Enter and exit are one-shot visual transitions, not persisted states. */
export function isTransientNovelAction(action) {
  return action === "enter" || action === "exit";
}
