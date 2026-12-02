/**
 * Return a new portrait-settings map without one character's custom portrait.
 * Position and action settings are stored separately and remain untouched.
 */
export function removeCharacterPortraitOverride(settings = {}, characterName) {
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) return {};
  const next = { ...settings };
  if (typeof characterName === "string" && characterName.trim()) {
    delete next[characterName];
  }
  return next;
}
