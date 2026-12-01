# Anime Tavern UI

A modular anime-inspired UI system for TauriTavern / SillyTavern-compatible environments.

> Project status: early development. The initial work establishes the configuration core and architecture boundaries before integrating with host-specific APIs.

## Product direction

- Preserve the host application's native chat, generation, character, preset, world-info, and extension behavior.
- Separate themes, layout, scenes, character appearance overrides, assets, and host compatibility.
- Support desktop and mobile layouts as first-class targets.
- Keep core features local-first and apply least-privilege rules to extensions and imported resources.
- Treat compatibility as verified only after testing against an explicitly listed host version.

## Development

Requirements: Node.js 20 or later.

```sh
npm test
```

## Planned V1.0 foundation

1. Configuration inheritance and source tracing.
2. Theme schema and theme engine.
3. Host compatibility adapter with feature detection and safe fallback.
4. Responsive UI shell and the six launch themes.
5. Chat presentation modes that preserve native message actions.
6. Settings, backup/restore, accessibility, and diagnostics.

The exact host extension entry point will be implemented only after confirming the target TauriTavern/SillyTavern extension lifecycle and supported APIs. No host internals are assumed in the core modules.
