import { detectHost, openNativeCharacter, readHostSnapshot, subscribeHostEvents } from "./src/host/host-adapter.js";
import { createSettingsStore } from "./src/storage/settings-store.js";
import { createAssetStore } from "./src/storage/asset-store.js";
import { auditAssetIntegrity } from "./src/storage/asset-integrity.js";
import { createAssetDeletionPreview, movePreviewedAssetsToTrash, restoreTrashedAsset } from "./src/storage/asset-recovery.js";
import { collectAssetReferences, dehydrateAssetUrls, hydrateAssetUrls, migrateInlineImages, removeUnreferencedAssets } from "./src/storage/asset-settings.js";
import { createSettingsBackup, restoreSettingsBackup } from "./src/storage/settings-backup.js";
import { mountShell } from "./src/ui/mount-shell.js";
import { findNativeChatControls, sendThroughNativeControls, stopThroughNativeControls } from "./src/host/native-chat-controls.js";
import { invokeNativeMessageAction, getNativeMessageActionAvailability } from "./src/host/native-message-actions.js";
import { createActivationGuard } from "./src/core/activation-guard.js";
import { disposeActivationResources } from "./src/core/dispose-activation.js";

let mounted = null;
let revokeAssetUrls = null;
let activeAssetStore = null;
let activationPromise = null;
let activationGeneration = null;
const activationGuard = createActivationGuard();

