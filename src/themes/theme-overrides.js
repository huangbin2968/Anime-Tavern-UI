const COLOR_TOKENS = Object.freeze([
  "background", "surface", "surfaceRaised", "text", "muted", "accent", "accentStrong", "border",
]);
const RADIUS_TOKENS = Object.freeze(["small", "medium", "large"]);
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function normalizeThemeOverrides(value) {
  if (!isRecord(value)) return { colors: {}, radius: {} };
  const colors = {};
  const radius = {};
  if (isRecord(value.colors)) {
    for (const token of COLOR_TOKENS) {
      const color = value.colors[token];
      if (typeof color === "string" && HEX_COLOR.test(color)) colors[token] = color.toLowerCase();
    }
  }
  if (isRecord(value.radius)) {
    for (const token of RADIUS_TOKENS) {
      const raw = value.radius[token];
      const amount = typeof raw === "string" && /^\\d+(?:\\.\\d+)?px$/.test(raw)
        ? Number.parseFloat(raw)
        : Number(raw);
      if (Number.isFinite(amount) && amount >= 0 && amount <= 32) radius[token] = `${Math.round(amount)}px`;
    }
  }
  return { colors, radius };
}

export const THEME_COLOR_TOKENS = COLOR_TOKENS;
export const THEME_RADIUS_TOKENS = RADIUS_TOKENS;
