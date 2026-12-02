# Host Integration Notes

## Confirmed host contracts

TauriTavern exposes its public frontend API at `window.__TAURITAVERN__.api`. Extensions wait for `window.__TAURITAVERN__.ready` (or `window.__TAURITAVERN_MAIN_READY__`) before using it. The TauriTavern extension guide documents the standard SillyTavern frontend extension directory and module-resource loading contract.

TauriTavern's extension store is global to this extension, not bound to a chat. Anime Tavern UI stores only its own settings there. The SillyTavern fallback stores the same settings under its unique `extensionSettings["anime-tavern-ui"]` namespace.

Both hosts expose the SillyTavern-compatible `SillyTavern.getContext()` frontend context. The adapter uses its character/chat fields only after the corresponding local permission is explicitly enabled.

## Data access permissions

Both permissions default to **off**:

- `characterData`: allows reading the loaded character list and the active character's display fields.
- `chatContent`: allows reading the current chat's visible message data for the alternate UI preview.

The permissions are independent. Granting one does not grant the other. Revoking either permission immediately refreshes the UI without that data. The extension does not write to character cards, chat messages, world-info, prompts, or generation state.

## Native behavior and layout

- Character selection is delegated to the host's native `openCharacterChat()` function.
- The optional composer is enabled only when a supported native input and send control are detected. It forwards text by filling the host input and clicking the host's send button; if those controls are unavailable, the composer remains disabled.
- Stop, regenerate, edit, delete, and swipe actions remain delegated to the host's native controls. Missing or disabled controls fail closed; Anime Tavern UI does not implement a separate generation or message-mutation pipeline.
- Message text is inserted with `textContent`, never interpreted as extension-provided HTML.
- TauriTavern layout support is feature-detected. The initial shell uses the host content viewport and safe-area CSS without duplicate keyboard or inset compensation.
- The UI does not take ownership of the host's `#chat` projection or register a ChatSurface participant.

## Lifecycle and compatibility

Third-party extension JavaScript is loaded as an ES module from the manifest `js` entry. The manifest declares the standard `hooks.activate` and `hooks.disable` lifecycle functions (`onActivate` and `onDisable`). The module also retains a guarded bootstrap fallback for compatible hosts that do not invoke lifecycle hooks; duplicate activation is prevented. SillyTavern documents `hooks` as an optional manifest field mapping lifecycle events to exported entry-module functions. TauriTavern hook dispatch still requires runtime verification.

The implementation is feature-detected and has not yet been installed in the user's exact TauriTavern build. Compatibility remains provisional until that runtime test is completed.
