# Theme profile import and export

Theme profiles are portable, independent of full settings backups.

- Format identifier: `anime-tavern-ui-theme`
- Format version: `1`
- Maximum serialized size: 32 KB
- A profile contains one built-in theme ID and normalized color/radius overrides.
- Unknown theme IDs, malformed JSON, unsupported versions, and oversized files are rejected.
- Imported override keys are allow-listed and values are normalized by the same theme override validator used by settings storage.

The profile parser returns data only. The caller must explicitly apply and persist the returned theme ID and overrides; importing a profile does not execute code or modify settings by itself.
