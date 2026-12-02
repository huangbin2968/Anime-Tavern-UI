const SNAPSHOT_FORMAT = "anime-tavern-ui-settings-snapshot";
const SNAPSHOT_VERSION = 1;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Create a detached, versioned copy of a known-good settings object. */
export function createSettingsSnapshot(settings, now = new Date()) {
  if (!isRecord(settings) || !Number.isInteger(settings.schemaVersion) || settings.schemaVersion < 1) {
    throw new TypeError("Cannot snapshot invalid settings.");
  }
  const savedAt = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
  return {
    format: SNAPSHOT_FORMAT,
    version: SNAPSHOT_VERSION,
    savedAt,
    settings: structuredClone(settings),
  };
}

/** Validate snapshot metadata before exposing its settings to a recovery flow. */
export function readSettingsSnapshot(snapshot) {
  if (!isRecord(snapshot) || snapshot.format !== SNAPSHOT_FORMAT || snapshot.version !== SNAPSHOT_VERSION) {
    throw new TypeError("Settings recovery snapshot is not supported.");
  }
  if (typeof snapshot.savedAt !== "string" || !Number.isFinite(Date.parse(snapshot.savedAt))) {
    throw new TypeError("Settings recovery snapshot has an invalid timestamp.");
  }
  if (!isRecord(snapshot.settings) || !Number.isInteger(snapshot.settings.schemaVersion) || snapshot.settings.schemaVersion < 1) {
    throw new TypeError("Settings recovery snapshot contains invalid settings.");
  }
  return structuredClone(snapshot.settings);
}

export const SETTINGS_SNAPSHOT_FORMAT = SNAPSHOT_FORMAT;
export const SETTINGS_SNAPSHOT_VERSION = SNAPSHOT_VERSION;
