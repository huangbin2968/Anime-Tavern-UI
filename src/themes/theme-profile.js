import { getTheme } from "./registry.js";
import { normalizeThemeOverrides } from "./theme-overrides.js";

const FORMAT = "anime-tavern-ui-theme";
const VERSION = 1;
const MAX_PROFILE_LENGTH = 32 * 1024;

export function createThemeProfile(themeId, overrides = {}) {
  const theme = getTheme(themeId);
  return JSON.stringify({
    format: FORMAT,
    formatVersion: VERSION,
    themeId: theme.id,
    themeName: theme.name,
    overrides: normalizeThemeOverrides(overrides),
  }, null, 2);
}

export function parseThemeProfile(serialized) {
  if (typeof serialized !== "string" || serialized.length > MAX_PROFILE_LENGTH) {
    throw new RangeError("Theme profile is invalid or exceeds the 32 KB limit.");
  }
  let profile;
  try {
    profile = JSON.parse(serialized);
  } catch {
    throw new TypeError("Theme profile is not valid JSON.");
  }
  if (!profile || typeof profile !== "object" || Array.isArray(profile)
    || profile.format !== FORMAT || profile.formatVersion !== VERSION) {
    throw new TypeError("Unsupported Anime Tavern UI theme profile.");
  }
  if (typeof profile.themeId !== "string" || getTheme(profile.themeId).id !== profile.themeId) {
    throw new TypeError("Theme profile references an unknown theme.");
  }
  return {
    themeId: profile.themeId,
    overrides: normalizeThemeOverrides(profile.overrides),
  };
}

export const THEME_PROFILE_FORMAT = FORMAT;
export const THEME_PROFILE_VERSION = VERSION;
