import { detectHost } from "./src/host/host-adapter.js";
import { createSettingsStore } from "./src/storage/settings-store.js";
import { mountShell } from "./src/ui/mount-shell.js";

let mounted = null;

export async function onActivate() {
  if (mounted) return;

  try {
    const host = await detectHost(window);
    const store = createSettingsStore(host);
    const settings = await store.load();

    mounted = mountShell({
      host,
      settings,
      onThemeChange: async (activeTheme) => {
        await store.save({ ...settings, activeTheme });
      },
    });

    console.info("[Anime Tavern UI] initialized", {
      host: host.kind,
      capabilities: host.capabilities,
    });
  } catch (error) {
    console.error("[Anime Tavern UI] initialization failed; host UI was left untouched.", error);
  }
}

export function onDisable() {
  mounted?.dispose();
  mounted = null;
}
