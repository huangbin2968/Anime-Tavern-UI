# Host compatibility verification plan

This checklist separates automated module tests from real browser / host integration tests. A green Node.js test run does not certify the extension against a host application.

## Declared targets

| Target | Baseline | Status |
| --- | --- | --- |
| TauriTavern | User-reported 2.5.1; SillyTavern compatibility baseline 1.19.1 | Not runtime-verified |
| SillyTavern | 1.19.1 compatibility baseline | Not runtime-verified |
| Desktop browser | Chromium-based host browser | Not runtime-verified |
| Mobile browser / embedded webview | Android viewport and touch interaction | Not runtime-verified |

Reconfirm exact host versions immediately before release testing.

## Install and lifecycle

- [ ] Install from the GitHub repository using the host extension manager.
- [ ] Confirm manifest is discovered and `index.js` loads as an ES module.
- [ ] Confirm `hooks.activate` calls `onActivate` without creating duplicate roots.
- [ ] Confirm `hooks.disable` calls `onDisable`, removes the UI root, revokes object URLs, and closes IndexedDB.
- [ ] Reload the host and confirm settings and assets persist.
- [ ] Update the extension and confirm existing settings migrate without data loss.
- [ ] Uninstall the extension and verify no host chat or character data is modified.

## Host integration and native behavior

- [ ] Detect the host without relying on undocumented globals.
- [ ] Confirm the TauriTavern ready promise is awaited before reading its public API.
- [ ] Confirm settings use only the extension's own namespace.
- [ ] Confirm character and chat permissions default to off.
- [ ] Grant and revoke each permission independently; verify data disappears immediately on revoke.
- [ ] Confirm character switching delegates to the host's native navigation function.
- [ ] Confirm send, stop, edit, delete, regenerate, and swipe actions remain host-owned.
- [ ] Confirm missing selectors or APIs disable only the corresponding optional action.
- [ ] Switch chats and characters repeatedly; verify the view follows the active host context.

## UI, storage, and recovery

- [ ] Check all six themes and custom color / radius overrides.
- [ ] Check bubble and visual-novel modes.
- [ ] Check portrait, expression, action, position, and scene-background persistence.
- [ ] Export a backup containing images, then import it into a clean extension settings namespace.
- [ ] Test malformed, oversized, missing-image, and unsupported-version backups.
- [ ] Simulate storage write failures and confirm UI and persisted settings roll back.
- [ ] Confirm no image object URLs or IndexedDB handles remain after disable.

## Responsive and accessibility

- [ ] Desktop wide viewport, laptop viewport, tablet, and narrow Android viewport.
- [ ] Short viewport with on-screen keyboard open.
- [ ] Touch targets, scrolling, dialogs, file pickers, and safe-area insets.
- [ ] Keyboard-only navigation and visible focus.
- [ ] `prefers-reduced-motion` behavior.
- [ ] Contrast and text overflow at larger font scaling.

## Release gate

Do not label a build as a supported test release until:

1. All automated tests pass.
2. Install, activate, disable, reload, update, and uninstall are verified on at least one declared host.
3. Native chat behavior and permission revocation pass on that host.
4. Desktop and mobile smoke tests pass.
5. Known limitations and the exact tested host version are recorded in the release notes.
