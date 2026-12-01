import blackGold from "./presets/black-gold.js";
import dreamyGirl from "./presets/dreamy-girl.js";
import futureTech from "./presets/future-tech.js";
import japaneseFantasy from "./presets/japanese-fantasy.js";
import gothicNight from "./presets/gothic-night.js";
import skyFantasy from "./presets/sky-fantasy.js";

export const THEMES = Object.freeze([
  blackGold, dreamyGirl, futureTech, japaneseFantasy, gothicNight, skyFantasy,
]);

const byId = new Map(THEMES.map((theme) => [theme.id, theme]));

export function getTheme(id) {
  return byId.get(id) ?? blackGold;
}

export function listThemes() {
  return THEMES.map(({ id, name, description, appearance }) => ({
    id, name, description, colorScheme: appearance.colorScheme, colors: appearance.colors,
  }));
}
