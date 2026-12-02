const NAMESPACE = "anime-tavern-ui";
const SETTINGS_KEY = "settings";
const SNAPSHOT_KEY = "settings-rollback";
const SNAPSHOT_NAMESPACE = NAMESPACE + "-recovery";
const QUARANTINE_KEY = "settings-quarantine";
const QUARANTINE_NAMESPACE = NAMESPACE + "-quarantine";
import { normalizeThemeOverrides } from "../themes/theme-overrides.js";
import { createSettingsSnapshot, readSettingsSnapshot } from "./settings-snapshot.js";
export const SETTINGS_SCHEMA_VERSION = 2;

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: SETTINGS_SCHEMA_VERSION,
  enabled: true,
  activeTheme: "black-gold",
  ui: {
    launcherVisible: true,
    panelOpen: false,
    chatMode: "bubble",
    scene: "auto",
    characterPortraits: {},
    characterPositions: {},
    characterActions: {},
    sceneBackgrounds: {},
    themeOverrides: { colors: {}, radius: {} },
  },
  permissions: {
    characterData: false,
    chatContent: false,
  },
});

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function settingsError(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

/**
 * Migrations are deliberately additive: older user settings are retained,
 * while newly introduced fields receive safe defaults.
 */
export function migrateSettings(value = {}) {
  if (!isRecord(value)) {
    throw settingsError("Stored settings must be an object.", "INVALID_SETTINGS_SCHEMA");
  }
  const source = { ...value };
  const hasVersion = Object.prototype.hasOwnProperty.call(source, "schemaVersion");
  const version = hasVersion ? source.schemaVersion : 1;

  if (!Number.isInteger(version) || version < 1) {
    throw settingsError("Settings schemaVersion must be a positive integer.", "INVALID_SETTINGS_SCHEMA");
  }
  if (version > SETTINGS_SCHEMA_VERSION) {
    throw settingsError(`Settings schema ${version} is newer than supported schema ${SETTINGS_SCHEMA_VERSION}.`, "UNSUPPORTED_FUTURE_SCHEMA");
  }

  let migrated = source;
  if (version < 2) {
    migrated = { ...migrated, schemaVersion: 2 };
  }
  return migrated;
}

function normalizeSettings(value = {}) {
  const defaults = cloneDefaults();
  const source = migrateSettings(value);
  const ui = isRecord(source.ui) ? source.ui : {};
  const permissions = isRecord(source.permissions) ? source.permissions : {};

  return {
    ...defaults,
    ...source,
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    ui: {
      ...defaults.ui,
      ...ui,
      chatMode: ui.chatMode === "novel" ? "novel" : "bubble",
      scene: ["auto", "night", "forest", "library", "sky"].includes(ui.scene) ? ui.scene : "auto",
      characterPortraits: isRecord(ui.characterPortraits) ? ui.characterPortraits : {},
      characterPositions: isRecord(ui.characterPositions) ? ui.characterPositions : {},
      characterActions: isRecord(ui.characterActions) ? ui.characterActions : {},
      sceneBackgrounds: isRecord(ui.sceneBackgrounds) ? ui.sceneBackgrounds : {},
      themeOverrides: normalizeThemeOverrides(ui.themeOverrides),
    },
    permissions: {
      ...defaults.permissions,
      ...permissions,
      characterData: permissions.characterData === true,
      chatContent: permissions.chatContent === true,
    },
  };
}

function copy(value) {
  return structuredClone(value);
}

export function createSettingsStore(host) {
  let memorySettings = cloneDefaults();
  let recoveryState = null;
  let invalidStoredSettings;
  let hasInvalidStoredSettings = false;

  return {
    async load() {
      let stored;

      if (host.kind === "tauritavern" && host.api.extension?.store) {
        const store = host.api.extension.store;
        if (typeof store.tryGetJson === "function") {
          const result = await store.tryGetJson({ namespace: NAMESPACE, key: SETTINGS_KEY });
          stored = result?.found ? result.value : {};
        } else if (typeof store.getJson === "function") {
          stored = await store.getJson({ namespace: NAMESPACE, key: SETTINGS_KEY });
        }
      } else if (host.kind === "sillytavern") {
        const context = host.context;
        context.extensionSettings ??= {};
        stored = Object.prototype.hasOwnProperty.call(context.extensionSettings, NAMESPACE)
          ? context.extensionSettings[NAMESPACE]
          : {};
      }

      try {
        const candidate = normalizeSettings(stored === undefined ? {} : stored);
        memorySettings = candidate;
        recoveryState = null;
        return copy(memorySettings);
      } catch (error) {
        if (error?.code === "UNSUPPORTED_FUTURE_SCHEMA") {
          recoveryState = { needed: false, available: false, blocked: true, reason: error.message };
          throw error;
        }
        try {
          invalidStoredSettings = copy(stored);
          hasInvalidStoredSettings = true;
        } catch (quarantineError) {
          recoveryState = {
            needed: true,
            available: false,
            reason: error.message,
            snapshotError: "Original settings could not be safely quarantined.",
          };
          throw error;
        }
        let snapshot;
        try {
          snapshot = await this.loadLastKnownGood();
        } catch (snapshotError) {
          recoveryState = {
            needed: true,
            available: false,
            reason: error.message,
            snapshotError: snapshotError.message,
          };
          throw error;
        }
        if (!snapshot) {
          recoveryState = { needed: true, available: false, reason: error.message };
          throw error;
        }
        let candidate;
        try {
          candidate = normalizeSettings(snapshot);
        } catch (snapshotError) {
          recoveryState = {
            needed: true,
            available: false,
            reason: error.message,
            snapshotError: snapshotError.message,
          };
          throw error;
        }
        memorySettings = candidate;
        recoveryState = { needed: true, available: true, reason: error.message };
        return copy(memorySettings);
      }
    },

    getRecoveryState() {
      return recoveryState ? { ...recoveryState } : { needed: false, available: false };
    },

    async restoreLastKnownGood() {
      if (!recoveryState?.needed || !recoveryState.available) {
        throw new Error("No valid settings recovery snapshot is available.");
      }
      const snapshot = await this.loadLastKnownGood();
      if (!snapshot) throw new Error("No valid settings recovery snapshot is available.");
      const candidate = normalizeSettings(snapshot);
      if (!hasInvalidStoredSettings) {
        throw new Error("The original invalid settings are unavailable for quarantine.");
      }
      const quarantine = {
        format: "anime-tavern-ui-settings-quarantine",
        version: 1,
        savedAt: new Date().toISOString(),
        value: copy(invalidStoredSettings),
      };
      if (host.kind === "tauritavern" && host.api.extension?.store) {
        const store = host.api.extension.store;
        await store.setJson({ namespace: NAMESPACE, key: QUARANTINE_KEY, value: quarantine });
        await store.setJson({ namespace: NAMESPACE, key: SETTINGS_KEY, value: candidate });
      } else if (host.kind === "sillytavern") {
        const context = host.context;
        context.extensionSettings ??= {};
        const previous = context.extensionSettings[NAMESPACE];
        const previousQuarantine = context.extensionSettings[QUARANTINE_NAMESPACE];
        context.extensionSettings[QUARANTINE_NAMESPACE] = quarantine;
        context.extensionSettings[NAMESPACE] = candidate;
        try {
          context.saveSettingsDebounced?.();
        } catch (error) {
          if (previous === undefined) delete context.extensionSettings[NAMESPACE];
          else context.extensionSettings[NAMESPACE] = previous;
          if (previousQuarantine === undefined) delete context.extensionSettings[QUARANTINE_NAMESPACE];
          else context.extensionSettings[QUARANTINE_NAMESPACE] = previousQuarantine;
          throw error;
        }
      }
      memorySettings = candidate;
      invalidStoredSettings = undefined;
      hasInvalidStoredSettings = false;
      recoveryState = null;
      return copy(memorySettings);
    },

    async loadLastKnownGood() {
      let snapshot;
      if (host.kind === "tauritavern" && host.api.extension?.store) {
        const store = host.api.extension.store;
        if (typeof store.tryGetJson === "function") {
          const result = await store.tryGetJson({ namespace: NAMESPACE, key: SNAPSHOT_KEY });
          snapshot = result?.found ? result.value : null;
        } else if (typeof store.getJson === "function") {
          snapshot = await store.getJson({ namespace: NAMESPACE, key: SNAPSHOT_KEY });
        }
      } else if (host.kind === "sillytavern") {
        snapshot = host.context.extensionSettings?.[SNAPSHOT_NAMESPACE] ?? null;
      }
      return snapshot ? readSettingsSnapshot(snapshot) : null;
    },

    async loadQuarantinedSettings() {
      let quarantine;
      if (host.kind === "tauritavern" && host.api.extension?.store) {
        const store = host.api.extension.store;
        if (typeof store.tryGetJson === "function") {
          const result = await store.tryGetJson({ namespace: NAMESPACE, key: QUARANTINE_KEY });
          quarantine = result?.found ? result.value : null;
        } else if (typeof store.getJson === "function") {
          quarantine = await store.getJson({ namespace: NAMESPACE, key: QUARANTINE_KEY });
        }
      } else if (host.kind === "sillytavern") {
        quarantine = host.context.extensionSettings?.[QUARANTINE_NAMESPACE] ?? null;
      }
      if (quarantine == null) return null;
      if (quarantine.format !== "anime-tavern-ui-settings-quarantine"
        || quarantine.version !== 1 || !Object.hasOwn(quarantine, "value")) {
        throw new TypeError("Stored settings quarantine is invalid; asset cleanup must stop.");
      }
      return copy(quarantine.value);
    },

    async save(nextSettings) {
      if (recoveryState?.needed) {
        throw new Error("Settings recovery requires explicit confirmation before saving changes.");
      }
      // Normalize and clone before touching either memory or host persistence.
      const candidate = normalizeSettings(nextSettings);

      const snapshot = createSettingsSnapshot(memorySettings);
      if (host.kind === "tauritavern" && host.api.extension?.store) {
        const store = host.api.extension.store;
        await store.setJson({ namespace: NAMESPACE, key: SNAPSHOT_KEY, value: snapshot });
        await store.setJson({
          namespace: NAMESPACE,
          key: SETTINGS_KEY,
          value: candidate,
        });
      } else if (host.kind === "sillytavern") {
        const context = host.context;
        context.extensionSettings ??= {};
        const previous = context.extensionSettings[NAMESPACE];
        const previousSnapshot = context.extensionSettings[SNAPSHOT_NAMESPACE];
        context.extensionSettings[SNAPSHOT_NAMESPACE] = snapshot;
        context.extensionSettings[NAMESPACE] = candidate;
        try {
          context.saveSettingsDebounced?.();
        } catch (error) {
          if (previous === undefined) delete context.extensionSettings[NAMESPACE];
          else context.extensionSettings[NAMESPACE] = previous;
          if (previousSnapshot === undefined) delete context.extensionSettings[SNAPSHOT_NAMESPACE];
          else context.extensionSettings[SNAPSHOT_NAMESPACE] = previousSnapshot;
          throw error;
        }
      }

      // A failed host write must not make the in-memory copy look committed.
      memorySettings = candidate;
      return copy(memorySettings);
    },
  };
}