async function activateOnce(generation) {
  let localAssetStore = null;
  let localRevokeAssetUrls = null;
  try {
    const host = await detectHost(window);
    const store = createSettingsStore(host);
    let settings = await store.load();
    const recoveryState = store.getRecoveryState();
    const assetStore = createAssetStore();
    localAssetStore = assetStore;
    const migrated = recoveryState.needed
      ? { settings, created: [] }
      : await migrateInlineImages(settings, assetStore);
    if (migrated.created.length) {
      try {
        await store.save(migrated.settings);
        settings = migrated.settings;
      } catch (error) {
        await Promise.allSettled(migrated.created.map((id) => assetStore.delete(id)));
        throw error;
      }
    }
    if (!recoveryState.needed) {
      try { await removeUnreferencedAssets(settings, assetStore); }
      catch (error) { console.warn("[Anime Tavern UI] asset cleanup was skipped.", error); }
    }
    let hydrated = await hydrateAssetUrls(settings, assetStore);
    settings = hydrated.settings;
    localRevokeAssetUrls = hydrated.revoke;
    const dataUrlCache = new Map();
    const persistSettings = async () => {
      const durableSettings = dehydrateAssetUrls(settings, hydrated.urlToReference);
      const migratedRuntime = await migrateInlineImages(durableSettings, assetStore, dataUrlCache);
      try {
        await store.save(migratedRuntime.settings);
      } catch (error) {
        await Promise.allSettled(migratedRuntime.created.map((id) => assetStore.delete(id)));
        const createdReferences = new Set(migratedRuntime.created.map((id) => `asset://${id}`));
        for (const [dataUrl, reference] of dataUrlCache) {
          if (createdReferences.has(reference)) dataUrlCache.delete(dataUrl);
        }
        throw error;
      }
      try { await removeUnreferencedAssets(migratedRuntime.settings, assetStore, dataUrlCache); }
      catch (error) { console.warn("[Anime Tavern UI] asset cleanup was skipped.", error); }
    };
    const getSnapshot = () => readHostSnapshot(host, { permissions: settings.permissions });
    const getAssetProtectionSettings = async () => ({
      active: dehydrateAssetUrls(settings, hydrated.urlToReference),
      lastKnownGood: await store.loadLastKnownGood(),
      quarantined: await store.loadQuarantinedSettings(),
    });

    if (!activationGuard.isCurrent(generation)) {
      localRevokeAssetUrls?.();
      localRevokeAssetUrls = null;
      await localAssetStore?.close?.();
      localAssetStore = null;
      return;
    }
    activeAssetStore = localAssetStore;
    revokeAssetUrls = localRevokeAssetUrls;
    mounted = mountShell({
      host,
      settings,
      recoveryState,
      onAuditAssets: async () => auditAssetIntegrity(
        await getAssetProtectionSettings(),
        await assetStore.list(),
      ),
      onPrepareAssetDeletion: async (selectedIds) => createAssetDeletionPreview(
        await getAssetProtectionSettings(),
        await assetStore.list(),
        selectedIds,
      ),
      onMoveAssetsToTrash: async (preview) => movePreviewedAssetsToTrash({
        assetStore,
        getSettings: getAssetProtectionSettings,
        preview,
      }),
      onListAssetTrash: async () => (await assetStore.listTrash()).map(({ id, name, type, size, createdAt, trashedAt }) => ({
        id, name, type, size, createdAt, trashedAt,
      })),
      onRestoreAssetTrash: async (id) => restoreTrashedAsset(assetStore, id),
      onRestoreRecovery: async () => {
        const durableSnapshot = await store.loadLastKnownGood();
        if (!durableSnapshot) throw new Error("找不到有效的恢复快照。");
        const prepared = await hydrateAssetUrls(durableSnapshot, assetStore);
        try {
          await store.restoreLastKnownGood();
        } catch (error) {
          prepared.revoke?.();
          throw error;
        }
        const previousRevoke = localRevokeAssetUrls;
        settings = prepared.settings;
        hydrated = prepared;
        localRevokeAssetUrls = prepared.revoke;
        revokeAssetUrls = prepared.revoke;
        previousRevoke?.();
        mounted?.updateSettings(settings);
        return settings;
      },
      initialSnapshot: getSnapshot(),
      onSelectCharacter: (characterId) => openNativeCharacter(host, characterId),
      nativeChatAvailable: () => Boolean(findNativeChatControls()),
      onSendMessage: (text) => sendThroughNativeControls(text, findNativeChatControls()),
      onStopGeneration: () => stopThroughNativeControls(findNativeChatControls()),
      onMessageAction: (messageId, action) => invokeNativeMessageAction(messageId, action),
      onMessageActionAvailability: (messageId) => getNativeMessageActionAvailability(messageId),
      subscribe: (listener) => subscribeHostEvents(host, () => listener(getSnapshot())),
      onExportBackup: async () => createSettingsBackup(
        dehydrateAssetUrls(settings, hydrated.urlToReference),
        assetStore,
      ),
      onImportBackup: async (serialized) => {
        const restored = await restoreSettingsBackup(serialized, assetStore);
        const restoredAssetIds = [...collectAssetReferences(restored)];
        let nextHydrated;
        try {
          nextHydrated = await hydrateAssetUrls(restored, assetStore);
          const durableSettings = dehydrateAssetUrls(nextHydrated.settings, nextHydrated.urlToReference);
          await store.save(durableSettings);
        } catch (error) {
          nextHydrated?.revoke?.();
          await Promise.allSettled(restoredAssetIds.map((id) => assetStore.delete(id)));
          throw error;
        }
        const previousRevoke = revokeAssetUrls;
        settings = nextHydrated.settings;
        hydrated = nextHydrated;
        revokeAssetUrls = nextHydrated.revoke;
        previousRevoke?.();
        try { await removeUnreferencedAssets(dehydrateAssetUrls(settings, hydrated.urlToReference), assetStore); }
        catch (error) { console.warn("[Anime Tavern UI] post-restore asset cleanup was skipped.", error); }
        mounted?.updateSettings(settings);
        return settings;
      },
      onPermissionsChange: async (nextPermissions) => {
        const previous = settings.permissions;
        const permissions = { ...previous, ...nextPermissions };
        settings = { ...settings, permissions };
        try {
          await persistSettings();
          mounted?.update(getSnapshot());
          return true;
        } catch (error) {
          settings = { ...settings, permissions: previous };
          console.error("[Anime Tavern UI] could not save data permissions.", error);
          mounted?.update(getSnapshot());
          return false;
        }
      },
      onPortraitSettingsChange: async ({ characterPortraits, characterPositions, characterActions }) => {
        const previous = settings.ui;
        settings.ui = { ...previous, characterPortraits, characterPositions, characterActions };
        try { await persistSettings(); }
        catch (error) {
          settings.ui = previous;
          console.error("[Anime Tavern UI] could not save portrait settings.", error);
          return false;
        }
      },
      onSceneBackgroundChange: async (sceneBackgrounds) => {
        const previous = settings.ui;
        settings.ui = { ...previous, sceneBackgrounds };
        try { await persistSettings(); }
        catch (error) {
          settings.ui = previous;
          console.error("[Anime Tavern UI] could not save scene backgrounds.", error);
          return false;
        }
      },
      onSceneChange: async (scene) => {
        const previous = settings.ui?.scene;
        settings.ui = { ...settings.ui, scene };
        try { await persistSettings(); }
        catch (error) {
          settings.ui = { ...settings.ui, scene: previous };
          console.error("[Anime Tavern UI] could not save scene selection.", error);
          return false;
        }
      },
      onChatModeChange: async (chatMode) => {
        const previous = settings.ui?.chatMode;
        settings.ui = { ...settings.ui, chatMode };
        try { await persistSettings(); }
        catch (error) {
          settings.ui = { ...settings.ui, chatMode: previous };
          console.error("[Anime Tavern UI] could not save chat mode.", error);
          return false;
        }
      },
      onImportThemeProfile: async ({ themeId, overrides }) => {
        const previousTheme = settings.activeTheme;
        const previousOverrides = settings.ui?.themeOverrides;
        settings = { ...settings, activeTheme: themeId, ui: { ...settings.ui, themeOverrides: overrides } };
        try {
          await persistSettings();
          return true;
        } catch (error) {
          settings = { ...settings, activeTheme: previousTheme, ui: { ...settings.ui, themeOverrides: previousOverrides } };
          console.error("[Anime Tavern UI] could not save imported theme profile.", error);
          return false;
        }
      },
      onThemeCustomizationChange: async (themeOverrides) => {
        const previous = settings.ui?.themeOverrides;
        settings.ui = { ...settings.ui, themeOverrides };
        try { await persistSettings(); }
        catch (error) {
          settings.ui = { ...settings.ui, themeOverrides: previous };
          console.error("[Anime Tavern UI] could not save theme customization.", error);
          return false;
        }
      },
      onThemeChange: async (activeTheme) => {
        const previous = settings.activeTheme;
        settings.activeTheme = activeTheme;
        try { await persistSettings(); }
        catch (error) {
          settings.activeTheme = previous;
          console.error("[Anime Tavern UI] could not save active theme.", error);
          return false;
        }
      },
    });

    console.info("[Anime Tavern UI] initialized", {
      host: host.kind,
      capabilities: host.capabilities,
      liveCharacterCount: getSnapshot().characters.length,
    });
  } catch (error) {
    console.error("[Anime Tavern UI] initialization failed; host UI was left untouched.", error);
    localRevokeAssetUrls?.();
    if (revokeAssetUrls === localRevokeAssetUrls) revokeAssetUrls = null;
    if (activeAssetStore === localAssetStore) activeAssetStore = null;
    await localAssetStore?.close?.();
  }
}

export async function onActivate() {
  if (mounted) return;
  if (activationPromise && activationGuard.isCurrent(activationGeneration)) return activationPromise;
  const generation = activationGuard.begin();
  activationGeneration = generation;
  const pending = activateOnce(generation).finally(() => {
    if (activationPromise === pending) {
      activationPromise = null;
      activationGeneration = null;
    }
  });
  activationPromise = pending;
  return pending;
}

export function onDisable() {
  activationGuard.invalidate();
  const activeMount = mounted;
  const releaseAssetUrls = revokeAssetUrls;
  const assetStore = activeAssetStore;
  mounted = null;
  revokeAssetUrls = null;
  activeAssetStore = null;
  disposeActivationResources({
    disposeUi: () => activeMount?.dispose(),
    revokeAssets: () => releaseAssetUrls?.(),
    closeAssetStore: () => assetStore?.close?.(),
    onError: (error) => console.error("[Anime Tavern UI] cleanup failed.", error),
  });
}

// Keep the module bootstrap as a fallback for compatible hosts that do not invoke
// manifest lifecycle hooks. The activation guard makes the manifest hook idempotent.
void onActivate();
if (typeof window !== "undefined") window.addEventListener("pagehide", onDisable, { once: true });
