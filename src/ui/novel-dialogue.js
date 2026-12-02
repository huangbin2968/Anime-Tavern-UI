/**
 * Find the newest non-empty assistant message for a selected visual-novel speaker.
 * Speaker matching is trimmed and case-insensitive to tolerate host display-name variation.
 */
export function findLatestSpeakerMessage(messages = [], speakerName = "") {
  const target = String(speakerName ?? "").trim().toLocaleLowerCase();
  if (!target) return null;
  return [...messages].reverse().find((message) =>
    message?.isAssistant
    && String(message.name ?? "").trim().toLocaleLowerCase() === target
    && typeof message.text === "string"
    && message.text.trim().length > 0
  ) ?? null;
}
