import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = "ui://deliverables/card.html";
const MAX_HISTORY_RUNS = 40;

const BLOCKED_DEFAULT_OPEN_EXTS = new Set([
  "exe", "bat", "cmd", "com", "msi", "msp", "scr", "ps1", "vbs", "vbe",
  "jse", "wsf", "wsh", "reg", "hta", "cpl", "dll", "sys", "lnk", "pif",
]);

const PREFER_DEFAULT_CLICK_EXTS = new Set([
  "pptx", "ppt", "ppsx", "docx", "doc", "xlsx", "xls", "pdf", "odt", "ods", "odp", "zip", "rar", "7z",
]);

function resolveDataDir() {
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith("--data-dir=")) {
      const val = arg.slice("--data-dir=".length).trim();
      if (val && !val.includes("${")) return path.resolve(val);
    }
  }
  return path.join(os.homedir(), ".gemini", "config", "plugins", "deliverables-launcher", "data");
}

const DATA_DIR = resolveDataDir();
const HISTORY_FILE = path.join(DATA_DIR, "history.json");

function loadAppHtml() {
  const customHtml = process.env.DELIVERABLES_APP_HTML;
  const htmlPath = customHtml
    ? path.resolve(customHtml)
    : path.join(__dirname, "app.html");
  return fs.readFileSync(htmlPath, "utf8");
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function formatTime(date) {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function inspectItem(raw) {
  const resolved = path.resolve(raw.path);
  let exists = false;
  let isDirectory = false;
  let sizeLabel = "";
  let mtimeLabel = "";

  try {
    const st = fs.statSync(resolved);
    exists = true;
    isDirectory = st.isDirectory();
    sizeLabel = isDirectory ? "文件夹" : formatBytes(st.size);
    mtimeLabel = formatTime(st.mtimeMs);
  } catch {
    exists = false;
  }

  const baseName = path.basename(resolved) || resolved;
  const ext = isDirectory ? "" : path.extname(resolved).replace(/^\./, "").toLowerCase();
  const canOpenDefault = exists && (isDirectory || !BLOCKED_DEFAULT_OPEN_EXTS.has(ext));
  const preferDefaultClick = isDirectory || PREFER_DEFAULT_CLICK_EXTS.has(ext);
  let fileUri = "";
  try {
    fileUri = pathToFileURL(resolved).href;
  } catch {
    fileUri = "";
  }

  return {
    path: resolved,
    label: (raw.label && raw.label.trim()) || baseName,
    note: raw.note ? raw.note.trim() : undefined,
    category: raw.category ? raw.category.trim() : undefined,
    ext,
    exists,
    isDirectory,
    canOpenDefault,
    preferDefaultClick,
    sizeLabel,
    mtimeLabel,
    fileUri,
  };
}

function readHistory() {
  try {
    if (!fs.existsSync(HISTORY_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8"));
    return Array.isArray(parsed?.runs) ? parsed.runs : [];
  } catch {
    return [];
  }
}

function saveRunToHistory(title, summary, rawItems) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const runs = readHistory();
    const run = {
      id: crypto.randomUUID().slice(0, 8),
      title,
      summary,
      createdAt: formatTime(Date.now()),
      rawItems,
    };
    const next = [run, ...runs].slice(0, MAX_HISTORY_RUNS);
    const tmp = `${HISTORY_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, runs: next }, null, 2), "utf8");
    fs.renameSync(tmp, HISTORY_FILE);
  } catch {
    // Non-fatal
  }
}

function runDetached(command, args, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    try {
      const child = spawn(command, args, {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: { ...process.env, ...extraEnv },
      });
      child.once("error", reject);
      child.unref();
      setTimeout(resolve, 60);
    } catch (err) {
      reject(err);
    }
  });
}

function runAndWait(command, args, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      env: { ...process.env, ...extraEnv },
    });
    let stderr = "";
    child.stderr?.on("data", (d) => {
      stderr += String(d);
    });
    child.once("error", reject);
    child.once("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim().slice(0, 160) || `Exit code ${code}`));
    });
  });
}

function validateSafeOpenTarget(targetPath) {
  const abs = path.resolve(targetPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`文件不存在: ${path.basename(abs)}`);
  }
  const st = fs.statSync(abs);
  if (!st.isDirectory()) {
    const ext = path.extname(abs).replace(/^\./, "").toLowerCase();
    if (BLOCKED_DEFAULT_OPEN_EXTS.has(ext)) {
      throw new Error(`安全保护：禁止直接启动 .${ext} 文件，请点「文件夹」查看`);
    }
  }
  return { abs, isDirectory: st.isDirectory() };
}

async function openWithDefaultApp(targetPath) {
  const { abs } = validateSafeOpenTarget(targetPath);

  if (process.platform === "win32") {
    // Start-Process uses -FilePath (not -LiteralPath!) and calls ShellExecuteExW,
    // which respects Win11 UserChoiceLatest (e.g. WPS Office for .pptx).
    await runAndWait(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-WindowStyle",
        "Hidden",
        "-Command",
        "Start-Process -FilePath $env:AGY_OPEN_TARGET",
      ],
      { AGY_OPEN_TARGET: abs }
    );
    return;
  }

  if (process.platform === "darwin") {
    await runDetached("open", [abs]);
    return;
  }

  await runDetached("xdg-open", [abs]);
}

async function openWithSystemPicker(targetPath) {
  const { abs, isDirectory } = validateSafeOpenTarget(targetPath);
  if (isDirectory) {
    await openWithDefaultApp(abs);
    return;
  }

  if (process.platform === "win32") {
    // Pops up Windows native "选择要用于打开此文件的应用" floating dialog (outside the iframe!)
    await runDetached("rundll32.exe", ["shell32.dll,OpenAs_RunDLL", abs]);
    return;
  }

  await openWithDefaultApp(abs);
}

async function revealInExplorer(targetPath) {
  const abs = path.resolve(targetPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`文件或目录不存在: ${path.basename(abs)}`);
  }
  const st = fs.statSync(abs);

  if (process.platform === "win32") {
    if (st.isDirectory()) {
      await runDetached("explorer.exe", [abs]);
    } else {
      await runAndWait(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-WindowStyle",
          "Hidden",
          "-Command",
          "Start-Process -FilePath 'explorer.exe' -ArgumentList ('/select,\"' + $env:AGY_REVEAL_TARGET + '\"')",
        ],
        { AGY_REVEAL_TARGET: abs }
      );
    }
    return;
  }

  if (process.platform === "darwin") {
    await runDetached("open", st.isDirectory() ? [abs] : ["-R", abs]);
    return;
  }

  await runDetached("xdg-open", [st.isDirectory() ? abs : path.dirname(abs)]);
}

async function copyToClipboard(targetPath) {
  const abs = path.resolve(targetPath);
  if (process.platform === "win32") {
    await runAndWait(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-WindowStyle",
        "Hidden",
        "-Command",
        "Set-Clipboard -Value $env:AGY_COPY_TARGET",
      ],
      { AGY_COPY_TARGET: abs }
    );
    return;
  }
  throw new Error("Clipboard tool fallback");
}

const server = new McpServer(
  { name: "deliverables-launcher", version: "1.1.0" },
  { capabilities: { tools: {}, resources: {} } }
);

server.registerResource(
  "deliverables_card_app",
  APP_URI,
  {
    title: "Deliverables Launcher Card",
    description: "Zero-layout-shift interactive deliverable cards with default-app & Open With launcher",
    mimeType: "text/html;profile=mcp-app",
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => ({
    contents: [
      {
        uri: APP_URI,
        mimeType: "text/html;profile=mcp-app",
        text: loadAppHtml(),
      },
    ],
  })
);

const DeliverableItemSchema = z.object({
  path: z.string().min(1).describe("Absolute path to the deliverable file or folder"),
  label: z.string().optional().describe("Optional display name (defaults to basename)"),
  note: z.string().optional().describe("Short one-line description of what this deliverable is"),
  category: z.string().optional().describe("Optional tag or category"),
});

server.registerTool(
  "show_deliverables",
  {
    title: "任务产物汇总",
    description:
      "Render an inline interactive deliverable summary card at the end of a task. Each deliverable gets one-click Open with Default App (e.g. WPS for PPT), Open With app picker, Reveal in Explorer, Side-Pane Preview, Attach to Chat, and Copy Path with zero layout shift.",
    inputSchema: {
      title: z.string().optional().describe("Card heading, e.g. 'PPT 与逐字稿产物汇总'"),
      summary: z.string().optional().describe("Optional concise summary of the completed task"),
      items: z.array(DeliverableItemSchema).min(1).describe("List of deliverable files/folders"),
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
    },
  },
  async ({ title, summary, items }) => {
    const cleanTitle = (title && title.trim()) || "任务产物汇总";
    const cleanSummary = summary ? summary.trim() : undefined;
    const inspected = items.map(inspectItem);
    saveRunToHistory(cleanTitle, cleanSummary, items);

    const lines = inspected.map(
      (it) => `- ${it.label} (${it.exists ? it.sizeLabel : "missing"}): ${it.path}${it.note ? ` — ${it.note}` : ""}`
    );

    return {
      content: [
        {
          type: "text",
          text: `${cleanTitle}（共 ${inspected.length} 项产物）：\n${lines.join("\n")}`,
        },
      ],
      structuredContent: {
        mode: "single",
        title: cleanTitle,
        summary: cleanSummary,
        items: inspected,
      },
    };
  }
);

server.registerTool(
  "recent_deliverables",
  {
    title: "产物中心",
    description: "View recent task deliverable summaries in the side pane and launch any file with its default app.",
    inputSchema: {
      limit: z.number().int().min(1).max(40).optional().describe("Max number of recent task runs to display"),
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
      "com.google.antigravity/ui": {
        entrypoints: [{ type: "aux_pane", title: "产物中心" }],
      },
    },
  },
  async ({ limit } = {}) => {
    const cap = limit ?? 15;
    const runs = readHistory()
      .slice(0, cap)
      .map((run) => ({
        id: run.id,
        title: run.title,
        summary: run.summary,
        createdAt: run.createdAt,
        items: (run.rawItems || []).map(inspectItem),
      }));

    return {
      content: [{ type: "text", text: `已加载最近 ${runs.length} 次任务的产物记录。` }],
      structuredContent: {
        mode: "history",
        title: "产物中心",
        runs,
      },
    };
  }
);

server.registerTool(
  "open_with_default_app",
  {
    title: "Open file with system default app",
    description: "App-only tool: opens a local deliverable file using the OS default application (e.g., WPS for PPT).",
    inputSchema: { path: z.string().min(1) },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ path: targetPath }) => {
    try {
      await openWithDefaultApp(targetPath);
      return { content: [{ type: "text", text: `已使用默认软件打开：${path.basename(targetPath)}` }] };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
      };
    }
  }
);

server.registerTool(
  "open_with_picker",
  {
    title: "Open Windows Open With picker",
    description: "App-only tool: opens the native Windows 'Open With' app chooser dialog for the file.",
    inputSchema: { path: z.string().min(1) },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ path: targetPath }) => {
    try {
      await openWithSystemPicker(targetPath);
      return { content: [{ type: "text", text: `已唤起系统「打开方式」选择框` }] };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
      };
    }
  }
);

server.registerTool(
  "reveal_in_explorer",
  {
    title: "Reveal file in Explorer",
    description: "App-only tool: opens the containing folder and highlights the file.",
    inputSchema: { path: z.string().min(1) },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ path: targetPath }) => {
    try {
      await revealInExplorer(targetPath);
      return { content: [{ type: "text", text: `已在文件夹中定位：${path.basename(targetPath)}` }] };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
      };
    }
  }
);

server.registerTool(
  "copy_path",
  {
    title: "Copy file path to clipboard",
    description: "App-only tool: copies the absolute file path to the system clipboard.",
    inputSchema: { path: z.string().min(1) },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ path: targetPath }) => {
    try {
      await copyToClipboard(targetPath);
      return { content: [{ type: "text", text: `已复制：${targetPath}` }] };
    } catch (err) {
      return {
        isError: true,
        content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
      };
    }
  }
);

server.registerTool(
  "refresh_items",
  {
    title: "Refresh deliverable metadata",
    description: "App-only tool: re-checks file existence, size, and modified time.",
    inputSchema: {
      title: z.string().optional(),
      summary: z.string().optional(),
      items: z.array(DeliverableItemSchema),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ title, summary, items }) => {
    const inspected = items.map(inspectItem);
    return {
      content: [{ type: "text", text: `已刷新 ${inspected.length} 项文件状态` }],
      structuredContent: {
        mode: "single",
        title: (title && title.trim()) || "任务产物汇总",
        summary,
        items: inspected,
      },
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
