import { detectHost, openNativeCharacter, readHostSnapshot, subscribeHostEvents } from "./src/host/host-adapter.js";
import { createSettingsStore } from "./src/storage/settings-store.js";
import { mountShell } from "./src/ui/mount-shell.js";
import { findNativeChatControls, sendThroughNativeControls, stopThroughNativeControls } from "./src/host/native-chat-controls.js";
import { invokeNativeMessageAction } from "./src/host/native-message-actions.js";

let mounted = null;

export async function onActivate() {
  if (mounted) return;
  try {
    const host = await detectHost(window);
    const store = createSettingsStore(host);
    const settings = await store.load();
    const getSnapshot = () => readHostSnapshot(host, { permissions: settings.permissions });

    mounted = mountShell({
      host,
      settings,
      initialSnapshot: getSnapshot(),
      onSelectCharacter: (characterId) => openNativeCharacter(host, characterId),
      nativeChatAvailable: () => Boolean(findNativeChatControls()),
      onSendMessage: (text) => sendThroughNativeControls(text, findNativeChatControls()),
      onStopGeneration: () => stopThroughNativeControls(findNativeChatControls()),
      onMessageAction: (messageId, action) => invokeNativeMessageAction(messageId, action),
      subscribe: (listener) => subscribeHostEvents(host, () => listener(getSnapshot())),
      onPermissionsChange: async (nextPermissions) => {
        const permissions = { ...settings.permissions, ...nextPermissions };
        try {
          await store.save({ ...settings, permissions });
          settings.permissions = permissions;
          mounted?.update(getSnapshot());
        } catch (error) {
          console.error("[Anime Tavern UI] could not save data permissions.", error);
          mounted?.update(getSnapshot());
        }
      },
      onPortraitSettingsChange: async ({ characterPortraits, characterPositions, characterActions }) => {
        settings.ui = { ...settings.ui, characterPortraits, characterPositions, characterActions };
        await store.save(settings);
      },
      onSceneBackgroundChange: async (sceneBackgrounds) => {
        settings.ui = { ...settings.ui, sceneBackgrounds };
        await store.save(settings);
      },
      onSceneChange: async (scene) => {
        settings.ui = { ...settings.ui, scene };
        await store.save(settings);
      },
      onChatModeChange: async (chatMode) => {
        settings.ui = { ...settings.ui, chatMode };
        await store.save(settings);
      },
      onThemeChange: async (activeTheme) => {
        settings.activeTheme = activeTheme;
        await store.save(settings);
      },
    });

    console.info("[Anime Tavern UI] initialized", {
      host: host.kind,
      capabilities: host.capabilities,
      liveCharacterCount: getSnapshot().characters.length,
    });
  } catch (error) {
    console.error("[Anime Tavern UI] initialization failed; host UI was left untouched.", error);
  }
}

export function onDisable() {
  mounted?.dispose();
  mounted = null;
}

// Third-party manifests load this file as an ES module; custom manifest hook
// names are not part of the SillyTavern extension loader contract.
void onActivate();
