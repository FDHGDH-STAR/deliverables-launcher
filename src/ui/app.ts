import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";
import { z } from "zod";

interface DeliverableItem {
  path: string;
  label: string;
  note?: string;
  category?: string;
  ext: string;
  exists: boolean;
  isDirectory: boolean;
  canOpenDefault: boolean;
  preferDefaultClick: boolean;
  sizeLabel: string;
  mtimeLabel: string;
  fileUri: string;
}

interface DeliverableRun {
  id: string;
  title: string;
  summary?: string;
  createdAt: string;
  items: DeliverableItem[];
}

interface Payload {
  mode: "single" | "history";
  title: string;
  summary?: string;
  items?: DeliverableItem[];
  runs?: DeliverableRun[];
}

const app = new App({ name: "Deliverables Launcher", version: "1.1.0" }, {});
const root = document.getElementById("root")!;
const toastEl = document.getElementById("toast")!;

let currentPayload: Payload | null = null;
let activeDockKey: string | null = null;
let toastTimer: number | null = null;
let canAttachContext = false;

function showToast(msg: string, isError = false): void {
  toastEl.textContent = msg;
  toastEl.className = isError ? "toast toast-error show" : "toast show";
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.className = "toast";
  }, 2400);
}

function esc(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fileIconSvg(ext: string, isDirectory: boolean): string {
  if (isDirectory) {
    return `<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
      <path d="M4 9.5A3.5 3.5 0 0 1 7.5 6h5.1a2.5 2.5 0 0 1 1.9.88l1.3 1.54a1.5 1.5 0 0 0 1.15.58H24.5A3.5 3.5 0 0 1 28 12.5v10A3.5 3.5 0 0 1 24.5 26h-17A3.5 3.5 0 0 1 4 22.5v-13Z" fill="#F59E0B"/>
      <path d="M4 13h24v9.5A3.5 3.5 0 0 1 24.5 26h-17A3.5 3.5 0 0 1 4 22.5V13Z" fill="#FBBF24"/>
    </svg>`;
  }

  const e = ext.toLowerCase();
  let fill = "#94A3B8";
  let fold = "#CBD5E1";
  let glyph = "";
  let fontSize = "11";

  if (e === "pptx" || e === "ppt" || e === "ppsx") {
    fill = "#F59E0B";
    fold = "#FCD34D";
    glyph = "P";
  } else if (e === "docx" || e === "doc") {
    fill = "#2563EB";
    fold = "#93C5FD";
    glyph = "W";
  } else if (e === "xlsx" || e === "xls" || e === "csv") {
    fill = "#10B981";
    fold = "#6EE7B7";
    glyph = "X";
  } else if (e === "pdf") {
    fill = "#EF4444";
    fold = "#FCA5A5";
    glyph = "PDF";
    fontSize = "7.5";
  } else if (e === "md" || e === "markdown") {
    fill = "#06B6D4";
    fold = "#67E8F9";
    glyph = "M";
  } else if (["png", "jpg", "jpeg", "webp", "svg", "gif"].includes(e)) {
    fill = "#8B5CF6";
    fold = "#C4B5FD";
    return `<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
      <path d="M7 4h12l7 7v15a2.5 2.5 0 0 1-2.5 2.5h-16A2.5 2.5 0 0 1 5 26V6.5A2.5 2.5 0 0 1 7.5 4H7Z" fill="${fill}"/>
      <path d="M19 4v5.5A1.5 1.5 0 0 0 20.5 11H26l-7-7Z" fill="${fold}"/>
      <circle cx="12.2" cy="15.5" r="2" fill="#fff"/>
      <path d="M9 23.5l4.2-4.6 2.8 2.8 2.4-2.6 4.6 4.4H9Z" fill="#fff"/>
    </svg>`;
  } else if (["py", "js", "ts", "mjs", "cjs", "json", "html", "css", "sh", "ps1"].includes(e)) {
    fill = "#6366F1";
    fold = "#A5B4FC";
    glyph = "</>";
    fontSize = "8";
  }

  return `<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
    <path d="M7.5 4H19l7 7v14.5A2.5 2.5 0 0 1 23.5 28h-16A2.5 2.5 0 0 1 5 25.5v-19A2.5 2.5 0 0 1 7.5 4Z" fill="${fill}"/>
    <path d="M19 4v5.5A1.5 1.5 0 0 0 20.5 11H26l-7-7Z" fill="${fold}"/>
    ${
      glyph
        ? `<text x="15.5" y="22.5" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-weight="800" font-size="${fontSize}">${glyph}</text>`
        : `<rect x="9.5" y="15" width="11" height="2" rx="1" fill="#FFFFFF" opacity="0.85"/><rect x="9.5" y="19.5" width="8" height="2" rx="1" fill="#FFFFFF" opacity="0.7"/>`
    }
  </svg>`;
}

function appBadgeSvg(ext: string, isDirectory: boolean): string {
  const e = ext.toLowerCase();
  if (isDirectory) {
    return `<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
      <path d="M2.5 5.5A1.5 1.5 0 0 1 4 4h3.5l1.5 1.5H16A1.5 1.5 0 0 1 17.5 7v7.5A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5v-9Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
    </svg>`;
  }
  if (["pptx", "ppt", "ppsx", "docx", "doc", "xlsx", "xls"].includes(e)) {
    return `<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
      <path d="M2.8 5.2L6.2 14.8L10 8.8L13.8 14.8L17.2 5.2" fill="none" stroke="#E53935" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }
  if (e === "pdf") {
    return `<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">
      <rect x="3" y="3" width="14" height="14" rx="3" fill="#EF4444"/>
      <text x="10" y="12.5" text-anchor="middle" fill="#fff" font-size="6.5" font-weight="800" font-family="system-ui,sans-serif">PDF</text>
    </svg>`;
  }
  return `<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
    <path d="M11 4h5v5M16 4l-6.5 6.5M14.5 11.5V15a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5h3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

const ICONS = {
  folder: `<svg viewBox="0 0 20 20" width="14" height="14"><path d="M2.8 6A1.8 1.8 0 0 1 4.6 4.2h3.4l1.6 1.6h5.8A1.8 1.8 0 0 1 17.2 7.6v6.6A1.8 1.8 0 0 1 15.4 16H4.6a1.8 1.8 0 0 1-1.8-1.8V6Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  apps: `<svg viewBox="0 0 20 20" width="14" height="14"><rect x="3" y="3" width="5.8" height="5.8" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="11.2" y="3" width="5.8" height="5.8" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="3" y="11.2" width="5.8" height="5.8" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="11.2" y="11.2" width="5.8" height="5.8" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`,
  preview: `<svg viewBox="0 0 20 20" width="14" height="14"><rect x="2.8" y="3.8" width="14.4" height="12.4" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M11.5 3.8v12.4" stroke="currentColor" stroke-width="1.5"/></svg>`,
  chat: `<svg viewBox="0 0 20 20" width="14" height="14"><path d="M4.5 14.5l-1.5 2.5 3.2-.8A6.8 6.8 0 1 0 4.5 14.5Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 7.2v4.6M7.7 9.5h4.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  copy: `<svg viewBox="0 0 20 20" width="14" height="14"><rect x="7" y="7" width="9.5" height="9.5" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M13 7V5.3A1.8 1.8 0 0 0 11.2 3.5H5.3A1.8 1.8 0 0 0 3.5 5.3v5.9A1.8 1.8 0 0 0 5.3 13H7" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>`,
  chevron: `<svg viewBox="0 0 16 16" width="12" height="12"><path d="M4.2 6.2L8 10l3.8-3.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  close: `<svg viewBox="0 0 16 16" width="13" height="13"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`,
};

function renderDeliverableCard(item: DeliverableItem, key: string): string {
  const isDockOpen = activeDockKey === key;
  const subText = item.exists
    ? [item.note || (item.preferDefaultClick ? "默认软件打开" : "在侧边栏预览"), item.sizeLabel]
        .filter(Boolean)
        .join(" · ")
    : "文件已移动或不存在";

  const openDisabled = !item.exists || !item.canOpenDefault;
  const openTooltip = !item.exists
    ? "文件不存在"
    : !item.canOpenDefault
      ? "安全限制：可执行脚本请通过「文件夹」查看"
      : "使用默认软件打开（WPS / 系统默认）";

  const bodyAction = item.preferDefaultClick ? "open-default" : "preview";
  const bodyTooltip = item.preferDefaultClick
    ? `${item.path}\n（点击用默认软件打开）`
    : `${item.path}\n（点击在侧边栏预览）`;

  if (isDockOpen) {
    // Zero-layout-shift in-place action dock (same exact card height — never pushes text below!)
    return `
      <div class="file-card is-dock-open ${item.exists ? "" : "is-missing"}" data-key="${esc(key)}">
        <div class="dock-bar" role="toolbar" aria-label="文件操作">
          <button type="button" class="dock-btn dock-primary" data-action="open-default" data-path="${esc(item.path)}" title="使用系统默认软件打开" ${openDisabled ? "disabled" : ""}>
            <span class="dock-ico">${appBadgeSvg(item.ext, item.isDirectory)}</span>
            <span class="dock-lbl">默认打开</span>
          </button>
          ${
            !item.isDirectory
              ? `<button type="button" class="dock-btn" data-action="open-picker" data-path="${esc(item.path)}" title="唤起 Windows 原生「选择打开方式」浮窗（选择 WPS / PowerPoint / 其他应用）" ${openDisabled ? "disabled" : ""}>
                  <span class="dock-ico">${ICONS.apps}</span>
                  <span class="dock-lbl">选择应用</span>
                </button>`
              : ""
          }
          <button type="button" class="dock-btn" data-action="reveal" data-path="${esc(item.path)}" title="在资源管理器中定位文件" ${item.exists ? "" : "disabled"}>
            <span class="dock-ico">${ICONS.folder}</span>
            <span class="dock-lbl">文件夹</span>
          </button>
          ${
            !item.isDirectory
              ? `<button type="button" class="dock-btn" data-action="preview" data-uri="${esc(item.fileUri)}" title="在 Antigravity 侧边栏预览" ${item.exists ? "" : "disabled"}>
                  <span class="dock-ico">${ICONS.preview}</span>
                  <span class="dock-lbl">侧边栏</span>
                </button>`
              : ""
          }
          ${
            canAttachContext
              ? `<button type="button" class="dock-btn" data-action="attach" data-path="${esc(item.path)}" data-label="${esc(item.label)}" title="添加到对话框引用">
                  <span class="dock-ico">${ICONS.chat}</span>
                  <span class="dock-lbl">引用</span>
                </button>`
              : ""
          }
          <button type="button" class="dock-btn" data-action="copy" data-path="${esc(item.path)}" title="复制完整本地路径">
            <span class="dock-ico">${ICONS.copy}</span>
            <span class="dock-lbl">复制</span>
          </button>
        </div>
        <button type="button" class="dock-close" data-action="close-dock" title="收起（Esc）">
          ${ICONS.close}
        </button>
      </div>
    `;
  }

  return `
    <div class="file-card ${item.exists ? "" : "is-missing"}" data-key="${esc(key)}">
      <div class="file-card-body"
           role="button"
           tabindex="0"
           data-action="${bodyAction}"
           data-path="${esc(item.path)}"
           data-uri="${esc(item.fileUri)}"
           data-label="${esc(item.label)}"
           title="${esc(bodyTooltip)}">
        <div class="icon-tile">${fileIconSvg(item.ext, item.isDirectory)}</div>
        <div class="file-text">
          <div class="file-name">${esc(item.label)}</div>
          <div class="file-sub">${esc(subText)}</div>
        </div>
      </div>

      <div class="split-btn">
        <button type="button"
                class="split-main"
                data-action="open-default"
                data-path="${esc(item.path)}"
                title="${esc(openTooltip)}"
                ${openDisabled ? "disabled" : ""}>
          ${appBadgeSvg(item.ext, item.isDirectory)}
        </button>
        <span class="split-divider"></span>
        <button type="button"
                class="split-more"
                data-action="toggle-dock"
                data-key="${esc(key)}"
                aria-expanded="false"
                title="展开更多操作（打开方式 / 文件夹 / 侧边栏 / 引用 / 复制）">
          ${ICONS.chevron}
        </button>
      </div>
    </div>
  `;
}

function render(payload: Payload | null): void {
  currentPayload = payload;
  if (!payload) {
    root.innerHTML = `<div class="shell"><div class="empty">正在加载产物汇总...</div></div>`;
    return;
  }

  if (payload.mode === "history") {
    const runs = payload.runs || [];
    if (runs.length === 0) {
      root.innerHTML = `
        <div class="shell">
          <div class="topbar">
            <div class="topbar-left">
              <span class="topbar-title">产物中心</span>
              <span class="pill">0</span>
            </div>
          </div>
          <div class="empty">暂无历史产物记录。完成带文件产出的任务后会自动汇总到这里。</div>
        </div>
      `;
      return;
    }

    const runsHtml = runs
      .map(
        (run, rIdx) => `
          <section class="run-group">
            <div class="run-meta">
              <span class="run-title">${esc(run.title)}</span>
              <span class="run-time">${esc(run.createdAt)}</span>
            </div>
            ${run.summary ? `<div class="run-summary">${esc(run.summary)}</div>` : ""}
            <div class="cards-grid">
              ${run.items.map((it, iIdx) => renderDeliverableCard(it, `h-${rIdx}-${iIdx}`)).join("")}
            </div>
          </section>
        `
      )
      .join("");

    root.innerHTML = `
      <div class="shell">
        <div class="topbar">
          <div class="topbar-left">
            <span class="topbar-title">${esc(payload.title || "产物中心")}</span>
            <span class="pill">${runs.length} 次任务</span>
          </div>
          <button type="button" class="text-btn" data-action="refresh-history">刷新</button>
        </div>
        <div class="runs-stack">${runsHtml}</div>
      </div>
    `;
    return;
  }

  const items = payload.items || [];
  root.innerHTML = `
    <div class="shell">
      <div class="topbar">
        <div class="topbar-left">
          <span class="topbar-title">${esc(payload.title || "任务产物汇总")}</span>
          <span class="pill">${items.length}</span>
        </div>
        <button type="button" class="text-btn" data-action="refresh-single">刷新</button>
      </div>
      ${payload.summary ? `<div class="summary-line">${esc(payload.summary)}</div>` : ""}
      <div class="cards-grid">
        ${
          items.length > 0
            ? items.map((it, idx) => renderDeliverableCard(it, `s-${idx}`)).join("")
            : `<div class="empty">本次汇总暂无文件。</div>`
        }
      </div>
    </div>
  `;
}

async function runAction(el: HTMLElement): Promise<void> {
  const action = el.dataset.action;
  const targetPath = el.dataset.path || "";
  const targetUri = el.dataset.uri || "";
  const targetLabel = el.dataset.label || "";
  const key = el.dataset.key || "";

  if (action === "toggle-dock") {
    activeDockKey = activeDockKey === key ? null : key;
    render(currentPayload);
    return;
  }

  if (action === "close-dock") {
    activeDockKey = null;
    render(currentPayload);
    return;
  }

  if (action === "open-default" && targetPath) {
    try {
      const res = await app.callServerTool({
        name: "open_with_default_app",
        arguments: { path: targetPath },
      });
      if (res.isError) {
        const msg = res.content?.map((c) => ("text" in c ? c.text : "")).join(" ") || "打开失败";
        showToast(msg, true);
      } else {
        showToast("已用默认软件打开");
        if (activeDockKey !== null) {
          activeDockKey = null;
          render(currentPayload);
        }
      }
    } catch (err) {
      showToast(`打开失败: ${String(err)}`, true);
    }
    return;
  }

  if (action === "open-picker" && targetPath) {
    try {
      const res = await app.callServerTool({
        name: "open_with_picker",
        arguments: { path: targetPath },
      });
      if (res.isError) {
        const msg = res.content?.map((c) => ("text" in c ? c.text : "")).join(" ") || "唤起失败";
        showToast(msg, true);
      } else {
        showToast("已唤起系统「选择打开方式」");
        activeDockKey = null;
        render(currentPayload);
      }
    } catch (err) {
      showToast(`唤起失败: ${String(err)}`, true);
    }
    return;
  }

  if (action === "reveal" && targetPath) {
    try {
      const res = await app.callServerTool({
        name: "reveal_in_explorer",
        arguments: { path: targetPath },
      });
      if (res.isError) {
        const msg = res.content?.map((c) => ("text" in c ? c.text : "")).join(" ") || "定位失败";
        showToast(msg, true);
      } else {
        showToast("已打开所在文件夹");
        activeDockKey = null;
        render(currentPayload);
      }
    } catch (err) {
      showToast(`打开文件夹失败: ${String(err)}`, true);
    }
    return;
  }

  if (action === "preview" && targetUri) {
    try {
      const res = await app.request(
        {
          method: "com.google.antigravity/toggle-aux-pane",
          params: { tabType: "fileView", uri: targetUri },
        },
        z.object({ isError: z.boolean().optional() }).passthrough()
      );
      if (res?.isError) {
        showToast("侧边栏无法预览，请点「默认打开」", true);
      } else if (activeDockKey !== null) {
        activeDockKey = null;
        render(currentPayload);
      }
    } catch {
      showToast("当前视图不支持侧边栏预览", true);
    }
    return;
  }

  if (action === "attach" && targetPath && canAttachContext) {
    try {
      await app.updateModelContext({
        content: [
          {
            type: "text",
            text: `引用产物文件：${targetPath}`,
            _meta: { "com.google.antigravity/ui": { label: targetLabel || targetPath } },
          },
        ],
      });
      showToast("已添加到对话框");
      activeDockKey = null;
      render(currentPayload);
    } catch (err) {
      showToast(`添加失败: ${String(err)}`, true);
    }
    return;
  }

  if (action === "copy" && targetPath) {
    try {
      const res = await app.callServerTool({
        name: "copy_path",
        arguments: { path: targetPath },
      });
      if (res.isError) {
        await navigator.clipboard.writeText(targetPath);
      }
      showToast("已复制完整路径");
      activeDockKey = null;
      render(currentPayload);
    } catch {
      try {
        await navigator.clipboard.writeText(targetPath);
        showToast("已复制完整路径");
      } catch (err) {
        showToast(`复制失败: ${String(err)}`, true);
      }
    }
    return;
  }

  if (action === "refresh-single" && currentPayload?.items) {
    try {
      const res = await app.callServerTool({
        name: "refresh_items",
        arguments: {
          title: currentPayload.title,
          summary: currentPayload.summary,
          items: currentPayload.items.map((it) => ({
            path: it.path,
            label: it.label,
            note: it.note,
            category: it.category,
          })),
        },
      });
      if (!res.isError && res.structuredContent) {
        activeDockKey = null;
        render(res.structuredContent as unknown as Payload);
        showToast("状态已刷新");
      }
    } catch (err) {
      showToast(`刷新失败: ${String(err)}`, true);
    }
    return;
  }

  if (action === "refresh-history") {
    try {
      const res = await app.callServerTool({
        name: "recent_deliverables",
        arguments: {},
      });
      if (!res.isError && res.structuredContent) {
        activeDockKey = null;
        render(res.structuredContent as unknown as Payload);
        showToast("历史列表已刷新");
      }
    } catch (err) {
      showToast(`刷新失败: ${String(err)}`, true);
    }
  }
}

document.addEventListener("click", (ev) => {
  const target = ev.target as HTMLElement | null;
  const actionEl = target?.closest("[data-action]") as HTMLElement | null;
  if (actionEl) {
    if ((actionEl as HTMLButtonElement).disabled) return;
    ev.stopPropagation();
    void runAction(actionEl);
    return;
  }
  if (activeDockKey !== null) {
    activeDockKey = null;
    render(currentPayload);
  }
});

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && activeDockKey !== null) {
    activeDockKey = null;
    render(currentPayload);
  }
});

app.ontoolinput = ({ arguments: args }) => {
  const a = (args || {}) as { title?: string };
  if (!currentPayload) {
    root.innerHTML = `<div class="shell"><div class="empty">正在汇总「${esc(a.title || "任务产物")}」...</div></div>`;
  }
};

app.ontoolresult = (result) => {
  if (result?.structuredContent) {
    activeDockKey = null;
    render(result.structuredContent as unknown as Payload);
  }
};

app.onhostcontextchanged = (ctx) => {
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function init(): Promise<void> {
  await app.connect();
  const caps = app.getHostCapabilities();
  canAttachContext = Boolean(caps?.updateModelContext);
  const ctx = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
}

void init();
