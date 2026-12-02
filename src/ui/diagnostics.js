const checks = [
  {
    id: "host",
    label: "酒馆宿主识别",
    run: ({ host }) => ({ ok: host?.kind === "tauritavern" || host?.kind === "sillytavern", detail: host?.kind === "tauritavern" ? "已识别 TauriTavern" : host?.kind === "sillytavern" ? "已识别 SillyTavern 兼容环境" : "未识别宿主" }),
  },
  {
    id: "storage",
    label: "设置持久化接口",
    run: ({ host }) => {
      const ok = host?.kind === "tauritavern"
        ? Boolean(host.capabilities?.extensionStore)
        : Boolean(host?.context?.extensionSettings);
      return { ok, detail: ok ? "宿主设置存储接口可用" : "宿主设置存储接口未检测到" };
    },
  },
  {
    id: "chat",
    label: "原生聊天控件",
    run: ({ nativeChatAvailable }) => {
      const ok = typeof nativeChatAvailable === "function" ? Boolean(nativeChatAvailable()) : nativeChatAvailable === true;
      return { ok, detail: ok ? "检测到可用的原生聊天控件" : "未检测到完整控件；聊天发送功能可能不可用" };
    },
  },
  {
    id: "events",
    label: "宿主事件订阅",
    run: ({ host }) => {
      const ok = typeof host?.context?.eventSource?.on === "function";
      return { ok, detail: ok ? "宿主事件源可用" : "事件源不可用；界面可能无法自动同步" };
    },
  },
  {
    id: "indexeddb",
    label: "本地素材存储",
    run: ({ environment }) => {
      const ok = Boolean(environment?.indexedDB?.open);
      return { ok, detail: ok ? "IndexedDB 可用" : "IndexedDB 不可用；上传素材无法持久保存" };
    },
  },
  {
    id: "file",
    label: "文件导入与导出",
    run: ({ environment }) => {
      const ok = typeof environment?.FileReader === "function"
        && typeof environment?.Blob === "function"
        && typeof environment?.URL?.createObjectURL === "function";
      return { ok, detail: ok ? "文件读取与下载 API 可用" : "部分文件 API 不可用；备份或素材操作可能受限" };
    },
  },
  {
    id: "motion",
    label: "动态效果与无障碍",
    run: ({ environment }) => {
      const supported = typeof environment?.matchMedia === "function";
      const reduced = supported && environment.matchMedia("(prefers-reduced-motion: reduce)").matches;
      return { ok: supported, detail: !supported ? "无法检测系统减少动态效果偏好" : reduced ? "已检测到减少动态效果偏好" : "系统动态效果偏好可检测" };
    },
  },
];

export function createDiagnosticsReport({ host, settings = {}, nativeChatAvailable = false, environment = globalThis } = {}) {
  const context = { host, settings, nativeChatAvailable, environment };
  const results = checks.map((check) => {
    try {
      const result = check.run(context);
      return { id: check.id, label: check.label, status: result.ok ? "ok" : "warning", detail: result.detail };
    } catch {
      return { id: check.id, label: check.label, status: "warning", detail: "检测过程中发生异常" };
    }
  });
  results.push({
    id: "character-permission",
    label: "角色资料读取授权",
    status: settings.permissions?.characterData === true ? "ok" : "info",
    detail: settings.permissions?.characterData === true ? "用户已单独授权" : "未授权，角色资料保持关闭",
  });
  results.push({
    id: "chat-permission",
    label: "聊天正文读取授权",
    status: settings.permissions?.chatContent === true ? "ok" : "info",
    detail: settings.permissions?.chatContent === true ? "用户已单独授权" : "未授权，聊天正文保持关闭",
  });
  return {
    generatedAt: new Date().toISOString(),
    summary: {
      passed: results.filter((item) => item.status === "ok").length,
      warnings: results.filter((item) => item.status === "warning").length,
      informational: results.filter((item) => item.status === "info").length,
    },
    checks: results,
  };
}
