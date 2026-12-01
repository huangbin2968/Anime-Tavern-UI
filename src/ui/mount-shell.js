import { getTheme, listThemes } from "../themes/registry.js";

const SAMPLE_CHARACTERS = [
  { id: "sample-1", name: "伊莉雅·月影", detail: "月神殿 · 祭司助理", initials: "月", tone: "lilac" },
  { id: "sample-2", name: "莉莉丝", detail: "夜之精灵 · 旅伴", initials: "莉", tone: "rose" },
  { id: "sample-3", name: "黄霜焰", detail: "冒险者 · D-Rank", initials: "霜", tone: "gold" },
];

function applyTheme(themeId, target) {
  const theme = getTheme(themeId);
  target.dataset.atuiTheme = theme.id;
  target.dataset.atuiColorScheme = theme.appearance.colorScheme;

  for (const [key, value] of Object.entries(theme.appearance.colors)) {
    const token = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    target.style.setProperty(`--atui-${token}`, value);
  }
  for (const [key, value] of Object.entries(theme.appearance.radius ?? {})) {
    target.style.setProperty(`--atui-radius-${key}`, value);
  }
  return theme;
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

export function mountShell({ host, settings, onThemeChange }) {
  document.querySelector("[data-atui-root]")?.remove();

  const root = makeElement("div", "atui-root");
  root.dataset.atuiRoot = "true";

  const launcher = makeElement("button", "atui-launcher", "✦ Anime Tavern");
  launcher.type = "button";
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-label", "打开 Anime Tavern UI");

  const app = makeElement("section", "atui-app");
  app.hidden = true;
  app.setAttribute("aria-label", "Anime Tavern UI 主界面");

  const topbar = makeElement("header", "atui-topbar");
  const brand = makeElement("div", "atui-brand");
  brand.append(
    makeElement("span", "atui-brand-mark", "✦"),
    makeElement("span", "atui-brand-name", "ANIME TAVERN"),
  );
  const topActions = makeElement("div", "atui-top-actions");
  const hostStatus = makeElement("span", "atui-host-status",
    host.kind === "tauritavern" ? "TAURITAVERN" : "SILLYTAVERN");
  const themeSelect = makeElement("select", "atui-theme-select");
  themeSelect.setAttribute("aria-label", "切换主题");
  for (const theme of listThemes()) {
    const option = makeElement("option", "", theme.name);
    option.value = theme.id;
    themeSelect.append(option);
  }
  const close = makeElement("button", "atui-icon-button", "×");
  close.type = "button";
  close.setAttribute("aria-label", "关闭 Anime Tavern UI");
  topActions.append(hostStatus, themeSelect, close);
  topbar.append(brand, topActions);

  const workspace = makeElement("div", "atui-workspace");

  const sidebar = makeElement("aside", "atui-sidebar");
  const sideTitle = makeElement("div", "atui-section-heading", "角色");
  const search = makeElement("input", "atui-search");
  search.type = "search";
  search.placeholder = "搜索角色…";
  search.setAttribute("aria-label", "搜索角色");
  const characterList = makeElement("div", "atui-character-list");
  for (const character of SAMPLE_CHARACTERS) {
    const item = makeElement("button", `atui-character${character.id === "sample-1" ? " is-active" : ""}`);
    item.type = "button";
    item.dataset.characterId = character.id;
    const avatar = makeElement("span", `atui-avatar tone-${character.tone}`, character.initials);
    const meta = makeElement("span", "atui-character-meta");
    meta.append(makeElement("strong", "", character.name), makeElement("small", "", character.detail));
    item.append(avatar, meta);
    characterList.append(item);
  }
  const sideFooter = makeElement("div", "atui-sidebar-footer", "示例角色 · 尚未连接酒馆角色数据");
  sidebar.append(sideTitle, search, characterList, sideFooter);

  const chat = makeElement("main", "atui-chat");
  const chatHeader = makeElement("div", "atui-chat-header");
  const chatIdentity = makeElement("div", "atui-chat-identity");
  chatIdentity.append(
    makeElement("span", "atui-chat-avatar", "月"),
    makeElement("span", "atui-chat-title-group"),
  );
  const titleGroup = chatIdentity.lastChild;
  titleGroup.append(makeElement("strong", "", "伊莉雅·月影"), makeElement("small", "", "月神殿 · 祭司助理"));
  const modeToggle = makeElement("button", "atui-chat-mode", "切换视觉小说模式");
  modeToggle.type = "button";
  chatHeader.append(chatIdentity, modeToggle);

  const messages = makeElement("div", "atui-messages");
  const date = makeElement("div", "atui-date-divider", "今日 · 示例对话");
  const assistantMessage = makeElement("article", "atui-message assistant");
  assistantMessage.append(
    makeElement("span", "atui-message-avatar", "月"),
    makeElement("div", "atui-message-body"),
  );
  const assistantBody = assistantMessage.lastChild;
  assistantBody.append(
    makeElement("strong", "atui-message-name", "伊莉雅·月影"),
    makeElement("p", "atui-message-text", "欢迎来到 Anime Tavern UI。这里将逐步成为你的沉浸式二次元酒馆界面。"),
    makeElement("time", "atui-message-time", "示例消息"),
  );
  const userMessage = makeElement("article", "atui-message user");
  userMessage.append(makeElement("div", "atui-message-body"));
  userMessage.firstChild.append(
    makeElement("strong", "atui-message-name", "你"),
    makeElement("p", "atui-message-text", "先看看新的界面布局。"),
  );
  messages.append(date, assistantMessage, userMessage);

  const novelStage = makeElement("section", "atui-novel-stage");
  novelStage.hidden = true;
  novelStage.append(
    makeElement("div", "atui-novel-scene-label", "SCENE 01 · MOONLIT GARDEN"),
    makeElement("div", "atui-novel-character", "月"),
    makeElement("div", "atui-novel-dialogue"),
  );
  const novelDialogue = novelStage.lastChild;
  novelDialogue.append(
    makeElement("strong", "atui-novel-name", "伊莉雅·月影"),
    makeElement("p", "", "夜色正好。能和你一起在月光下散步，我很开心。"),
  );

  const composer = makeElement("div", "atui-composer");
  const composerHint = makeElement("span", "atui-composer-hint", "聊天输入区将在宿主适配阶段接入");
  const composerInput = makeElement("input", "atui-composer-input");
  composerInput.type = "text";
  composerInput.placeholder = "当前为界面预览，尚未连接真实聊天…";
  composerInput.disabled = true;
  const send = makeElement("button", "atui-send-button", "发送");
  send.type = "button";
  send.disabled = true;
  composer.append(composerHint, composerInput, send);
  chat.append(chatHeader, messages, novelStage, composer);

  const inspector = makeElement("aside", "atui-inspector");
  inspector.append(
    makeElement("div", "atui-section-heading", "角色信息"),
    makeElement("div", "atui-profile-art", "月"),
    makeElement("h3", "atui-profile-name", "伊莉雅·月影"),
    makeElement("p", "atui-profile-subtitle", "月神殿 · 祭司助理"),
    makeElement("div", "atui-info-divider"),
    makeElement("div", "atui-info-row", "关系　　命定之人"),
    makeElement("div", "atui-info-row", "好感度　52"),
    makeElement("div", "atui-info-note", "此处为布局示例，不读取真实角色卡数据。"),
  );

  const mobileNav = makeElement("nav", "atui-mobile-nav");
  const navItems = [
    ["characters", "角色", "♙"],
    ["chat", "聊天", "✧"],
    ["details", "详情", "▤"],
  ];
  for (const [id, label, icon] of navItems) {
    const button = makeElement("button", `atui-mobile-tab${id === "chat" ? " is-active" : ""}`);
    button.type = "button";
    button.dataset.target = id;
    button.append(makeElement("span", "atui-mobile-icon", icon), makeElement("small", "", label));
    mobileNav.append(button);
  }

  workspace.append(sidebar, chat, inspector);
  app.append(topbar, workspace, mobileNav);
  root.append(launcher, app);
  document.body.append(root);

  const activeTheme = getTheme(settings.activeTheme);
  themeSelect.value = activeTheme.id;
  applyTheme(activeTheme.id, root);

  const setOpen = (open) => {
    app.hidden = !open;
    launcher.hidden = open;
    launcher.setAttribute("aria-expanded", String(open));
    if (open) root.dataset.mobileView = "chat";
  };

  launcher.addEventListener("click", () => setOpen(true));
  close.addEventListener("click", () => setOpen(false));

  let chatMode = "bubble";
  modeToggle.addEventListener("click", () => {
    chatMode = chatMode === "bubble" ? "novel" : "bubble";
    const isNovel = chatMode === "novel";
    messages.hidden = isNovel;
    novelStage.hidden = !isNovel;
    modeToggle.textContent = isNovel ? "切换气泡模式" : "切换视觉小说模式";
    chatHeader.querySelector(".atui-chat-mode")?.setAttribute("aria-pressed", String(isNovel));
  });

  themeSelect.addEventListener("change", () => {
    const theme = applyTheme(themeSelect.value, root);
    onThemeChange?.(theme.id);
  });

  for (const button of mobileNav.querySelectorAll("[data-target]")) {
    button.addEventListener("click", () => {
      const target = button.dataset.target;
      root.dataset.mobileView = target;
      for (const tab of mobileNav.querySelectorAll("[data-target]")) {
        tab.classList.toggle("is-active", tab === button);
      }
    });
  }

  search.addEventListener("input", () => {
    const query = search.value.trim().toLocaleLowerCase();
    for (const item of characterList.querySelectorAll("[data-character-id]")) {
      const character = SAMPLE_CHARACTERS.find((entry) => entry.id === item.dataset.characterId);
      item.hidden = !`${character.name} ${character.detail}`.toLocaleLowerCase().includes(query);
    }
  });

  for (const item of characterList.querySelectorAll("[data-character-id]")) {
    item.addEventListener("click", () => {
      for (const other of characterList.querySelectorAll("[data-character-id]")) {
        other.classList.toggle("is-active", other === item);
      }
      const character = SAMPLE_CHARACTERS.find((entry) => entry.id === item.dataset.characterId);
      if (!character) return;
      chatIdentity.querySelector(".atui-chat-avatar").textContent = character.initials;
      titleGroup.querySelector("strong").textContent = character.name;
      titleGroup.querySelector("small").textContent = character.detail;
      inspector.querySelector(".atui-profile-art").textContent = character.initials;
      inspector.querySelector(".atui-profile-name").textContent = character.name;
      inspector.querySelector(".atui-profile-subtitle").textContent = character.detail;
      novelStage.querySelector(".atui-novel-character").textContent = character.initials;
      novelDialogue.querySelector(".atui-novel-name").textContent = character.name;
    });
  }

  return {
    setTheme(themeId) {
      const theme = applyTheme(themeId, root);
      themeSelect.value = theme.id;
      onThemeChange?.(theme.id);
    },
    dispose() {
      root.remove();
    },
  };
}
