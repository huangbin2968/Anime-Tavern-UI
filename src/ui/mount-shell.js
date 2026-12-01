import blackGoldTheme from "../themes/black-gold/theme.json" with { type: "json" };

const THEMES = new Map([[blackGoldTheme.id, blackGoldTheme]]);

function applyTheme(themeId) {
  const theme = THEMES.get(themeId) ?? blackGoldTheme;
  const root = document.documentElement;
  root.dataset.atuiTheme = theme.id;

  const colors = theme.appearance.colors;
  root.style.setProperty("--atui-bg", colors.background);
  root.style.setProperty("--atui-surface", colors.surface);
  root.style.setProperty("--atui-surface-raised", colors.surfaceRaised);
  root.style.setProperty("--atui-text", colors.text);
  root.style.setProperty("--atui-muted", colors.muted);
  root.style.setProperty("--atui-accent", colors.accent);
  root.style.setProperty("--atui-accent-strong", colors.accentStrong);
  root.style.setProperty("--atui-border", colors.border);
}

export function mountShell({ host, settings, onThemeChange }) {
  const existing = document.querySelector("[data-atui-root]");
  if (existing) existing.remove();

  const root = document.createElement("div");
  root.className = "atui-root";
  root.dataset.atuiRoot = "true";

  const launcher = document.createElement("button");
  launcher.className = "atui-launcher";
  launcher.type = "button";
  launcher.textContent = "✦ Anime Tavern";
  launcher.setAttribute("aria-expanded", "false");

  const panel = document.createElement("section");
  panel.className = "atui-panel";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Anime Tavern UI");

  const heading = document.createElement("div");
  heading.className = "atui-heading";
  heading.textContent = "Anime Tavern UI";

  const status = document.createElement("p");
  status.className = "atui-status";
  status.textContent = `宿主：${host.kind === "tauritavern" ? "TauriTavern" : "SillyTavern"} · 基础框架已加载`;

  const themeLabel = document.createElement("label");
  themeLabel.className = "atui-theme-label";
  themeLabel.textContent = "当前主题";

  const themeValue = document.createElement("span");
  themeValue.className = "atui-theme-value";
  themeValue.textContent = "黑金幻想";

  themeLabel.append(themeValue);
  panel.append(heading, status, themeLabel);
  root.append(launcher, panel);
  document.body.append(root);

  const activeTheme = settings.activeTheme ?? "black-gold";
  applyTheme(activeTheme);

  launcher.addEventListener("click", () => {
    const opening = panel.hidden;
    panel.hidden = !opening;
    launcher.setAttribute("aria-expanded", String(opening));
  });

  return {
    setTheme(themeId) {
      applyTheme(themeId);
      onThemeChange?.(themeId);
    },
    dispose() {
      root.remove();
      delete document.documentElement.dataset.atuiTheme;
    },
  };
}
