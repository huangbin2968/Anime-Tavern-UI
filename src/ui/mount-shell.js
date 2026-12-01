import { getTheme, listThemes } from "../themes/registry.js";

function applyTheme(themeId, target) {
  const theme = getTheme(themeId);
  target.dataset.atuiTheme = theme.id;
  target.dataset.atuiColorScheme = theme.appearance.colorScheme;

  const colors = theme.appearance.colors;
  for (const [key, value] of Object.entries(colors)) {
    const token = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    target.style.setProperty(`--atui-${token}`, value);
  }

  const radii = theme.appearance.radius ?? {};
  for (const [key, value] of Object.entries(radii)) {
    target.style.setProperty(`--atui-radius-${key}`, value);
  }
  return theme;
}

export function mountShell({ host, settings, onThemeChange }) {
  document.querySelector("[data-atui-root]")?.remove();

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

  const header = document.createElement("header");
  header.className = "atui-panel-header";

  const headingWrap = document.createElement("div");
  const eyebrow = document.createElement("span");
  eyebrow.className = "atui-eyebrow";
  eyebrow.textContent = "THEME STUDIO";
  const heading = document.createElement("h2");
  heading.className = "atui-heading";
  heading.textContent = "Anime Tavern UI";
  headingWrap.append(eyebrow, heading);

  const close = document.createElement("button");
  close.className = "atui-close";
  close.type = "button";
  close.textContent = "×";
  close.setAttribute("aria-label", "关闭面板");
  header.append(headingWrap, close);

  const status = document.createElement("p");
  status.className = "atui-status";
  status.textContent = `宿主：${host.kind === "tauritavern" ? "TauriTavern" : "SillyTavern"} · 核心 UI 框架`;

  const themeField = document.createElement("label");
  themeField.className = "atui-field";
  const themeCaption = document.createElement("span");
  themeCaption.textContent = "选择主题";
  const themeSelect = document.createElement("select");
  themeSelect.className = "atui-select";
  themeSelect.setAttribute("aria-label", "选择 Anime Tavern UI 主题");

  for (const theme of listThemes()) {
    const option = document.createElement("option");
    option.value = theme.id;
    option.textContent = theme.name;
    themeSelect.append(option);
  }
  themeField.append(themeCaption, themeSelect);

  const description = document.createElement("p");
  description.className = "atui-description";

  const footer = document.createElement("footer");
  footer.className = "atui-panel-footer";
  footer.textContent = "本地主题 · 不修改聊天数据";

  panel.append(header, status, themeField, description, footer);
  root.append(launcher, panel);
  document.body.append(root);

  const initialTheme = getTheme(settings.activeTheme);
  themeSelect.value = initialTheme.id;
  description.textContent = initialTheme.description;
  applyTheme(initialTheme.id, root);

  const setOpen = (open) => {
    panel.hidden = !open;
    launcher.setAttribute("aria-expanded", String(open));
  };

  launcher.addEventListener("click", () => setOpen(panel.hidden));
  close.addEventListener("click", () => setOpen(false));

  themeSelect.addEventListener("change", () => {
    const theme = applyTheme(themeSelect.value, root);
    description.textContent = theme.description;
    onThemeChange?.(theme.id);
  });

  return {
    setTheme(themeId) {
      const theme = applyTheme(themeId, root);
      themeSelect.value = theme.id;
      description.textContent = theme.description;
      onThemeChange?.(theme.id);
    },
    dispose() {
      root.remove();
    },
  };
}
