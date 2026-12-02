# Development Plan

## Stage 0 — Foundation

- [x] Initialize repository and frontend extension manifest.
- [x] Implement layered configuration resolver with source tracing and unsafe-key rejection.
- [x] Add host feature detection and isolated settings persistence.
- [x] Add unit tests for configuration, host detection, and settings storage.
- [x] Register six V1.0 launch theme presets.
- [x] Add responsive shell and scoped visual tokens.
- [x] Verify official TauriTavern and SillyTavern frontend extension contracts from upstream source.
- [x] Add separate opt-in permissions for character metadata and chat text.
- [ ] Verify extension activation and storage in the user's exact TauriTavern build.

## V1.0 — Core UI release

- [x] Six launch theme definitions and runtime selector foundation.
- [x] Desktop three-column UI preview shell.
- [x] Mobile navigation and responsive panel layout.
- [x] Bubble and visual-novel presentation preview.
- [x] Opt-in live character list and current chat text adapter.
- [x] Native host chat controls and full visual message rendering foundation (runtime host verification pending).
- [x] Theme profile import/export with format validation and persistence (runtime host verification pending).
- [x] Theme-token driven chat message visual polish: assistant/user bubble distinction, avatar framing, metadata and native action toolbar styling (runtime host verification pending).
- [x] Group chat speaker identity: stable per-speaker accent colors across message avatar, name and bubble (runtime host verification pending).
- [x] Visual-novel dialogue stays synchronized with the focused cast member when other speakers send new messages (runtime host verification pending).
- [x] Preserve a manually focused speaker in the visible cast when newer speakers would otherwise push them out (runtime host verification pending).
- [x] Coordinate incoming portrait transitions with outgoing character departures; honor reduced-motion preferences (runtime host verification pending).
- [x] Establish active-speaker emphasis and supporting-cast depth hierarchy across desktop and mobile layouts (runtime host verification pending).
- [x] Refine mobile visual-novel stage: compact touch cast strip, safe-area spacing, portrait/dialogue separation, and landscape layout (runtime host verification pending).
- [x] Link speaking portraits to the latest speaker when a dedicated speaking-expression asset exists, without overwriting the user's saved expression choice (runtime host verification pending).
- [x] Harden scene crossfade completion: ignore bubbled child animations, handle rapid scene changes, roll back failed saves, and respect reduced-motion settings (runtime host verification pending).
- [x] Character-specific portrait overrides: upload expression assets per character and restore the host avatar without changing saved positions or action preferences (runtime host verification pending).
- [x] Roll back unsaved expression selections and restore the previous portrait when host persistence fails (runtime host verification pending).
- [x] Add privacy-safe runtime diagnostics for host recognition, persistence, native chat controls, host events, IndexedDB, file APIs, reduced-motion support, and explicit permission state (runtime host verification pending).
- [x] Integrate privacy-safe runtime diagnostics and configuration backup controls in the settings center (runtime host verification pending).
- [x] Validate restored and exported backup image signatures, enforce the 50 MB serialized file limit, and roll back partially restored assets on failure.
- [x] Keep legacy data-URL cache entries consistent when orphan asset deletion fails; add regression coverage for retry-safe cleanup.
- [x] Keep character-data and chat-content permissions disabled after backup restore; require fresh explicit opt-in.
- [x] Settings center integration polish: permission save feedback, failed-save rollback, and privacy diagnostics synchronization after permission changes and backup restore.
- [x] Automated backup/restore regression: image signature and size validation, duplicate/missing asset rejection, ID remapping, private-permission reset, and rollback of partially restored assets.
- [ ] Real TauriTavern desktop/mobile regression tests.
- [ ] Real TauriTavern desktop/mobile regression tests.

## V1.1 — Full customization

- [ ] Visual theme editor, layout editor, asset management, richer accessibility and configuration snapshots.

## V1.2 — Scenes and immersion

- [ ] Scene editor, automatic rules, advanced backgrounds, animation/audio tools, expanded plugin adapters.

## V2.0 — Open ecosystem

- [ ] Community resource catalog, author tools, reviews, extension SDK, synchronization and governance.

## Release gates

- No P0 privacy, security, or data-loss issue.
- No P1 failure of core chat or host-native behavior.
- Compatibility claims require test evidence.
- Desktop and mobile acceptance are both required.
- Automated tests do not replace real TauriTavern installation and device testing.


## Release readiness gate

- [x] Manifest entry points and activation / disable hook declarations are covered by automated tests.
- [x] Startup generation guard prevents a delayed initialization from mounting after disable.
- [x] Re-enable can supersede an invalidated pending startup without its stale completion clearing the new activation.
- [x] Define a minimal runtime package allowlist and run `npm pack --dry-run` in CI; verified 35 runtime/package files are included and development tests are excluded.
- [ ] Validate installation, upgrade, disable, re-enable, and uninstall in real TauriTavern and SillyTavern builds.
- [ ] Validate desktop and mobile layouts and native chat interactions in real host runtimes.
- [ ] Create a tagged release only after the host verification items above pass.
