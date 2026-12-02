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
- Local asset integrity audit: reports missing references, repeated references, and unreferenced candidates; cleanup requires a fresh audit and a reviewable deletion preview.
- Asset recycle bin: moves only confirmed orphan candidates into a separate IndexedDB store, supports per-item restore, and keeps permanent deletion behind an explicit confirmation API.
- Read-only asset library health report: checks record/blob metadata and image-signature consistency, SHA-256 content duplicates when Web Crypto is available, MIME and reference-derived usage categories, active/recycle-bin byte totals, restore ID conflicts, and browser storage quota estimates. Large libraries are inspected in asynchronous batches; unavailable hashing is reported as unverified rather than guessed. No automatic repair, deletion, expiry, or purge is performed.
- Portable settings backup and restore, including referenced image assets.
- Host adapter and optional delegation to native chat controls and message actions.
- Automated unit tests and extension package-integrity checks run in GitHub Actions.
- A minimal runtime package allowlist is defined; the dry-run tarball contains the manifest, entry point, stylesheet, README, and all runtime modules without development tests.

The UI remains an optional presentation layer. Native chat data, character cards, world information,
prompts, presets, and model settings remain owned by the host.

## Settings migration and recovery

- Settings use an independent `schemaVersion`; it is not the application package version.
- Legacy settings are normalized in memory and are not silently rewritten during load.
- Before each settings save, the store writes a detached, versioned last-known-good snapshot to its own recovery key.
- The snapshot reader validates its format, timestamp, and settings schema before returning a copy.
- If snapshot persistence fails, the new settings are not committed. Imported backup assets are also rolled back when the settings write fails.
- If stored settings are invalid but a valid recovery snapshot exists, startup uses the snapshot in memory and displays an explicit recovery notice; it does not overwrite the original settings until the user confirms recovery.
- If both the settings and recovery snapshot are invalid or unavailable, initialization stops without replacing either record with defaults.
- A newer unsupported settings schema is a hard compatibility stop: an older snapshot is never used as fallback. Host storage read errors are also surfaced instead of being treated as empty settings.
- When the user confirms recovery, the damaged settings are first copied to a separate quarantine record. If that quarantine write fails, the original settings are not replaced.
- While recovery is pending, settings writes and orphan-asset cleanup are suspended.
- The manual asset audit compares durable `asset://` references with a complete IndexedDB listing. It ignores external, blob, and inline data URLs; incomplete or ambiguous listings fail closed.
- Asset deletion is a separate, explicit workflow. A preview is created only for selected orphan candidates after a complete audit; references and asset metadata are checked again immediately before moving. If any check fails, the operation stops.
- Runtime startup, settings saves, and backup restore never automatically delete unreferenced assets. The manual workflow is the only cleanup path.
- Asset audits and deletion previews include active settings, the last-known-good recovery snapshot, and quarantined settings, so resources still needed by recovery data are not treated as orphans.
- Assets moved to the dedicated IndexedDB recycle-bin store retain their original blobs and metadata. Users can restore items individually. Permanent deletion requires a two-step confirmation in the recycle-bin interface and a separate explicit confirmation flag in the storage API; it is never part of routine cleanup.
- Batch move failures trigger best-effort rollback of already moved items. No automatic expiry or background purge is performed.
- Recovery preflights referenced local assets before committing the restored settings, so missing/corrupt assets prevent the recovery write.

- Recovery snapshots are a safety copy, not an automatic downgrade mechanism. A configuration declaring a newer unsupported schema is rejected rather than overwritten with an older snapshot.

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

1. Finish release packaging and verify every manifest entry point and referenced resource.
2. Complete startup / disable / re-enable lifecycle regression and storage cleanup checks.
3. Run automated tests and review the release candidate for security and accessibility regressions.
4. Verify installation, upgrade, disable, re-enable, and uninstall on supported TauriTavern and SillyTavern builds.
5. Complete desktop and mobile runtime checks, then publish a tagged V1.0 release only after host verification.
