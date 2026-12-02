# Anime Tavern UI

A modular anime-inspired UI system for TauriTavern / SillyTavern-compatible environments.

> Project status: active development. The UI shell, six theme presets, visual-novel presentation, local asset storage, settings backup/restore, and theme customization are implemented. Host compatibility is still provisional until runtime verification on supported TauriTavern and SillyTavern versions.

## Product direction

- Preserve the host application's native chat, generation, character, preset, world-info, and extension behavior.
- Separate themes, layout, scenes, character appearance overrides, assets, and host compatibility.
- Support desktop and mobile layouts as first-class targets.
- Keep core features local-first and apply least-privilege rules to extensions and imported resources.
- Treat compatibility as verified only after testing against an explicitly listed host version.

## Current implementation

- Responsive shell with bubble and visual-novel presentation modes.
- Six launch themes, plus validated color and corner-radius overrides.
- Optional, separately granted character-data and chat-content permissions.
- Character portraits, expressions, scene backgrounds, and local IndexedDB asset storage.
- Portable settings backup and restore, including referenced image assets.
- Host adapter and optional delegation to native chat controls and message actions.
- Automated unit tests run in GitHub Actions.

The UI remains an optional presentation layer. Native chat data, character cards, world information,
prompts, presets, and model settings remain owned by the host.

## Compatibility status

The manifest entry point and ES-module bootstrap are implemented. TauriTavern and SillyTavern
runtime compatibility is not yet certified: DOM selectors, host API capabilities, extension
loading, and mobile behavior must still be checked against real supported host builds.
Do not treat a passing Node.js test suite as a substitute for that runtime verification.

## Development

Requirements: Node.js 20 or later.

```sh
npm test
```

## Remaining V1.0 work

1. Configuration inheritance and source tracing.
2. Theme schema and theme engine.
3. Host compatibility adapter with feature detection and safe fallback.
4. Responsive UI shell and the six launch themes.
5. Chat presentation modes that preserve native message actions.
6. Settings, backup/restore, accessibility, and diagnostics.

The host entry point is implemented as an ES module. Final release remains gated on runtime verification against the declared host versions and a successful installation / upgrade / uninstall test.
