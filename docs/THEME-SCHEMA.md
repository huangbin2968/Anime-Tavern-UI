# Theme Schema — Initial

Each built-in theme exports a stable `id`, localized `name`, `description`, content `version`, `appearance.colorScheme`, semantic color tokens, and small/medium/large corner radii.

The theme registry is the only built-in theme lookup source. Unknown IDs fall back to Black Gold. Theme tokens are scoped to the Anime Tavern UI root; they must not globally recolor host controls or third-party extensions.

Built-in launch themes:

1. Black Gold Fantasy — `black-gold`
2. Dreamy Girl — `dreamy-girl`
3. Future Tech — `future-tech`
4. Japanese Fantasy — `japanese-fantasy`
5. Gothic Night — `gothic-night`
6. Sky Fantasy — `sky-fantasy`

This is the initial schema, not the final user-import format. External theme packages require manifest validation, asset path validation, size limits, and script-free treatment before import support is enabled.
