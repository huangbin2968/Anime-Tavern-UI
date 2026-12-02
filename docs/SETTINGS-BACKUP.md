# Settings Backup Format

Anime Tavern UI backups use a versioned JSON envelope:

- `format`: `anime-tavern-ui-backup`
- `formatVersion`: currently `1`
- `exportedAt`: ISO timestamp
- `settings`: the user's UI settings snapshot
- `assets`: image records referenced by the settings, encoded as base64

The backup includes referenced IndexedDB image assets, so character portraits, expressions, and scene backgrounds can travel with the settings. It does not include host chat history, character cards, API keys, presets, or world info.

Restore validates the envelope, image MIME types, per-image 5 MB limit, aggregate 50 MB limit, duplicate IDs, and every referenced asset. Imported images are written into the destination IndexedDB store and all asset references are remapped to newly generated local IDs. If any write fails, all assets created by that restore attempt are deleted.

The format contains no executable JavaScript. Future format changes must increment `formatVersion` and provide an explicit migration path.
