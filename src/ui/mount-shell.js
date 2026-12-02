import { assignNovelPositions, normalizeNovelAction, resolveNovelExpression, selectNovelCast } from "./novel-cast.js";
import { renderMarkdown } from "./markdown-renderer.js";
import { getTheme, listThemes } from "../themes/registry.js";
import { normalizeThemeOverrides, THEME_COLOR_TOKENS } from "../themes/theme-overrides.js";
import { createThemeProfile, parseThemeProfile } from "../themes/theme-profile.js";
import { shouldAutoScrollToLatest } from "./chat-scroll.js";
import { getGroupSpeakerHue } from "./group-speaker.js";
import { findLatestSpeakerMessage } from "./novel-dialogue.js";
import { isSceneTransitionEnd } from "./scene-transition.js";
import { removeCharacterPortraitOverride } from "./novel-portrait.js";
import { createDiagnosticsReport } from "./diagnostics.js";
import { createDisposalScope } from "../core/disposal-scope.js";

function el(tag, className = "", text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function applyTheme(themeId, target, overrides = {}) {
  const theme = getTheme(themeId);
  target.dataset.atuiTheme = theme.id;
  target.dataset.atuiColorScheme = theme.appearance.colorScheme;
  const safeOverrides = normalizeThemeOverrides(overrides);
  const colors = { ...theme.appearance.colors, ...safeOverrides.colors };
  const radius = { ...(theme.appearance.radius ?? {}), ...safeOverrides.radius };
  for (const [key, value] of Object.entries(colors)) {
    const token = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    target.style.setProperty(`--atui-${token}`, value);
  }
  for (const [key, value] of Object.entries(radius)) {
    target.style.setProperty(`--atui-radius-${key}`, value);
  }
  return theme;
}

export function mountShell({
  host, settings, onThemeChange, onThemeCustomizationChange, onImportThemeProfile, onChatModeChange, onSceneChange, onSceneBackgroundChange, onPortraitSettingsChange, onPermissionsChange, onExportBackup, onImportBackup, initialSnapshot, recoveryState, onRestoreRecovery, onInspectAssetLibrary, onAuditAssets, onPrepareAssetDeletion, onMoveAssetsToTrash, onListAssetTrash, onRestoreAssetTrash, onPurgeAssetTrash,
  onSelectCharacter, onSendMessage, onStopGeneration, onMessageAction, onMessageActionAvailability, nativeChatAvailable = false, subscribe,
}) {
  document.querySelector("[data-atui-root]")?.remove();
  const disposal = createDisposalScope();

  const root = el("div", "atui-root");
  root.dataset.atuiRoot = "true";
  const launcher = el("button", "atui-launcher", "✦ Anime Tavern");
  launcher.type = "button";
  launcher.setAttribute("aria-expanded", "false");
  launcher.setAttribute("aria-label", "打开 Anime Tavern UI");

  const app = el("section", "atui-app");
  app.hidden = true;
  const lightbox = el("div", "atui-lightbox");
  lightbox.hidden = true;
  lightbox.setAttribute("role", "dialog");
  lightbox.setAttribute("aria-modal", "true");
  lightbox.setAttribute("aria-label", "图片预览");
  const lightboxClose = el("button", "atui-lightbox-close", "×");
  lightboxClose.type = "button";
  lightboxClose.setAttribute("aria-label", "关闭图片预览");
  const lightboxImage = el("img", "atui-lightbox-image");
  lightboxImage.alt = "聊天图片预览";
  lightbox.append(lightboxClose, lightboxImage);
  const openLightbox = (src) => {
    if (!src) return;
    lightboxImage.src = src;
    lightbox.hidden = false;
    lightboxClose.focus();
  };
  const closeLightbox = () => {
    lightbox.hidden = true;
    lightboxImage.removeAttribute("src");
  };
  lightboxClose.addEventListener("click", closeLightbox);
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) closeLightbox();
  });
  lightboxImage.addEventListener("click", closeLightbox);
  app.setAttribute("aria-label", "Anime Tavern UI 主界面");

  const topbar = el("header", "atui-topbar");
  const brand = el("div", "atui-brand");
  brand.append(el("span", "atui-brand-mark", "✦"), el("span", "atui-brand-name", "ANIME TAVERN"));
  const topActions = el("div", "atui-top-actions");
  const hostStatus = el("span", "atui-host-status",
    host.kind === "tauritavern" ? "TAURITAVERN" : "SILLYTAVERN");
  const themePicker = el("div", "atui-theme-picker");
  const themeSelect = el("select", "atui-theme-select");
  themeSelect.setAttribute("aria-label", "切换主题");
  for (const theme of listThemes()) {
    const option = el("option", "", theme.name);
    option.value = theme.id;
    themeSelect.append(option);
  }
  const themePreview = el("div", "atui-theme-preview");
  const themeDescription = el("small", "atui-theme-description");
  themePicker.append(themeSelect, themePreview, themeDescription);
  const close = el("button", "atui-icon-button", "×");
  close.type = "button";
  close.setAttribute("aria-label", "关闭 Anime Tavern UI");
  topActions.append(hostStatus, themePicker, close);
  topbar.append(brand, topActions);

  const recoveryBanner = el("section", "atui-recovery-banner");
  recoveryBanner.hidden = recoveryState?.needed !== true;
  recoveryBanner.setAttribute("role", "alert");
  const recoveryMessage = el("div", "atui-recovery-message",
    recoveryState?.available
      ? "检测到设置异常，当前暂时使用上一份有效快照。原始设置尚未覆盖。"
      : "设置异常且没有可用快照。为避免数据丢失，已停止自动恢复。");
  const recoveryStatus = el("small", "atui-recovery-status",
    recoveryState?.reason ? "原因：" + recoveryState.reason : "");
  recoveryBanner.append(recoveryMessage, recoveryStatus);
  if (recoveryState?.available) {
    const recoverButton = el("button", "atui-recovery-button", "恢复上一份有效设置");
    recoverButton.type = "button";
    recoverButton.addEventListener("click", async () => {
      if (typeof onRestoreRecovery !== "function" || !window.confirm("将使用上一份有效设置替换当前异常设置。此操作不会修改酒馆聊天记录。是否继续？")) return;
      recoverButton.disabled = true;
      recoveryStatus.textContent = "正在验证并恢复…";
      try {
        await onRestoreRecovery();
        recoveryBanner.hidden = true;
      } catch (error) {
        recoverButton.disabled = false;
        recoveryStatus.textContent = "恢复失败：" + (error?.message || "未知错误");
      }
    });
    recoveryBanner.append(recoverButton);
  }

  const workspace = el("div", "atui-workspace");
  const sidebar = el("aside", "atui-sidebar");
  const sideTitle = el("div", "atui-section-heading", "角色");
  const search = el("input", "atui-search");
  search.type = "search";
  search.placeholder = "搜索角色…";
  search.setAttribute("aria-label", "搜索角色");
  const characterList = el("div", "atui-character-list");
  const sideFooter = el("div", "atui-sidebar-footer", "角色数据来自当前酒馆");
  sidebar.append(sideTitle, search, characterList, sideFooter);

  const chat = el("main", "atui-chat");
  const chatHeader = el("div", "atui-chat-header");
  const chatIdentity = el("div", "atui-chat-identity");
  const chatAvatar = el("span", "atui-chat-avatar", "✦");
  const titleGroup = el("span", "atui-chat-title-group");
  const chatTitle = el("strong", "", "尚未选择角色");
  const chatSubtitle = el("small", "", "等待酒馆数据");
  const generationStatus = el("span", "atui-generation-status", "就绪");
  titleGroup.append(chatTitle, chatSubtitle, generationStatus);
  chatIdentity.append(chatAvatar, titleGroup);
  const modeToggle = el("button", "atui-chat-mode", "切换视觉小说模式");
  modeToggle.type = "button";
  chatHeader.append(chatIdentity, modeToggle);

  const messages = el("div", "atui-messages");
  const backToLatest = el("button", "atui-back-to-latest", "↓ 最新消息");
  backToLatest.type = "button";
  backToLatest.hidden = true;
  backToLatest.setAttribute("aria-label", "滚动到最新消息");
  backToLatest.addEventListener("click", () => {
    messages.scrollTo({ top: messages.scrollHeight, behavior: "smooth" });
    backToLatest.hidden = true;
  });
  messages.addEventListener("scroll", () => {
    backToLatest.hidden = shouldAutoScrollToLatest(
      messages.scrollTop, messages.clientHeight, messages.scrollHeight,
    );
  }, { passive: true });
  const groupNotice = el("div", "atui-group-notice", "群聊 · 不同角色的消息将分别标记");
  groupNotice.hidden = true;
  const novelStage = el("section", "atui-novel-stage");
  let portraitSettings = settings.ui?.characterPortraits ?? {};
  let positionSettings = settings.ui?.characterPositions ?? {};
  let actionSettings = settings.ui?.characterActions ?? {};
  let sceneBackgrounds = settings.ui?.sceneBackgrounds ?? {};
  let themeOverrides = normalizeThemeOverrides(settings.ui?.themeOverrides);
  const applySceneBackground = (scene) => {
    const source = sceneBackgrounds[scene];
    if (source && (source.startsWith("data:image/") || source.startsWith("blob:"))) novelStage.style.setProperty("--atui-scene-image", 'url("' + source + '")');
    else novelStage.style.removeProperty("--atui-scene-image");
  };
  novelStage.hidden = true;
  let sceneTransitionHandler = null;
  disposal.add(() => {
    if (sceneTransitionHandler) novelStage.removeEventListener("animationend", sceneTransitionHandler);
    sceneTransitionHandler = null;
    novelStage.dataset.sceneTransition = "false";
  });
  const sceneControls = el("div", "atui-novel-scene-controls");
  const sceneLabel = el("label", "atui-novel-scene-select-label", "场景");
  const sceneSelect = el("select", "atui-novel-scene-select");
  sceneSelect.setAttribute("aria-label", "视觉小说场景");
  for (const [value, label] of [["auto", "跟随主题"], ["night", "月夜庭院"], ["forest", "幻想森林"], ["library", "古典书房"], ["sky", "天空城"]]) {
    const option = el("option", "", label);
    option.value = value;
    sceneSelect.append(option);
  }
  sceneSelect.value = ["auto", "night", "forest", "library", "sky"].includes(settings.ui?.scene) ? settings.ui.scene : "auto";
  novelStage.dataset.scene = sceneSelect.value;
  sceneLabel.append(sceneSelect);
  const backgroundInput = el("input", "atui-scene-background-input");
  backgroundInput.type = "file";
  backgroundInput.accept = "image/png,image/jpeg,image/webp";
  backgroundInput.setAttribute("aria-label", "上传当前场景背景");
  const backgroundLabel = el("label", "atui-scene-background-upload", "上传背景");
  backgroundLabel.append(backgroundInput);
  const resetBackground = el("button", "atui-scene-background-reset", "恢复默认");
  resetBackground.type = "button";
  resetBackground.addEventListener("click", async () => {
    const scene = sceneSelect.value;
    const previous = sceneBackgrounds[scene];
    delete sceneBackgrounds[scene];
    applySceneBackground(scene);
    try {
      const saved = await onSceneBackgroundChange?.(sceneBackgrounds);
      if (saved === false) throw new Error("Scene background settings were not saved.");
    } catch (error) {
      if (previous !== undefined) sceneBackgrounds[scene] = previous;
      applySceneBackground(scene);
      console.error("[Anime Tavern UI] could not reset scene background.", error);
    }
  });
  backgroundInput.addEventListener("change", async () => {
    const file = backgroundInput.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      backgroundInput.value = "";
      return;
    }
    try {
    const source = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const scene = sceneSelect.value;
    const previous = sceneBackgrounds[scene];
    sceneBackgrounds[scene] = source;
    try {
      const saved = await onSceneBackgroundChange?.(sceneBackgrounds);
      if (saved === false) throw new Error("Scene background settings were not saved.");
      applySceneBackground(scene);
    } catch (error) {
      if (previous === undefined) delete sceneBackgrounds[scene];
      else sceneBackgrounds[scene] = previous;
      applySceneBackground(scene);
      console.error("[Anime Tavern UI] could not save scene background.", error);
    }
    backgroundInput.value = "";
    } catch (error) {
      console.error("[Anime Tavern UI] could not read scene background.", error);
      backgroundInput.value = "";
    }
  });
  sceneControls.append(sceneLabel, backgroundLabel, resetBackground);
  applySceneBackground(sceneSelect.value);
  novelStage.append(
    el("div", "atui-novel-scene-label", "VISUAL NOVEL MODE"),
    el("div", "atui-novel-cast"),
    el("div", "atui-novel-ensemble"),
    sceneControls,
    el("div", "atui-novel-portrait-tools"),
    el("div", "atui-novel-character", "✦"),
    el("div", "atui-novel-dialogue"),
  );
  const novelTools = novelStage.querySelector(".atui-novel-portrait-tools");
  const novelDialogue = novelStage.lastChild;
  const novelName = el("strong", "atui-novel-name", "等待角色消息");
  const novelText = el("div", "", "切换到视觉小说模式后，显示当前聊天最近一条角色消息。");
  novelDialogue.append(novelName, novelText);

  const composer = el("div", "atui-composer");
  composer.append(el("span", "atui-composer-hint", "通过酒馆原生发送控件提交"));
  const composerInput = el("textarea", "atui-composer-input");
  composerInput.rows = 1;
  composerInput.setAttribute("aria-label", "输入聊天消息");
  composerInput.placeholder = "输入消息…";
  const canUseNativeChat = () => (typeof nativeChatAvailable === "function" ? nativeChatAvailable() : nativeChatAvailable) && typeof onSendMessage === "function";
  composerInput.disabled = !canUseNativeChat();
  const send = el("button", "atui-send-button", "发送");
  send.type = "button";
  send.disabled = composerInput.disabled;
  const stop = el("button", "atui-stop-button", "停止");
  stop.type = "button";
  stop.hidden = true;
  let submitting = false;
  let submitFallbackTimer = null;
  const updateComposerAvailability = () => {
    const available = canUseNativeChat();
    composerInput.disabled = !available;
    send.disabled = !available || submitting || Boolean(snapshot?.isGenerating);
  };
  stop.addEventListener("click", () => {
    if (!snapshot?.isGenerating || stop.disabled) return;
    stop.disabled = true;
    generationStatus.textContent = "正在请求停止…";
    const stopped = onStopGeneration?.();
    if (!stopped) {
      stop.disabled = false;
      generationStatus.textContent = "停止请求不可用";
    }
  });
  composer.append(composerInput, send, stop);
  const submitMessage = () => {
    const message = composerInput.value.trim();
    if (composerInput.disabled || send.disabled || submitting || !message) return;
    submitting = true;
    updateComposerAvailability();
    let sent = false;
    try { sent = onSendMessage?.(message) === true; }
    catch (error) { console.error("[Anime Tavern UI] native send failed.", error); }
    if (!sent) {
      submitting = false;
      updateComposerAvailability();
      generationStatus.textContent = "发送失败，请重试";
      return;
    }
    composerInput.value = "";
    composerInput.style.height = "auto";
    generationStatus.textContent = "已发送，等待酒馆响应…";
    if (submitFallbackTimer) clearTimeout(submitFallbackTimer);
    submitFallbackTimer = disposal.timeout(() => {
      submitFallbackTimer = null;
      if (!snapshot?.isGenerating) {
        submitting = false;
        updateComposerAvailability();
        if (generationStatus.textContent === "已发送，等待酒馆响应…") {
          generationStatus.textContent = "就绪";
        }
      }
    }, 1500);
  };
  send.addEventListener("click", submitMessage);
  composerInput.addEventListener("input", () => {
    composerInput.style.height = "auto";
    composerInput.style.height = `${Math.min(composerInput.scrollHeight, 144)}px`;
    updateComposerAvailability();
  });
  composerInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); submitMessage(); }
  });
  chat.append(chatHeader, groupNotice, messages, novelStage, composer, backToLatest);

  const inspector = el("aside", "atui-inspector");
  const infoTitle = el("div", "atui-section-heading", "角色信息");
  const profileArt = el("div", "atui-profile-art", "✦");
  const profileName = el("h3", "atui-profile-name", "未选择角色");
  const profileSubtitle = el("p", "atui-profile-subtitle", "角色资料会随当前聊天更新");
  const infoDivider = el("div", "atui-info-divider");
  const infoNote = el("div", "atui-info-note", "只在你明确授权后读取对应数据，不修改角色卡或聊天记录。");
  let permissions = { characterData: false, chatContent: false, ...(settings.permissions ?? {}) };
  const accessPanel = el("div", "atui-access-panel");
  const accessHeading = el("div", "atui-section-heading", "数据权限");
  const accessStatus = el("small", "atui-permission-status", "角色资料与聊天正文权限分别控制，默认关闭。");
  const characterAccess = el("input");
  characterAccess.type = "checkbox";
  characterAccess.checked = settings.permissions?.characterData === true;
  const characterAccessLabel = el("label", "atui-permission-row");
  characterAccessLabel.append(characterAccess, el("span", "", "允许读取角色资料"));
  const chatAccess = el("input");
  chatAccess.type = "checkbox";
  chatAccess.checked = settings.permissions?.chatContent === true;
  const chatAccessLabel = el("label", "atui-permission-row");
  chatAccessLabel.append(chatAccess, el("span", "", "允许读取聊天正文"));

  const backupPanel = el("div", "atui-backup-panel");
  const backupHeading = el("div", "atui-section-heading", "配置备份");
  const exportBackup = el("button", "atui-backup-button", "导出配置");
  exportBackup.type = "button";
  const importBackup = el("button", "atui-backup-button", "导入配置");
  importBackup.type = "button";
  const backupInput = el("input", "atui-backup-input");
  backupInput.type = "file";
  backupInput.accept = "application/json,.json";
  backupInput.setAttribute("aria-label", "选择 Anime Tavern UI 配置备份");
  const backupStatus = el("small", "atui-backup-status", "仅备份 Anime Tavern UI 设置与图片，不包含酒馆聊天数据。");
  exportBackup.addEventListener("click", async () => {
    exportBackup.disabled = true;
    backupStatus.textContent = "正在生成备份…";
    try {
      const serialized = await onExportBackup?.();
      if (typeof serialized !== "string") throw new Error("备份导出服务不可用。");
      const blob = new Blob([serialized], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = el("a");
      link.href = url;
      link.download = `anime-tavern-ui-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      disposal.add(() => URL.revokeObjectURL(url));
      disposal.timeout(() => URL.revokeObjectURL(url), 1000);
      backupStatus.textContent = "配置备份已生成。";
    } catch (error) {
      backupStatus.textContent = error?.message || "导出失败，请稍后重试。";
      console.error("[Anime Tavern UI] backup export failed.", error);
    } finally { exportBackup.disabled = false; }
  });
  importBackup.addEventListener("click", () => backupInput.click());
  backupInput.addEventListener("change", async () => {
    const file = backupInput.files?.[0];
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      backupStatus.textContent = "备份文件超过 50 MB 限制。";
      backupInput.value = "";
      return;
    }
    if (!globalThis.confirm?.("导入将替换当前 Anime Tavern UI 配置。建议先导出当前配置，是否继续？")) {
      backupInput.value = "";
      return;
    }
    importBackup.disabled = true;
    backupStatus.textContent = "正在验证并恢复配置…";
    try {
      const serialized = await file.text();
      const restored = await onImportBackup?.(serialized);
      if (!restored || typeof restored !== "object") throw new Error("配置恢复服务不可用。");
      applyImportedSettings(restored);
      backupStatus.textContent = "配置已恢复；角色资料与聊天正文权限保持关闭，需要时请重新授权。";
    } catch (error) {
      backupStatus.textContent = error?.message || "导入失败，原配置未更改。";
      console.error("[Anime Tavern UI] backup import failed.", error);
    } finally {
      importBackup.disabled = false;
      backupInput.value = "";
    }
  });
  backupPanel.append(backupHeading, exportBackup, importBackup, backupInput, backupStatus);
  const diagnosticsPanel = el("section", "atui-diagnostics-panel");
  const diagnosticsHeading = el("div", "atui-section-heading", "运行诊断");
  const diagnosticsSummary = el("p", "atui-diagnostics-summary", "尚未运行诊断。");
  const diagnosticsList = el("ul", "atui-diagnostics-list");
  const runDiagnostics = el("button", "atui-diagnostics-button", "检查运行环境");
  runDiagnostics.type = "button";
  const auditAssetsButton = el("button", "atui-diagnostics-button", "检查本地素材完整性");
  auditAssetsButton.type = "button";
  const assetAuditStatus = el("p", "atui-diagnostics-summary", "素材审计尚未运行；检查过程只读取配置与素材清单，不会删除文件。");
  assetAuditStatus.setAttribute("role", "status");
  const assetAuditList = el("ul", "atui-diagnostics-list");
  const assetHealthButton = el("button", "atui-diagnostics-button", "检查素材库与存储健康");
  assetHealthButton.type = "button";
  const assetHealthStatus = el("p", "atui-diagnostics-summary", "尚未运行素材库健康检查。扫描只读，不会修复、删除或清空回收站。");
  assetHealthStatus.setAttribute("role", "status");
  const assetHealthList = el("ul", "atui-diagnostics-list");
  assetHealthButton.addEventListener("click", async () => {
    if (typeof onInspectAssetLibrary !== "function") {
      assetHealthStatus.textContent = "素材库检查服务不可用；没有执行任何写入。";
      return;
    }
    assetHealthButton.disabled = true;
    assetHealthStatus.textContent = "正在分批检查素材、内容哈希和回收站…";
    assetHealthList.replaceChildren();
    try {
      const report = await onInspectAssetLibrary();
      const formatBytes = (value) => {
        if (!Number.isFinite(value)) return "未知";
        if (value < 1024) return `${value} B`;
        const units = ["KB", "MB", "GB", "TB"];
        let size = value / 1024;
        let unit = 0;
        while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit += 1; }
        return `${size.toFixed(2)} ${units[unit]}`;
      };
      const { summary, quota, duplicates } = report;
      assetHealthStatus.textContent = `检查${report.complete ? "完成" : "发现异常"}：活动素材 ${summary.activeCount} 项（${formatBytes(summary.activeBytes)}），回收站 ${summary.trashCount} 项（${formatBytes(summary.trashBytes)}），可恢复占用 ${formatBytes(summary.recoverableTrashBytes)}，重复内容组 ${summary.duplicateGroups} 组，异常 ${summary.issueCount} 项。${quota ? ` 浏览器存储估算：${formatBytes(quota.usage)} / ${formatBytes(quota.quota)}。` : " 浏览器未提供可靠的总容量信息。"} 本次仅检查，没有执行任何修复或删除。`;
      const addHealthRow = (label, detail, status = "info") => {
        const row = el("li", `atui-diagnostic-item is-${status}`);
        row.append(el("strong", "atui-diagnostic-label", label), el("span", "atui-diagnostic-detail", detail));
        assetHealthList.append(row);
      };
      for (const [type, count] of Object.entries(report.categories.byMimeType)) addHealthRow(`文件类型 · ${type}`, `${count} 项`);
      for (const [usage, count] of Object.entries(report.categories.byReferenceUsage)) addHealthRow(`引用用途 · ${usage}`, `${count} 项`);
      for (const group of duplicates.groups) addHealthRow("SHA-256 内容重复", `${group.type} · ${group.ids.join("、")}`, "warning");
      if (!duplicates.available) addHealthRow("重复检测不可用", "当前环境没有 Web Crypto SHA-256；未根据文件名或大小猜测重复项。", "warning");
      for (const issue of report.issues) addHealthRow(`素材异常 · ${issue.id ?? "未知 ID"}`, issue.message, "warning");
      for (const issue of report.trashIssues) addHealthRow(`回收站异常 · ${issue.id ?? "未知 ID"}`, issue.message, "warning");
      for (const failure of report.hashFailures) addHealthRow(`哈希读取失败 · ${failure.id}`, failure.message, "warning");
      if (report.quotaError) addHealthRow("容量估算不可用", report.quotaError, "warning");
      if (report.integrity.missingReferences.length) addHealthRow("缺失引用", `${report.integrity.missingReferences.length} 项`, "warning");
      if (report.integrity.invalidReferences.length) addHealthRow("无效引用", `${report.integrity.invalidReferences.length} 项`, "warning");
      if (!assetHealthList.childElementCount) addHealthRow("素材库状态", "没有发现结构、元数据或回收站异常。");
    } catch (error) {
      assetHealthStatus.textContent = `健康检查失败：${error?.message || "无法读取完整素材清单"}。本次未执行任何修复、删除或清理。`;
    } finally {
      assetHealthButton.disabled = false;
    }
  });
  const assetSelection = new Map();
  let activeAssetPreview = null;
  const prepareAssetDeletionButton = el("button", "atui-diagnostics-button", "生成删除预览");
  prepareAssetDeletionButton.type = "button";
  prepareAssetDeletionButton.disabled = true;
  const moveAssetsToTrashButton = el("button", "atui-diagnostics-button", "确认移入回收站");
  moveAssetsToTrashButton.type = "button";
  moveAssetsToTrashButton.disabled = true;
  const assetDeletionStatus = el("p", "atui-diagnostics-summary", "请先运行完整性检查，再勾选确认未被引用的素材。");
  assetDeletionStatus.setAttribute("role", "status");
  const assetDeletionPreviewList = el("ul", "atui-diagnostics-list");
  const viewAssetTrashButton = el("button", "atui-diagnostics-button", "查看回收站");
  viewAssetTrashButton.type = "button";
  const assetTrashStatus = el("p", "atui-diagnostics-summary", "回收站尚未读取。");
  assetTrashStatus.setAttribute("role", "status");
  const assetTrashList = el("ul", "atui-diagnostics-list");

  auditAssetsButton.addEventListener("click", async () => {
    if (typeof onAuditAssets !== "function") {
      assetAuditStatus.textContent = "素材审计服务不可用；未执行任何清理。";
      return;
    }
    auditAssetsButton.disabled = true;
    prepareAssetDeletionButton.disabled = true;
    moveAssetsToTrashButton.disabled = true;
    activeAssetPreview = null;
    assetSelection.clear();
    assetDeletionPreviewList.replaceChildren();
    assetAuditStatus.textContent = "正在读取素材引用与本地素材清单…";
    assetAuditList.replaceChildren();
    try {
      const report = await onAuditAssets();
      const { stored, referenced, missing, orphaned, invalidReferences, repeatedReferences } = report.summary;
      assetAuditStatus.textContent = `审计完成：素材库 ${stored} 项，配置引用 ${referenced} 项，缺失引用 ${missing} 项，未引用素材 ${orphaned} 项，异常引用 ${invalidReferences} 项，重复引用组 ${repeatedReferences} 组。本次未删除任何素材。`;
      const appendRows = (items, label, status) => {
        for (const item of items.slice(0, 30)) {
          const row = el("li", `atui-diagnostic-item is-${status}`);
          const title = el("strong", "atui-diagnostic-label", `${label}：${item.id || item.value}`);
          const detail = el("span", "atui-diagnostic-detail", item.paths?.length
            ? item.paths.join("、") : item.path || "素材库中没有配置引用");
          row.append(title, detail);
          assetAuditList.append(row);
        }
        if (items.length > 30) {
          assetAuditList.append(el("li", "atui-diagnostic-detail", `另有 ${items.length - 30} 项未展开。`));
        }
      };
      appendRows(report.missing, "缺失素材", "warning");
      appendRows(report.invalidReferences, "异常引用", "warning");
      if (report.safeToConsiderCleanup) {
        for (const item of report.orphaned.slice(0, 100)) {
          const row = el("li", "atui-diagnostic-item is-ok");
          const checkbox = el("input", "atui-asset-select");
          checkbox.type = "checkbox";
          checkbox.checked = false;
          checkbox.setAttribute("aria-label", `选择未引用素材 ${item.name || item.id}`);
          checkbox.addEventListener("change", () => {
            if (checkbox.checked) assetSelection.set(item.id, true);
            else assetSelection.delete(item.id);
            prepareAssetDeletionButton.disabled = assetSelection.size === 0;
          });
          const title = el("strong", "atui-diagnostic-label", `未引用素材：${item.name || item.id}`);
          const detail = el("span", "atui-diagnostic-detail", `${item.id} · ${item.type || "未知类型"} · ${item.size || 0} bytes`);
          row.append(checkbox, title, detail);
          assetAuditList.append(row);
        }
        if (report.orphaned.length > 100) {
          assetAuditList.append(el("li", "atui-diagnostic-detail", `另有 ${report.orphaned.length - 100} 项未展开；为防止误选，本次不提供这些项目的删除选择。`));
        }
        assetAuditStatus.textContent += " 引用检查完整。未引用素材只是候选项，必须勾选并生成预览后才能移入回收站。";
      } else {
        appendRows(report.orphaned, "未引用素材（暂不可清理）", "warning");
        assetAuditStatus.textContent += " 检测到引用异常，已锁定删除操作。";
      }
      prepareAssetDeletionButton.disabled = assetSelection.size === 0 || !report.safeToConsiderCleanup;
    } catch (error) {
      assetAuditStatus.textContent = `素材审计失败，已禁止清理：${error?.message || "无法读取完整素材清单"}`;
    } finally {
      auditAssetsButton.disabled = false;
    }
  });

  prepareAssetDeletionButton.addEventListener("click", async () => {
    const ids = [...assetSelection.keys()];
    if (!ids.length || typeof onPrepareAssetDeletion !== "function") return;
    prepareAssetDeletionButton.disabled = true;
    moveAssetsToTrashButton.disabled = true;
    assetDeletionStatus.textContent = "正在重新核对所选素材及其全部引用…";
    assetDeletionPreviewList.replaceChildren();
    try {
      activeAssetPreview = await onPrepareAssetDeletion(ids);
      for (const item of activeAssetPreview.items) {
        const row = el("li", "atui-diagnostic-item is-warning");
        row.append(
          el("strong", "atui-diagnostic-label", item.name || item.id),
          el("span", "atui-diagnostic-detail", `${item.id} · ${item.type} · ${item.size} bytes · 创建于 ${item.createdAt ?? "未知"}`),
        );
        assetDeletionPreviewList.append(row);
      }
      assetDeletionStatus.textContent = `删除预览已生成：共 ${activeAssetPreview.items.length} 项。请核对清单；确认按钮只会移入回收站，不会永久删除。`;
      moveAssetsToTrashButton.disabled = false;
    } catch (error) {
      activeAssetPreview = null;
      assetDeletionStatus.textContent = `无法生成安全预览，操作已取消：${error?.message || "素材状态已变化"}`;
    } finally {
      prepareAssetDeletionButton.disabled = assetSelection.size === 0;
    }
  });

  moveAssetsToTrashButton.addEventListener("click", async () => {
    if (!activeAssetPreview || typeof onMoveAssetsToTrash !== "function") return;
    moveAssetsToTrashButton.disabled = true;
    prepareAssetDeletionButton.disabled = true;
    assetDeletionStatus.textContent = "正在再次检查引用并移入回收站…";
    try {
      const result = await onMoveAssetsToTrash(activeAssetPreview);
      activeAssetPreview = null;
      assetSelection.clear();
      assetDeletionPreviewList.replaceChildren();
      assetDeletionStatus.textContent = `已移入回收站：${result.moved.length} 项。素材仍可恢复，未执行永久删除。`;
      auditAssetsButton.click();
      viewAssetTrashButton.click();
    } catch (error) {
      assetDeletionStatus.textContent = `移入回收站失败：${error?.message || "操作已中止"}。请重新运行检查并生成预览。`;
      activeAssetPreview = null;
      moveAssetsToTrashButton.disabled = true;
      prepareAssetDeletionButton.disabled = assetSelection.size === 0;
    }
  });

  viewAssetTrashButton.addEventListener("click", async () => {
    if (typeof onListAssetTrash !== "function") {
      assetTrashStatus.textContent = "回收站服务不可用。";
      return;
    }
    viewAssetTrashButton.disabled = true;
    assetTrashStatus.textContent = "正在读取回收站…";
    assetTrashList.replaceChildren();
    try {
      const items = await onListAssetTrash();
      assetTrashStatus.textContent = `回收站中有 ${items.length} 项素材；可逐项恢复。`;
      for (const item of items) {
        const row = el("li", "atui-diagnostic-item is-warning");
        const title = el("strong", "atui-diagnostic-label", item.name || item.id);
        const detail = el("span", "atui-diagnostic-detail", `${item.id} · ${item.type || "未知类型"} · ${item.size || 0} bytes · 移入时间 ${item.trashedAt ?? "未知"}`);
        const restore = el("button", "atui-diagnostics-button", "恢复");
        restore.type = "button";
        restore.addEventListener("click", async () => {
          restore.disabled = true;
          try {
            const restored = await onRestoreAssetTrash(item.id);
            if (!restored) throw new Error("回收站中已找不到该素材。");
            assetTrashStatus.textContent = `已恢复素材：${item.name || item.id}。如需清理，请重新执行完整性检查。`;
            viewAssetTrashButton.click();
          } catch (error) {
            assetTrashStatus.textContent = `恢复失败：${error?.message || "素材未被覆盖"}`;
            restore.disabled = false;
          }
        });
        const permanent = el("button", "atui-diagnostics-button", "永久删除");
        permanent.type = "button";
        const confirmPermanent = el("button", "atui-diagnostics-button", "确认永久删除");
        confirmPermanent.type = "button";
        confirmPermanent.hidden = true;
        const cancelPermanent = el("button", "atui-diagnostics-button", "取消");
        cancelPermanent.type = "button";
        cancelPermanent.hidden = true;
        permanent.addEventListener("click", () => {
          permanent.hidden = true;
          confirmPermanent.hidden = false;
          cancelPermanent.hidden = false;
          assetTrashStatus.textContent = `请再次确认：永久删除“${item.name || item.id}”后无法恢复。`;
        });
        cancelPermanent.addEventListener("click", () => {
          permanent.hidden = false;
          confirmPermanent.hidden = true;
          cancelPermanent.hidden = true;
          assetTrashStatus.textContent = "已取消永久删除；素材仍保留在回收站。";
        });
        confirmPermanent.addEventListener("click", async () => {
          if (typeof onPurgeAssetTrash !== "function") return;
          confirmPermanent.disabled = true;
          cancelPermanent.disabled = true;
          try {
            await onPurgeAssetTrash(item.id);
            assetTrashStatus.textContent = `已永久删除素材：${item.name || item.id}。`;
            viewAssetTrashButton.click();
          } catch (error) {
            assetTrashStatus.textContent = `永久删除失败：${error?.message || "素材仍保留在回收站"}`;
            confirmPermanent.disabled = false;
            cancelPermanent.disabled = false;
          }
        });
        const actions = el("div", "atui-trash-actions");
        actions.append(restore, permanent, confirmPermanent, cancelPermanent);
        row.append(title, detail, actions);
        assetTrashList.append(row);
      }
    } catch (error) {
      assetTrashStatus.textContent = `读取回收站失败：${error?.message || "存储不可用"}`;
    } finally {
      viewAssetTrashButton.disabled = false;
    }
  });
  const renderDiagnostics = () => {
    const report = createDiagnosticsReport({ host, settings: { ...settings, permissions }, nativeChatAvailable });
    diagnosticsSummary.textContent = `检查完成：${report.summary.passed} 项正常，${report.summary.warnings} 项需要留意，${report.summary.informational} 项为隐私授权状态。`;
    diagnosticsList.replaceChildren();
    for (const item of report.checks) {
      const row = el("li", `atui-diagnostic-item is-${item.status}`);
      const title = el("strong", "atui-diagnostic-label", item.label);
      const detail = el("span", "atui-diagnostic-detail", item.detail);
      const status = el("small", "atui-diagnostic-status",
        item.status === "ok" ? "正常" : item.status === "warning" ? "注意" : "隐私设置");
      row.append(title, detail, status);
      diagnosticsList.append(row);
    }
  };
  runDiagnostics.addEventListener("click", renderDiagnostics);
  diagnosticsPanel.append(diagnosticsHeading, diagnosticsSummary, runDiagnostics, diagnosticsList, assetHealthButton, assetHealthStatus, assetHealthList, auditAssetsButton, assetAuditStatus, assetAuditList, prepareAssetDeletionButton, assetDeletionStatus, assetDeletionPreviewList, moveAssetsToTrashButton, viewAssetTrashButton, assetTrashStatus, assetTrashList);
  renderDiagnostics();

  accessPanel.append(accessHeading, characterAccessLabel, chatAccessLabel, accessStatus, backupPanel, diagnosticsPanel);

  const themeEditor = el("section", "atui-theme-editor");
  themeEditor.append(el("div", "atui-section-heading", "主题外观自定义"));
  const themeColorLabels = {
    background: "背景色", surface: "面板色", surfaceRaised: "浮层色",
    text: "文字色", muted: "辅助文字色", accent: "强调色",
    accentStrong: "高亮色", border: "边框色",
  };
  const themeColorInputs = new Map();
  for (const token of THEME_COLOR_TOKENS) {
    const row = el("label", "atui-theme-color-row");
    row.append(el("span", "", themeColorLabels[token]));
    const input = el("input", "atui-theme-color-input");
    input.type = "color";
    input.value = themeOverrides.colors[token] || getTheme(settings.activeTheme).appearance.colors[token] || "#808080";
    input.setAttribute("aria-label", themeColorLabels[token]);
    input.addEventListener("change", async () => {
      const previous = themeOverrides;
      themeOverrides = normalizeThemeOverrides({
        ...themeOverrides, colors: { ...themeOverrides.colors, [token]: input.value },
      });
      applyTheme(themeSelect.value, root, themeOverrides);
      try {
        const saved = await onThemeCustomizationChange?.(themeOverrides);
        if (saved === false) throw new Error("Theme customization was not saved.");
      } catch (error) {
        themeOverrides = previous;
        input.value = previous.colors[token] || getTheme(themeSelect.value).appearance.colors[token] || "#808080";
        applyTheme(themeSelect.value, root, themeOverrides);
        console.error("[Anime Tavern UI] could not save theme customization.", error);
      }
    });
    row.append(input);
    themeEditor.append(row);
    themeColorInputs.set(token, input);
  }
  const radiusRow = el("label", "atui-theme-radius-row");
  radiusRow.append(el("span", "", "界面圆角"));
  const radiusInput = el("input", "atui-theme-radius-input");
  radiusInput.type = "range";
  radiusInput.min = "0";
  radiusInput.max = "32";
  radiusInput.step = "1";
  radiusInput.value = String(Number.parseInt(themeOverrides.radius.medium || "14", 10));
  const radiusValue = el("output", "atui-theme-radius-value", `${radiusInput.value}px`);
  radiusInput.addEventListener("change", async () => {
    const previous = themeOverrides;
    const amount = Number(radiusInput.value);
    themeOverrides = normalizeThemeOverrides({
      ...themeOverrides,
      radius: { small: Math.max(0, amount - 6), medium: amount, large: Math.min(32, amount + 6) },
    });
    radiusValue.textContent = `${amount}px`;
    applyTheme(themeSelect.value, root, themeOverrides);
    try {
      const saved = await onThemeCustomizationChange?.(themeOverrides);
      if (saved === false) throw new Error("Theme customization was not saved.");
    } catch (error) {
      themeOverrides = previous;
      radiusInput.value = String(Number.parseInt(previous.radius.medium || "14", 10));
      radiusValue.textContent = `${radiusInput.value}px`;
      applyTheme(themeSelect.value, root, themeOverrides);
      console.error("[Anime Tavern UI] could not save theme radius.", error);
    }
  });
  radiusRow.append(radiusInput, radiusValue);
  const resetTheme = el("button", "atui-theme-reset", "恢复主题默认外观");
  resetTheme.type = "button";
  resetTheme.addEventListener("click", async () => {
    const previous = themeOverrides;
    themeOverrides = { colors: {}, radius: {} };
    applyTheme(themeSelect.value, root, themeOverrides);
    updateThemePicker(themeSelect.value);
    try {
      const saved = await onThemeCustomizationChange?.(themeOverrides);
      if (saved === false) throw new Error("Theme defaults were not saved.");
    } catch (error) {
      themeOverrides = previous;
      applyTheme(themeSelect.value, root, themeOverrides);
      updateThemePicker(themeSelect.value);
      console.error("[Anime Tavern UI] could not reset theme customization.", error);
    }
  });
  themeEditor.append(radiusRow, resetTheme);

  const themeProfilePanel = el("div", "atui-theme-profile-panel");
  const themeProfileHeading = el("div", "atui-section-heading", "主题配置分享");
  const exportThemeProfile = el("button", "atui-theme-profile-button", "导出当前主题");
  exportThemeProfile.type = "button";
  const importThemeProfile = el("button", "atui-theme-profile-button", "导入主题配置");
  importThemeProfile.type = "button";
  const themeProfileInput = el("input", "atui-theme-profile-input");
  themeProfileInput.type = "file";
  themeProfileInput.accept = "application/json,.json";
  themeProfileInput.setAttribute("aria-label", "选择 Anime Tavern UI 主题配置文件");
  const themeProfileStatus = el("small", "atui-theme-profile-status", "仅包含当前主题及颜色、圆角自定义，不包含聊天或角色数据。");
  exportThemeProfile.addEventListener("click", () => {
    exportThemeProfile.disabled = true;
    try {
      const serialized = createThemeProfile(themeSelect.value, themeOverrides);
      const blob = new Blob([serialized], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = el("a");
      link.href = url;
      link.download = `anime-tavern-theme-${themeSelect.value}-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      themeProfileStatus.textContent = "主题配置已导出。";
    } catch (error) {
      themeProfileStatus.textContent = error?.message || "主题配置导出失败。";
      console.error("[Anime Tavern UI] theme profile export failed.", error);
    } finally { exportThemeProfile.disabled = false; }
  });
  importThemeProfile.addEventListener("click", () => themeProfileInput.click());
  themeProfileInput.addEventListener("change", async () => {
    const file = themeProfileInput.files?.[0];
    if (!file) return;
    if (file.size > 32 * 1024) {
      themeProfileStatus.textContent = "主题配置文件超过 32 KB 限制。";
      themeProfileInput.value = "";
      return;
    }
    if (!globalThis.confirm?.("导入将替换当前主题和主题外观自定义，其他设置不会改变。是否继续？")) {
      themeProfileInput.value = "";
      return;
    }
    importThemeProfile.disabled = true;
    themeProfileStatus.textContent = "正在验证主题配置…";
    const previousTheme = settings.activeTheme || "black-gold";
    const previousOverrides = themeOverrides;
    try {
      const parsed = parseThemeProfile(await file.text());
      const saved = await onImportThemeProfile?.(parsed);
      if (saved !== true) throw new Error("主题配置未能保存，当前设置保持不变。");
      settings = { ...settings, activeTheme: parsed.themeId, ui: { ...settings.ui, themeOverrides: parsed.overrides } };
      themeOverrides = parsed.overrides;
      applyTheme(parsed.themeId, root, themeOverrides);
      updateThemePicker(parsed.themeId);
      themeProfileStatus.textContent = "主题配置已导入并保存。";
    } catch (error) {
      settings = { ...settings, activeTheme: previousTheme, ui: { ...settings.ui, themeOverrides: previousOverrides } };
      themeOverrides = previousOverrides;
      applyTheme(previousTheme, root, themeOverrides);
      updateThemePicker(previousTheme);
      themeProfileStatus.textContent = error?.message || "导入失败，原主题设置未更改。";
      console.error("[Anime Tavern UI] theme profile import failed.", error);
    } finally {
      importThemeProfile.disabled = false;
      themeProfileInput.value = "";
    }
  });
  themeProfilePanel.append(themeProfileHeading, exportThemeProfile, importThemeProfile, themeProfileInput, themeProfileStatus);
  themeEditor.append(themeProfilePanel);
  inspector.append(
    infoTitle,
    profileArt,
    profileName,
    profileSubtitle,
    infoDivider,
    infoNote,
    accessPanel,
    themeEditor,
  );

  const mobileNav = el("nav", "atui-mobile-nav");
  for (const [id, label, icon] of [
    ["characters", "角色", "♙"], ["chat", "聊天", "✧"], ["details", "详情", "▤"],
  ]) {
    const button = el("button", `atui-mobile-tab${id === "chat" ? " is-active" : ""}`);
    button.type = "button";
    button.dataset.target = id;
    button.append(el("span", "atui-mobile-icon", icon), el("small", "", label));
    mobileNav.append(button);
  }

  workspace.append(sidebar, chat, inspector);
  app.append(topbar, recoveryBanner, workspace, mobileNav);
  root.append(launcher, app, lightbox);
  document.body.append(root);

  let snapshot = initialSnapshot ?? {
    characters: [], messages: [], activeCharacter: null, activeName: "",
    activeDescription: "", userName: "你", isGroup: false, messageCount: 0,
  };
  let chatMode = settings.ui?.chatMode === "novel" ? "novel" : "bubble";
  messages.hidden = chatMode === "novel";
  novelStage.hidden = chatMode !== "novel";
  modeToggle.textContent = chatMode === "novel" ? "切换气泡模式" : "切换视觉小说模式";
  modeToggle.setAttribute("aria-pressed", String(chatMode === "novel"));
  let selectedCharacterId = snapshot.activeCharacterId ?? null;

  function renderCharacters() {
    characterList.replaceChildren();
    const query = search.value.trim().toLocaleLowerCase();
    const visible = (snapshot.characters ?? []).filter((character) =>
      `${character.name} ${character.description}`.toLocaleLowerCase().includes(query));
    if (!visible.length) {
      const message = !permissions.characterData
        ? "尚未授权读取角色资料。可在右侧「数据权限」中开启。"
        : (snapshot.characters?.length ? "没有匹配的角色" : "当前酒馆没有可显示的角色");
      characterList.append(el("p", "atui-empty-state", message));
    }
    for (const character of visible) {
      const active = character.id === selectedCharacterId;
      const item = el("button", `atui-character${active ? " is-active" : ""}`);
      item.type = "button";
      item.dataset.characterId = String(character.id);
      const initials = [...character.name].slice(0, 1).join("") || "✦";
      const avatar = el("span", "atui-avatar", initials);
      if (character.avatar && (character.avatar.startsWith("/") || character.avatar.startsWith("http://") || character.avatar.startsWith("https://"))) {
        const image = el("img", "atui-avatar-image");
        image.src = character.avatar;
        image.alt = "";
        image.loading = "lazy";
        image.addEventListener("error", () => image.remove(), { once: true });
        avatar.replaceChildren(image);
      }
      const meta = el("span", "atui-character-meta");
      meta.append(el("strong", "", character.name), el("small", "", character.description || "角色卡"));
      item.append(avatar, meta);
      item.addEventListener("click", () => {
        selectedCharacterId = character.id;
        renderCharacters();
        onSelectCharacter?.(character.id);
      });
      characterList.append(item);
    }
    sideFooter.textContent = `酒馆角色：${snapshot.characters?.length ?? 0} 位`;
  }

  function renderMessages() {
    const wasAtLatest = !messages.dataset.hasRendered || shouldAutoScrollToLatest(messages.scrollTop, messages.clientHeight, messages.scrollHeight);
    messages.replaceChildren();
    messages.append(el("div", "atui-date-divider",
      `当前聊天 · ${snapshot.messageCount ?? snapshot.messages?.length ?? 0} 条消息`));
    const list = snapshot.messages ?? [];
    if (!permissions.chatContent) {
      messages.append(el("p", "atui-empty-state", "尚未授权读取聊天正文。可在右侧「数据权限」中单独开启。"));
    } else if (!list.length) {
      messages.append(el("p", "atui-empty-state", "当前聊天还没有消息"));
    }
    for (const message of list) {
      if (message.isSystem) continue;
      const isUser = message.isUser;
      const article = el("article", `atui-message ${isUser ? "user" : "assistant"}`);
      if (snapshot.isGroup && !isUser) {
        article.classList.add("is-group-speaker");
        article.style.setProperty(
          "--atui-speaker-hue",
          String(getGroupSpeakerHue(message.name || snapshot.activeName || "角色")),
        );
      }
      if (!isUser) {
        const avatar = el("span", "atui-message-avatar",
          [...(message.name || snapshot.activeName || "✦")].slice(0, 1).join(""));
        if (message.avatar && (message.avatar.startsWith("/") || message.avatar.startsWith("http://") || message.avatar.startsWith("https://"))) {
          const image = el("img", "atui-avatar-image");
          image.src = message.avatar;
          image.alt = "";
          image.loading = "lazy";
          image.addEventListener("error", () => image.remove(), { once: true });
          avatar.replaceChildren(image);
        }
        article.append(avatar);
      }
      const body = el("div", "atui-message-body");
      body.append(
        el("strong", "atui-message-name", isUser ? (snapshot.userName || "你") : (message.name || snapshot.activeName || "角色")),
        el("div", "atui-message-text"),
      );
      body.lastChild.append(renderMarkdown(message.text));
      for (const imageUrl of message.images ?? []) {
        const image = el("img", "atui-message-image");
        image.loading = "lazy";
        image.alt = "聊天图片";
        image.src = imageUrl;
        image.addEventListener("error", () => image.remove(), { once: true });
        image.addEventListener("click", () => openLightbox(image.src));
        body.append(image);
      }
      const messageMeta = el("div", "atui-message-meta");
      if (message.sendDate) messageMeta.append(el("time", "atui-message-time", message.sendDate));
      if (message.isEdited) messageMeta.append(el("small", "atui-message-edited", "已编辑"));
      if (message.swipeCount > 1 && message.swipeIndex !== null) messageMeta.append(el("small", "atui-message-swipe", `${message.swipeIndex + 1} / ${message.swipeCount}`));
      if (messageMeta.childNodes.length) body.append(messageMeta);
      if (message.id !== undefined && typeof onMessageAction === "function") {
        const actionBar = el("div", "atui-message-actions");
        const actions = isUser
          ? [["edit", "编辑"], ["delete", "删除"]]
          : [["edit", "编辑"], ["delete", "删除"], ["regenerate", "重新生成"], ["previous", "上一条"], ["next", "下一条"]];
        const availability = typeof onMessageActionAvailability === "function"
          ? onMessageActionAvailability(message.id)
          : Object.fromEntries(actions.map(([action]) => [action, true]));
        for (const [action, label] of actions) {
          if (!availability[action]) continue;
          const actionButton = el("button", "atui-message-action", label);
          actionButton.type = "button";
          actionButton.addEventListener("click", () => {
            actionButton.disabled = true;
            const succeeded = onMessageAction(message.id, action);
            if (!succeeded) {
              actionButton.disabled = false;
              actionButton.title = "操作入口已不可用，请等待消息列表刷新。";
            }
          });
          actionBar.append(actionButton);
        }
        if (actionBar.childNodes.length) body.append(actionBar);
      }
      article.append(body);
      messages.append(article);
    }
    messages.dataset.hasRendered = "true";
    if (wasAtLatest) {
      messages.scrollTop = messages.scrollHeight;
      backToLatest.hidden = true;
    } else {
      backToLatest.hidden = false;
    }
    const latestCharacterMessage = [...list].reverse().find((message) =>
      message.isAssistant && typeof message.text === "string" && message.text.trim()
    );
    const lastSpeaker = {
      name: latestCharacterMessage?.name || snapshot.activeName || "角色",
      avatar: latestCharacterMessage?.avatar || snapshot.activeCharacter?.avatar || "",
    };
    const latestMessageKey = latestCharacterMessage
      ? String(latestCharacterMessage.id ?? latestCharacterMessage.messageId ?? (latestCharacterMessage.name + ":" + latestCharacterMessage.text))
      : "";
    const previousMessageKey = novelStage.dataset.lastCharacterMessageKey || "";
    if (previousMessageKey && latestMessageKey && previousMessageKey !== latestMessageKey) {
      novelStage.dataset.focusedSpeaker = lastSpeaker.name;
      novelStage.dataset.autoSpeakingKey = latestMessageKey;
    }
    if (latestMessageKey) novelStage.dataset.lastCharacterMessageKey = latestMessageKey;
    const focusedSpeakerName = novelStage.dataset.focusedSpeaker || lastSpeaker.name;
    const cast = selectNovelCast(list, snapshot.activeCharacter, 3, focusedSpeakerName);
    const focusedSpeakerKey = focusedSpeakerName.trim().toLocaleLowerCase();
    const currentSpeaker = cast.find((member) =>
      member.name.trim().toLocaleLowerCase() === focusedSpeakerKey
    ) || lastSpeaker;
    novelStage.dataset.focusedSpeaker = currentSpeaker.name;
    novelName.textContent = currentSpeaker.name;
    const focusedSpeakerMessage = findLatestSpeakerMessage(list, currentSpeaker.name);
    novelText.replaceChildren(renderMarkdown(
      focusedSpeakerMessage?.text || "这名角色暂时没有可展示的消息。",
    ));
    const novelCharacter = novelStage.querySelector(".atui-novel-character");
    const portraitProfile = portraitSettings[currentSpeaker.name] || {};
    const activeExpression = portraitProfile.activeExpression || "normal";
    const isLatestSpeaker = currentSpeaker.name.trim().toLocaleLowerCase() === lastSpeaker.name.trim().toLocaleLowerCase();
    const displayExpression = resolveNovelExpression(portraitProfile, isLatestSpeaker);
    const portraitUrl = portraitProfile.expressions?.[displayExpression] || portraitProfile.src || currentSpeaker.avatar;
    const currentPosition = positionSettings[currentSpeaker.name] || "center";
    const savedAction = actionSettings[currentSpeaker.name];
    const autoSpeaking = savedAction === undefined && novelStage.dataset.autoSpeakingKey === latestMessageKey && lastSpeaker.name === currentSpeaker.name;
    const currentAction = autoSpeaking ? "speaking" : normalizeNovelAction(savedAction);
    novelCharacter.hidden = false;
    novelCharacter.dataset.characterName = currentSpeaker.name;
    novelCharacter.dataset.position = currentPosition;
    novelCharacter.dataset.action = currentAction;
    novelCharacter.dataset.speaking = String(lastSpeaker.name.trim().toLocaleLowerCase() === currentSpeaker.name.trim().toLocaleLowerCase());
    const ensemble = novelStage.querySelector(".atui-novel-ensemble");
    ensemble.replaceChildren();
    const supportingMembers = cast.filter((member) => member.name !== currentSpeaker.name).slice(0, 2);
    const supportingPositions = assignNovelPositions(supportingMembers, currentPosition, positionSettings);
    supportingMembers.forEach((member, index) => {
      const support = el("div", "atui-novel-supporting-character");
      support.dataset.position = supportingPositions[index];
      support.dataset.speaking = String(member.name === lastSpeaker.name);
      support.setAttribute("aria-label", member.name);
      const profile = portraitSettings[member.name] || {};
      const isSpeaking = member.name.trim().toLocaleLowerCase() === lastSpeaker.name.trim().toLocaleLowerCase();
      const expression = resolveNovelExpression(profile, isSpeaking);
      const source = profile.expressions?.[expression] || profile.src || member.avatar || "";
      if (source && (source.startsWith("data:image/") || source.startsWith("blob:") || source.startsWith("/") || source.startsWith("http://") || source.startsWith("https://"))) {
        const portrait = el("img", "atui-novel-supporting-image");
        portrait.src = source;
        portrait.alt = member.name;
        portrait.loading = "lazy";
        portrait.addEventListener("error", () => {
          portrait.remove();
          support.textContent = [...member.name].slice(0, 1).join("");
        }, { once: true });
        support.append(portrait);
      } else {
        support.textContent = [...member.name].slice(0, 1).join("");
      }
      ensemble.append(support);
    });
    novelCharacter.replaceChildren();
    if (portraitUrl && (portraitUrl.startsWith("data:image/") || portraitUrl.startsWith("blob:") || portraitUrl.startsWith("/") || portraitUrl.startsWith("http://") || portraitUrl.startsWith("https://"))) {
      const image = el("img", "atui-novel-character-image");
      image.src = portraitUrl;
      image.alt = currentSpeaker.name;
      image.loading = "lazy";
      image.addEventListener("error", () => {
        image.remove();
        novelCharacter.textContent = [...currentSpeaker.name].slice(0, 1).join("");
      }, { once: true });
      novelCharacter.append(image);
    } else {
      novelCharacter.textContent = [...currentSpeaker.name].slice(0, 1).join("");
    }
    novelTools.replaceChildren();
    const portraitInput = el("input", "atui-novel-portrait-input");
    portraitInput.type = "file";
    portraitInput.accept = "image/png,image/jpeg,image/webp,image/gif";
    portraitInput.setAttribute("aria-label", "上传角色独立立绘");
    const portraitLabel = el("label", "atui-novel-portrait-upload", "上传独立立绘");
    portraitLabel.append(portraitInput);
    const expressionSelect = el("select", "atui-novel-expression-select");
    expressionSelect.setAttribute("aria-label", "角色表情");
    const expressionOptions = [["normal", "普通"], ["happy", "开心"], ["sad", "悲伤"], ["angry", "愤怒"], ["shy", "害羞"], ["surprised", "惊讶"], ["speaking", "说话专用"]];
    for (const [value, label] of expressionOptions) {
      const option = el("option", "", label);
      option.value = value;
      expressionSelect.append(option);
    }
    expressionSelect.value = expressionOptions.some(([value]) => value === activeExpression) ? activeExpression : "normal";
    expressionSelect.addEventListener("change", async () => {
      const previousProfile = portraitSettings[currentSpeaker.name];
      const profile = { ...(previousProfile || {}), activeExpression: expressionSelect.value };
      portraitSettings = { ...portraitSettings, [currentSpeaker.name]: profile };
      const selectedImage = profile.expressions?.[resolveNovelExpression(profile, isLatestSpeaker)] || profile.src || currentSpeaker.avatar || "";
      const renderSelectedPortrait = (source) => {
        novelCharacter.replaceChildren();
        if (source && (source.startsWith("data:image/") || source.startsWith("blob:") || source.startsWith("/") || source.startsWith("http://") || source.startsWith("https://"))) {
          const expressionImage = el("img", "atui-novel-character-image");
          expressionImage.src = source;
          expressionImage.alt = currentSpeaker.name;
          expressionImage.loading = "lazy";
          expressionImage.addEventListener("error", () => {
            expressionImage.remove();
            novelCharacter.textContent = [...currentSpeaker.name].slice(0, 1).join("");
          }, { once: true });
          novelCharacter.append(expressionImage);
        } else {
          novelCharacter.textContent = [...currentSpeaker.name].slice(0, 1).join("");
        }
      };
      renderSelectedPortrait(selectedImage);
      try {
        const saved = await onPortraitSettingsChange?.({
          characterPortraits: portraitSettings,
          characterPositions: positionSettings,
          characterActions: actionSettings,
        });
        if (saved === false) throw new Error("Character expression settings were not saved.");
      } catch (error) {
        if (previousProfile === undefined) {
          const restored = { ...portraitSettings };
          delete restored[currentSpeaker.name];
          portraitSettings = restored;
        } else {
          portraitSettings = { ...portraitSettings, [currentSpeaker.name]: previousProfile };
        }
        expressionSelect.value = previousProfile?.activeExpression || "normal";
        const previousExpression = resolveNovelExpression(previousProfile || {}, isLatestSpeaker);
        renderSelectedPortrait(previousProfile?.expressions?.[previousExpression] || previousProfile?.src || currentSpeaker.avatar || "");
        console.error("[Anime Tavern UI] could not save character expression.", error);
      }
    });
    const actionSelect = el("select", "atui-novel-action-select");
    actionSelect.setAttribute("aria-label", "角色动作状态");
    const actionOptions = [["idle", "待机"], ["speaking", "说话"], ["enter", "登场"], ["exit", "退场"]];
    for (const [value, label] of actionOptions) {
      const option = el("option", "", label);
      option.value = value;
      actionSelect.append(option);
    }
    actionSelect.value = currentAction;
    actionSelect.addEventListener("change", () => {
      const requestedAction = actionSelect.value;
      const isTransition = requestedAction === "enter" || requestedAction === "exit";
      actionSettings[currentSpeaker.name] = normalizeNovelAction(requestedAction);
      novelCharacter.hidden = false;
      novelCharacter.dataset.characterName = currentSpeaker.name;
      novelCharacter.dataset.actionRun = String(Number(novelCharacter.dataset.actionRun || 0) + 1);
      const actionRun = novelCharacter.dataset.actionRun;
      novelCharacter.dataset.action = requestedAction;
      if (requestedAction === "exit") {
        const finishExit = (event) => {
          if (event.target !== novelCharacter || event.animationName !== "atui-character-exit") return;
          novelCharacter.removeEventListener("animationend", finishExit);
          if (novelCharacter.dataset.actionRun === actionRun && novelCharacter.dataset.action === "exit") {
            novelCharacter.hidden = true;
            actionSelect.value = "idle";
          }
        };
        novelCharacter.addEventListener("animationend", finishExit);
        if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
          novelCharacter.hidden = true;
          actionSelect.value = "idle";
        }
      }
      if (requestedAction === "enter" && globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
        novelCharacter.dataset.action = "idle";
        actionSelect.value = "idle";
      }
      if (isTransition) actionSelect.value = "idle";
      onPortraitSettingsChange?.({ characterPortraits: portraitSettings, characterPositions: positionSettings, characterActions: actionSettings });
    });
    const positionSelect = el("select", "atui-novel-position-select");
    positionSelect.setAttribute("aria-label", "角色站位");
    for (const [value, label] of [["left", "左侧站位"], ["center", "中央站位"], ["right", "右侧站位"]]) {
      const option = el("option", "", label);
      option.value = value;
      positionSelect.append(option);
    }
    positionSelect.value = currentPosition;
    positionSelect.addEventListener("change", () => {
      positionSettings[currentSpeaker.name] = positionSelect.value;
      novelCharacter.dataset.position = positionSelect.value;
      onPortraitSettingsChange?.({ characterPortraits: portraitSettings, characterPositions: positionSettings, characterActions: actionSettings });
    });
    portraitInput.addEventListener("change", async () => {
      const file = portraitInput.files?.[0];
      if (!file) return;
      const allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
      if (!allowed.includes(file.type) || file.size > 5 * 1024 * 1024) {
        portraitInput.value = "";
        return;
      }
      const previousProfile = portraitSettings[currentSpeaker.name];
      try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const profile = { ...(previousProfile || {}) };
      profile.expressions = { ...(profile.expressions || {}), [expressionSelect.value]: dataUrl };
      profile.activeExpression = expressionSelect.value;
      if (expressionSelect.value === "normal" || !profile.src) profile.src = dataUrl;
      profile.updatedAt = Date.now();
      portraitSettings[currentSpeaker.name] = profile;
      const saved = await onPortraitSettingsChange?.({ characterPortraits: portraitSettings, characterPositions: positionSettings, characterActions: actionSettings });
      if (saved === false) throw new Error("Character portrait settings were not saved.");
      const image = el("img", "atui-novel-character-image");
      image.src = dataUrl;
      image.alt = currentSpeaker.name;
      novelCharacter.replaceChildren(image);
      portraitInput.value = "";
      } catch (error) {
        if (previousProfile === undefined) delete portraitSettings[currentSpeaker.name];
        else portraitSettings[currentSpeaker.name] = previousProfile;
        console.error("[Anime Tavern UI] could not save character portrait.", error);
        portraitInput.value = "";
      }
    });
    const resetPortrait = el("button", "atui-novel-portrait-reset", "恢复默认立绘");
    resetPortrait.type = "button";
    resetPortrait.addEventListener("click", async () => {
      if (resetPortrait.disabled) return;
      const previousSettings = portraitSettings;
      const nextSettings = removeCharacterPortraitOverride(portraitSettings, currentSpeaker.name);
      resetPortrait.disabled = true;
      try {
        const saved = await onPortraitSettingsChange?.({
          characterPortraits: nextSettings,
          characterPositions: positionSettings,
          characterActions: actionSettings,
        });
        if (saved === false) throw new Error("Character portrait settings were not saved.");
        portraitSettings = nextSettings;
        expressionSelect.value = "normal";
        const fallback = currentSpeaker.avatar || "";
        novelCharacter.replaceChildren();
        if (fallback && (fallback.startsWith("data:image/") || fallback.startsWith("blob:") || fallback.startsWith("/") || fallback.startsWith("http://") || fallback.startsWith("https://"))) {
          const fallbackImage = el("img", "atui-novel-character-image");
          fallbackImage.src = fallback;
          fallbackImage.alt = currentSpeaker.name;
          fallbackImage.loading = "lazy";
          fallbackImage.addEventListener("error", () => {
            fallbackImage.remove();
            novelCharacter.textContent = [...currentSpeaker.name].slice(0, 1).join("");
          }, { once: true });
          novelCharacter.append(fallbackImage);
        } else {
          novelCharacter.textContent = [...currentSpeaker.name].slice(0, 1).join("");
        }
      } catch (error) {
        portraitSettings = previousSettings;
        console.error("[Anime Tavern UI] could not reset character portrait.", error);
      } finally {
        resetPortrait.disabled = false;
      }
    });
    novelTools.append(portraitLabel, expressionSelect, actionSelect, positionSelect, resetPortrait);
    const castBar = novelStage.querySelector(".atui-novel-cast");
    castBar.replaceChildren();
    for (const member of cast) {
      const castButton = el("button", "atui-novel-cast-member");
      castButton.type = "button";
      castButton.setAttribute("aria-label", member.name);
      castButton.title = member.name;
      if (member.avatar && (member.avatar.startsWith("/") || member.avatar.startsWith("http://") || member.avatar.startsWith("https://"))) {
        const avatar = el("img", "atui-novel-cast-avatar");
        avatar.src = member.avatar;
        avatar.alt = "";
        avatar.loading = "lazy";
        castButton.append(avatar);
      } else {
        castButton.textContent = [...member.name].slice(0, 1).join("");
      }
      if (member.name === lastSpeaker.name) castButton.classList.add("is-speaking");
      if (member.name === currentSpeaker.name) {
        castButton.classList.add("is-active");
        castButton.setAttribute("aria-pressed", "true");
      } else {
        castButton.setAttribute("aria-pressed", "false");
      }
      castButton.addEventListener("click", () => {
        for (const sibling of castBar.querySelectorAll(".atui-novel-cast-member")) {
          sibling.classList.remove("is-active");
          sibling.setAttribute("aria-pressed", "false");
        }
        castButton.classList.add("is-active");
        castButton.setAttribute("aria-pressed", "true");
        novelStage.dataset.focusedSpeaker = member.name;
        novelName.textContent = member.name;
        const ensemble = novelStage.querySelector(".atui-novel-ensemble");
        const previousPortrait = novelCharacter.querySelector(".atui-novel-character-image");
        const previousPosition = novelCharacter.dataset.position || "center";
        const previousName = novelCharacter.dataset.characterName || "";
        const shouldAnimateDeparture = !novelCharacter.hidden && previousName && previousName !== member.name;
        ensemble.replaceChildren();
        if (shouldAnimateDeparture) {
          const departing = el("div", "atui-novel-departing-character");
          departing.dataset.position = previousPosition;
          departing.setAttribute("aria-hidden", "true");
          if (previousPortrait?.src) {
            const departingImage = el("img", "atui-novel-departing-image");
            departingImage.src = previousPortrait.src;
            departingImage.alt = "";
            departing.append(departingImage);
          } else {
            departing.textContent = [...previousName].slice(0, 1).join("");
          }
          departing.addEventListener("animationend", (event) => {
            if (event.target === departing) departing.remove();
          }, { once: true });
          ensemble.append(departing);
        }
        const supportingMembers = cast.filter((other) => other.name !== member.name).slice(0, 2);
        const supportingPositions = assignNovelPositions(
          supportingMembers,
          positionSettings[member.name] || "center",
          positionSettings,
        );
        supportingMembers.forEach((other, index) => {
          const support = el("div", "atui-novel-supporting-character");
          support.dataset.position = supportingPositions[index];
          support.dataset.speaking = String(other.name === lastSpeaker.name);
          support.setAttribute("aria-label", other.name);
          const profile = portraitSettings[other.name] || {};
          const expression = profile.activeExpression || "normal";
          const source = profile.expressions?.[expression] || profile.src || other.avatar || "";
          if (source && (source.startsWith("data:image/") || source.startsWith("blob:") || source.startsWith("/") || source.startsWith("http://") || source.startsWith("https://"))) {
            const image = el("img", "atui-novel-supporting-image");
            image.src = source;
            image.alt = other.name;
            image.loading = "lazy";
            support.append(image);
          } else {
            support.textContent = [...other.name].slice(0, 1).join("");
          }
          ensemble.append(support);
        });
        const selectedProfile = portraitSettings[member.name] || {};
        const selectedExpression = selectedProfile.activeExpression || "normal";
        const selectedPortrait = selectedProfile.expressions?.[selectedExpression] || selectedProfile.src || member.avatar || "";
        const selectedPosition = positionSettings[member.name] || "center";
        const selectedAction = normalizeNovelAction(actionSettings[member.name]);
        novelCharacter.hidden = false;
        novelCharacter.dataset.characterName = member.name;
        novelCharacter.dataset.actionRun = String(Number(novelCharacter.dataset.actionRun || 0) + 1);
        novelCharacter.dataset.position = selectedPosition;
        novelCharacter.dataset.action = selectedAction;
        novelCharacter.classList.remove("is-switching");
        if (shouldAnimateDeparture && !globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
          // Restart the incoming portrait transition for each explicit cast switch.
          void novelCharacter.offsetWidth;
          novelCharacter.classList.add("is-switching");
          novelCharacter.addEventListener("animationend", (event) => {
            if (event.target === novelCharacter && event.animationName === "atui-character-switch-in") {
              novelCharacter.classList.remove("is-switching");
            }
          }, { once: true });
        }
        novelCharacter.replaceChildren();
        if (selectedPortrait && (selectedPortrait.startsWith("data:image/") || selectedPortrait.startsWith("blob:") || selectedPortrait.startsWith("/") || selectedPortrait.startsWith("http://") || selectedPortrait.startsWith("https://"))) {
          const portrait = el("img", "atui-novel-character-image");
          portrait.src = selectedPortrait;
          portrait.alt = member.name;
          portrait.loading = "lazy";
          portrait.addEventListener("error", () => {
            portrait.remove();
            novelCharacter.textContent = [...member.name].slice(0, 1).join("");
          }, { once: true });
          novelCharacter.append(portrait);
        } else {
          novelCharacter.textContent = [...member.name].slice(0, 1).join("");
        }
        positionSelect.value = selectedPosition;
        actionSelect.value = selectedAction;
        expressionSelect.value = selectedExpression;
        const speakerMessage = [...list].reverse().find((message) => message.isAssistant && message.name?.trim().toLocaleLowerCase() === member.name.trim().toLocaleLowerCase() && message.text);
        novelText.replaceChildren(renderMarkdown(speakerMessage?.text || "这名角色暂时没有可展示的消息。"));
      });
      castBar.append(castButton);
    }
  }

  function renderSnapshot(nextSnapshot) {
    snapshot = nextSnapshot ?? snapshot;
    permissions = { ...permissions, ...(snapshot.permissions ?? {}) };
    characterAccess.checked = permissions.characterData;
    chatAccess.checked = permissions.chatContent;
    if (snapshot.activeCharacterId !== undefined && snapshot.activeCharacterId !== null) {
      selectedCharacterId = snapshot.activeCharacterId;
    }
    chatTitle.textContent = snapshot.activeName || "尚未选择角色";
    groupNotice.hidden = !snapshot.isGroup;
    chat.classList.toggle("is-group-chat", Boolean(snapshot.isGroup));
    chatSubtitle.textContent = snapshot.isGroup ? "群组聊天" : (snapshot.activeDescription || "当前角色");
    generationStatus.textContent = snapshot.isGenerating ? "正在生成…" : "就绪";
    generationStatus.classList.toggle("is-generating", Boolean(snapshot.isGenerating));
    stop.hidden = !snapshot.isGenerating;
    stop.disabled = !snapshot.isGenerating;
    if (snapshot.isGenerating) {
      submitting = true;
      if (submitFallbackTimer) { clearTimeout(submitFallbackTimer); submitFallbackTimer = null; }
    } else if (submitting && !submitFallbackTimer) {
      submitting = false;
    }
    updateComposerAvailability();
    chatAvatar.textContent = [...(snapshot.activeName || "✦")].slice(0, 1).join("");
    const activeAvatar = snapshot.activeCharacter?.avatar;
    if (activeAvatar && (activeAvatar.startsWith("/") || activeAvatar.startsWith("http://") || activeAvatar.startsWith("https://"))) {
      const avatarImage = el("img", "atui-avatar-image");
      avatarImage.src = activeAvatar;
      avatarImage.alt = "";
      avatarImage.addEventListener("error", () => avatarImage.remove(), { once: true });
      chatAvatar.replaceChildren(avatarImage);
      profileArt.replaceChildren(avatarImage.cloneNode());
    } else {
      profileArt.textContent = chatAvatar.textContent;
    }
    profileName.textContent = snapshot.activeName || "未选择角色";
    profileSubtitle.textContent = snapshot.activeDescription || (snapshot.isGroup ? "群组聊天" : "当前角色");
    infoNote.textContent = snapshot.isGroup
      ? "当前为群组聊天。消息由酒馆原生群聊系统管理。"
      : "资料来自酒馆当前角色上下文；本界面不会修改角色卡数据。";
    renderCharacters();
    renderMessages();
  }

  const activeTheme = getTheme(settings.activeTheme);
  function syncThemeEditor(themeId) {
    const theme = getTheme(themeId);
    for (const token of THEME_COLOR_TOKENS) {
      const value = themeOverrides.colors[token] || theme.appearance.colors[token];
      themeColorInputs.get(token).value = typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#808080";
    }
    const radius = themeOverrides.radius.medium || theme.appearance.radius?.medium || "14px";
    radiusInput.value = String(Math.max(0, Math.min(32, Number.parseInt(radius, 10) || 0)));
    radiusValue.textContent = `${radiusInput.value}px`;
  }

  function updateThemePicker(themeId) {
    const theme = getTheme(themeId);
    themeSelect.value = theme.id;
    themePreview.replaceChildren();
    for (const token of ["background", "surface", "accent", "accentStrong"]) {
      const swatch = el("span", "atui-theme-swatch");
      swatch.title = token;
      swatch.style.backgroundColor = themeOverrides.colors[token] || theme.appearance.colors[token];
      themePreview.append(swatch);
    }
    themeDescription.textContent = theme.description;
    syncThemeEditor(theme.id);
  }
  updateThemePicker(activeTheme.id);
  applyTheme(activeTheme.id, root, themeOverrides);
  renderSnapshot(snapshot);

  const setOpen = (open) => {
    app.hidden = !open;
    launcher.hidden = open;
    launcher.setAttribute("aria-expanded", String(open));
    if (open) root.dataset.mobileView = "chat";
  };
  launcher.addEventListener("click", () => setOpen(true));
  close.addEventListener("click", () => setOpen(false));
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !lightbox.hidden) closeLightbox();
  });
  themeSelect.addEventListener("change", async () => {
    const previousTheme = settings.activeTheme || "black-gold";
    const theme = applyTheme(themeSelect.value, root, themeOverrides);
    updateThemePicker(theme.id);
    const saved = await onThemeChange?.(theme.id);
    if (saved === false) {
      applyTheme(previousTheme, root, themeOverrides);
      updateThemePicker(previousTheme);
    }
  });
  sceneSelect.addEventListener("change", async () => {
    const previousScene = settings.ui?.scene || "auto";
    novelStage.dataset.scene = sceneSelect.value;
    if (sceneTransitionHandler) {
      novelStage.removeEventListener("animationend", sceneTransitionHandler);
      sceneTransitionHandler = null;
    }
    novelStage.dataset.sceneTransition = "false";
    const reduceMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (!reduceMotion) {
      void novelStage.offsetWidth;
      novelStage.dataset.sceneTransition = "true";
      sceneTransitionHandler = (event) => {
        if (!isSceneTransitionEnd(event.target, novelStage, event.animationName)) return;
        novelStage.removeEventListener("animationend", sceneTransitionHandler);
        sceneTransitionHandler = null;
        novelStage.dataset.sceneTransition = "false";
      };
      novelStage.addEventListener("animationend", sceneTransitionHandler);
    }
    applySceneBackground(sceneSelect.value);
    const saved = await onSceneChange?.(sceneSelect.value);
    if (saved === false) {
      if (sceneTransitionHandler) {
        novelStage.removeEventListener("animationend", sceneTransitionHandler);
        sceneTransitionHandler = null;
      }
      novelStage.dataset.sceneTransition = "false";
      sceneSelect.value = previousScene;
      novelStage.dataset.scene = previousScene;
      applySceneBackground(previousScene);
    }
  });
  modeToggle.addEventListener("click", async () => {
    const previousMode = chatMode;
    chatMode = chatMode === "bubble" ? "novel" : "bubble";
    const isNovel = chatMode === "novel";
    messages.hidden = isNovel;
    novelStage.hidden = !isNovel;
    modeToggle.textContent = isNovel ? "切换气泡模式" : "切换视觉小说模式";
    modeToggle.setAttribute("aria-pressed", String(isNovel));
    const saved = await onChatModeChange?.(chatMode);
    if (saved === false) {
      chatMode = previousMode;
      messages.hidden = chatMode === "novel";
      novelStage.hidden = chatMode !== "novel";
      modeToggle.textContent = chatMode === "novel" ? "切换气泡模式" : "切换视觉小说模式";
      modeToggle.setAttribute("aria-pressed", String(chatMode === "novel"));
    }
  });
  search.addEventListener("input", renderCharacters);
  const updatePermission = async (key, checkbox) => {
    const previous = permissions;
    const next = { ...previous, [key]: checkbox.checked };
    permissions = next;
    characterAccess.disabled = true;
    chatAccess.disabled = true;
    accessStatus.textContent = "正在保存权限设置…";
    accessStatus.dataset.state = "saving";
    renderDiagnostics();
    try {
      const saved = await onPermissionsChange?.(next);
      if (saved === false) throw new Error("权限设置未能保存。");
      accessStatus.textContent = "权限设置已保存。";
      accessStatus.dataset.state = "saved";
    } catch (error) {
      permissions = previous;
      characterAccess.checked = previous.characterData === true;
      chatAccess.checked = previous.chatContent === true;
      accessStatus.textContent = error?.message || "保存失败，已恢复原权限设置。";
      accessStatus.dataset.state = "error";
      renderDiagnostics();
    } finally {
      characterAccess.disabled = false;
      chatAccess.disabled = false;
    }
  };
  characterAccess.addEventListener("change", () => updatePermission("characterData", characterAccess));
  chatAccess.addEventListener("change", () => updatePermission("chatContent", chatAccess));
  for (const button of mobileNav.querySelectorAll("[data-target]")) {
    button.addEventListener("click", () => {
      root.dataset.mobileView = button.dataset.target;
      for (const tab of mobileNav.querySelectorAll("[data-target]")) {
        tab.classList.toggle("is-active", tab === button);
      }
    });
  }

  const unsubscribe = typeof subscribe === "function"
    ? subscribe((nextSnapshot) => renderSnapshot(nextSnapshot))
    : null;


  function applyImportedSettings(nextSettings) {
    settings = nextSettings;
    portraitSettings = settings.ui?.characterPortraits ?? {};
    positionSettings = settings.ui?.characterPositions ?? {};
    actionSettings = settings.ui?.characterActions ?? {};
    sceneBackgrounds = settings.ui?.sceneBackgrounds ?? {};
    themeOverrides = normalizeThemeOverrides(settings.ui?.themeOverrides);
    permissions = { characterData: false, chatContent: false, ...(settings.permissions ?? {}) };
    characterAccess.checked = permissions.characterData === true;
    chatAccess.checked = permissions.chatContent === true;
    accessStatus.textContent = "备份已恢复；角色资料与聊天正文权限保持关闭，需要时请重新授权。";
    accessStatus.dataset.state = "saved";
    renderDiagnostics();
    sceneSelect.value = ["auto", "night", "forest", "library", "sky"].includes(settings.ui?.scene) ? settings.ui.scene : "auto";
    novelStage.dataset.scene = sceneSelect.value;
    applySceneBackground(sceneSelect.value);
    chatMode = settings.ui?.chatMode === "novel" ? "novel" : "bubble";
    messages.hidden = chatMode === "novel";
    novelStage.hidden = chatMode !== "novel";
    modeToggle.textContent = chatMode === "novel" ? "切换气泡模式" : "切换视觉小说模式";
    modeToggle.setAttribute("aria-pressed", String(chatMode === "novel"));
    const theme = applyTheme(settings.activeTheme, root, themeOverrides);
    updateThemePicker(theme.id);
    syncThemeEditor(theme.id);
    renderSnapshot(snapshot);
  }

  return {
    update(nextSnapshot) { renderSnapshot(nextSnapshot); },
    updateSettings(nextSettings) { applyImportedSettings(nextSettings); },
    setTheme(themeId) {
      const theme = applyTheme(themeId, root, themeOverrides);
      updateThemePicker(theme.id);
      onThemeChange?.(theme.id);
    },
    dispose() {
      if (disposal.disposed) return;
      if (typeof unsubscribe === "function") unsubscribe();
      if (submitFallbackTimer) clearTimeout(submitFallbackTimer);
      submitFallbackTimer = null;
      closeLightbox();
      disposal.dispose();
      root.remove();
    },
  };
}
