/**
 * Returns a stable, deterministic hue for a group-chat speaker.
 * The value is presentation-only and does not alter host message data.
 */
export function getGroupSpeakerHue(name) {
  const normalized = String(name ?? "").trim().toLocaleLowerCase();
  let hash = 2166136261;
  for (const character of normalized) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 360;
}
