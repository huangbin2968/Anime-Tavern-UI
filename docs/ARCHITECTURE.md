# Architecture Baseline

## Boundaries

- **Core:** pure configuration and theme logic; no dependency on TauriTavern DOM or globals.
- **Presentation:** responsive components and visual modes.
- **Host adapter:** the only layer allowed to inspect host capabilities or bind host lifecycle events.
- **Extensions:** optional integrations behind explicit capability checks and permission boundaries.
- **Storage:** Anime Tavern UI-owned configuration only; never silently persist chat content, credentials, character-card source data, or world-info data.

## Configuration precedence

Ordinary values are merged in this order (low to high):

1. System defaults
2. Global configuration
3. Active theme
4. Device-specific configuration
5. Active scene
6. Character-specific appearance configuration
7. User temporary overrides

Mandatory constraints are applied afterward: accessibility preferences, device safety constraints, and security policy. These constraints cannot be overridden by ordinary themes, scenes, characters, or temporary settings.

The resolver records the source of each effective leaf value. Manual locks apply only to explicitly locked properties.

## Host integration policy

Use public APIs and documented extension lifecycle hooks first. CSS variables and scoped styles handle visual adaptation. DOM adaptation is isolated in the host adapter and must include feature detection, version diagnostics, and fallback behavior. The core must not rewrite generation or chat-data workflows.

## Security

Imported themes are data, not executable programs. CSS and media assets do not receive script privileges. Advanced extensions must declare requested capabilities and remain subject to explicit user authorization and revocation.

## Compatibility

A host version is listed as supported only after installation, smoke, regression, and device testing. Detection alone is not proof of compatibility.
