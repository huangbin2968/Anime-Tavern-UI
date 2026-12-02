const NAMESPACE = "anime-tavern-ui";
const SETTINGS_KEY = "settings";

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: 1,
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
  },
  permissions: {
    characterData: false,
    chatContent: false,
  },
});

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
}

function normalizeSettings(value = {}) {
  const defaults = cloneDefaults();
  const source = value && typeof value === "object" ? value : {};
  return {
    ...defaults,
    ...source,
    ui: {
      ...defaults.ui,
      ...(source.ui ?? {}),
      chatMode: source.ui?.chatMode === "novel" ? "novel" : "bubble",
      scene: ["auto", "night", "forest", "library", "sky"].includes(source.ui?.scene) ? source.ui.scene : "auto",
      characterPortraits: source.ui?.characterPortraits && typeof source.ui.characterPortraits === "object" && !Array.isArray(source.ui.characterPortraits) ? source.ui.characterPortraits : {},
      characterPositions: source.ui?.characterPositions && typeof source.ui.characterPositions === "object" && !Array.isArray(source.ui.characterPositions) ? source.ui.characterPositions : {},
      characterActions: source.ui?.characterActions && typeof source.ui.characterActions === "object" && !Array.isArray(source.ui.characterActions) ? source.ui.characterActions : {},
      sceneBackgrounds: source.ui?.sceneBackgrounds && typeof source.ui.sceneBackgrounds === "object" && !Array.isArray(source.ui.sceneBackgrounds) ? source.ui.sceneBackgrounds : {},
    },
    permissions: { ...defaults.permissions, ...(source.permissions ?? {}) },
  };
}

export function createSettingsStore(host) {
  let memorySettings = cloneDefaults();

  return {
    async load() {
      if (host.kind === "tauritavern" && host.api.extension?.store) {
        const store = host.api.extension.store;
        if (typeof store.tryGetJson === "function") {
          const result = await store.tryGetJson({ namespace: NAMESPACE, key: SETTINGS_KEY });
          memorySettings = normalizeSettings(result?.found ? result.value : {});
        } else {
          try {
            const value = await store.getJson({ namespace: NAMESPACE, key: SETTINGS_KEY });
            memorySettings = normalizeSettings(value);
          } catch {
            memorySettings = cloneDefaults();
          }
        }
        return structuredClone(memorySettings);
      }

      if (host.kind === "sillytavern") {
        const context = host.context;
        context.extensionSettings ??= {};
        context.extensionSettings[NAMESPACE] ??= cloneDefaults();
        memorySettings = normalizeSettings(context.extensionSettings[NAMESPACE]);
        return structuredClone(memorySettings);
      }

      return structuredClone(memorySettings);
    },

    async save(nextSettings) {
      memorySettings = normalizeSettings(nextSettings);

      if (host.kind === "tauritavern" && host.api.extension?.store) {
        await host.api.extension.store.setJson({
          namespace: NAMESPACE,
          key: SETTINGS_KEY,
          value: memorySettings,
        });
        return;
      }

      if (host.kind === "sillytavern") {
        const context = host.context;
        context.extensionSettings ??= {};
        context.extensionSettings[NAMESPACE] = memorySettings;
        context.saveSettingsDebounced?.();
      }
    },
  };
}
