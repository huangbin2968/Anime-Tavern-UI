# Theme customization

Anime Tavern UI stores visual overrides in its own settings under `ui.themeOverrides`.
Overrides are applied after the selected preset, so switching presets keeps the user's
explicit custom values until they are reset.

## Supported controls

- Background, panel, raised-surface, text, muted-text, accent, strong-accent and border colors.
- Small, medium and large corner radii, derived from the editor's radius slider.
- Restore preset defaults, which clears all custom overrides for the active UI theme.

## Validation and safety

Color overrides accept only six-digit hexadecimal values. Radius overrides are limited
to integer pixel values from 0 to 32. Unknown tokens and malformed values are discarded.
No custom CSS, HTML, or JavaScript is accepted or evaluated.

Overrides are scoped to the Anime Tavern UI root and do not rewrite host application styles.
