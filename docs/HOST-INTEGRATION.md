# Host Integration Notes

## TauriTavern

The current TauriTavern host contract exposes its public API under `window.__TAURITAVERN__.api`. Wait for `window.__TAURITAVERN__.ready` (or the documented main-ready promise fallback) before using it.

The extension uses the host-owned extension store at `api.extension.store` for persistent JSON settings when available. This keeps Anime Tavern UI data separate from chat content and character-card data.

The layout API is feature-detected. The initial shell relies on normal viewport CSS and safe-area environment variables; it does not apply duplicate keyboard or inset compensation.

## SillyTavern compatibility fallback

The extension manifest follows the frontend extension format. If the TauriTavern host API is absent, the adapter falls back to `SillyTavern.getContext()` and stores only the extension's own settings under a unique `extensionSettings` key.

No server-side plugin is required.

## Boundaries

- The initial release does not read or write chat messages, character-card source data, or world-info.
- The extension does not intercept generation.
- Host APIs are feature-detected; undocumented DOM selectors are not used for core behavior.
- A missing or unsupported host causes initialization to fail closed without changing the host UI.
