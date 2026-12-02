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
