# Development Plan

## Stage 0 — Foundation

- [x] Initialize repository and frontend extension manifest.
- [x] Implement layered configuration resolver with source tracing and unsafe-key rejection.
- [x] Add host feature detection and isolated settings persistence.
- [x] Add unit tests for configuration, host detection, and settings storage.
- [x] Register six V1.0 launch theme presets.
- [x] Add responsive theme selector shell and scoped visual tokens.
- [ ] Verify extension lifecycle against the user's exact TauriTavern build.
- [ ] Confirm host storage API behavior in an installed runtime.

## V1.0 — Core UI release

- [x] Six launch theme definitions and runtime selector foundation.
- [ ] Theme engine validation, inheritance integration, and import/export.
- [ ] Desktop three-column application shell.
- [ ] Mobile-first navigation and panel behavior.
- [ ] Traditional bubble and visual-novel presentation modes.
- [ ] Character list and basic per-character appearance overrides.
- [ ] Settings center, diagnostics, backup and restore.
- [ ] Full host-native action preservation and compatibility regression tests.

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
