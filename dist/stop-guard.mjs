// src/stop-guard.mjs
import fs from "node:fs";
import path from "node:path";
var DELIVERABLE_EXTS = /* @__PURE__ */ new Set([
  "pptx",
  "ppt",
  "ppsx",
  "docx",
  "doc",
  "xlsx",
  "xls",
  "csv",
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "svg",
  "gif",
  "zip",
  "rar",
  "7z",
  "md",
  "txt",
  "html",
  "htm",
  "json",
  "yaml",
  "yml"
]);
var TEASER_RE = /(下方可直接|下方卡片|一键打开或预览|产物汇总如下|产物如下|以下为全部交付|交付文件如下)[:：]?\s*$/;
function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", () => resolve(data));
  });
}
function normalizeTranscriptPath(rawPath) {
  if (!rawPath || typeof rawPath !== "string") return "";
  let s = rawPath.trim();
  if (s.startsWith('"') && s.endsWith('"')) {
    try {
      const parsed = JSON.parse(s);
      if (typeof parsed === "string") s = parsed;
    } catch {
      s = s.slice(1, -1);
    }
  }
  return s;
}
function isIgnoredInternalPath(rawPath) {
  const clean = normalizeTranscriptPath(rawPath);
  if (!clean) return true;
  const p = clean.replace(/\\+/g, "/").replace(/\/+/g, "/").toLowerCase();
  if (p.includes("/.gemini/antigravity/brain/")) return true;
  if (p.includes("/.gemini/config/plugins/")) return true;
  if (p.includes("/node_modules/") || p.includes("/__pycache__/") || p.includes("/.git/")) return true;
  if (p.endsWith(".tmp") || p.endsWith(".bak") || p.endsWith(".pyc") || p.endsWith(".log")) return true;
  return false;
}
function isDeliverablePath(rawPath) {
  if (isIgnoredInternalPath(rawPath)) return false;
  const clean = normalizeTranscriptPath(rawPath);
  const ext = path.extname(clean).replace(/^\./, "").toLowerCase();
  return DELIVERABLE_EXTS.has(ext);
}
function extractPathsFromToolCall(tc) {
  const out = [];
  const name = String(tc?.name || "");
  const args = tc?.args || {};
  if (name === "write_file" || name === "edit_file") {
    if (typeof args.Path === "string") out.push(args.Path);
    if (typeof args.path === "string") out.push(args.path);
  } else if (name.includes("apply_edits")) {
    const edits = Array.isArray(args.edits) ? args.edits : [];
    for (const e of edits) {
      if (typeof e?.path === "string") out.push(e.path);
    }
  }
  return out;
}
function isShowDeliverablesCall(tc) {
  const name = String(tc?.name || "");
  if (name.includes("show_deliverables")) return true;
  if (name === "call_mcp_tool") {
    const tn = String(tc?.args?.ToolName || tc?.args?.toolName || "");
    if (tn === "show_deliverables") return true;
  }
  return false;
}
async function main() {
  const raw = await readStdin();
  if (!raw.trim()) {
    process.stdout.write("{}\n");
    return;
  }
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    process.stdout.write("{}\n");
    return;
  }
  if (input.terminationReason !== "NO_TOOL_CALL" || input.continuationActive) {
    process.stdout.write("{}\n");
    return;
  }
  const transcriptPath = input.transcriptPath;
  if (!transcriptPath || !fs.existsSync(transcriptPath)) {
    process.stdout.write("{}\n");
    return;
  }
  let lines;
  try {
    lines = fs.readFileSync(transcriptPath, "utf8").split(/\r?\n/).filter(Boolean);
  } catch {
    process.stdout.write("{}\n");
    return;
  }
  const steps = [];
  for (const line of lines) {
    try {
      steps.push(JSON.parse(line));
    } catch {
    }
  }
  let turnStartIdx = 0;
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i]?.type === "USER_INPUT") {
      turnStartIdx = i;
      break;
    }
  }
  const turnSteps = steps.slice(turnStartIdx);
  let calledShowDeliverables = false;
  const writtenDeliverables = /* @__PURE__ */ new Set();
  let hadWriteOrExec = false;
  let lastModelContent = "";
  for (const st of turnSteps) {
    if (st?.type === "PLANNER_RESPONSE" && typeof st.content === "string" && st.content.trim()) {
      lastModelContent = st.content.trim();
    }
    const tcs = Array.isArray(st?.tool_calls) ? st.tool_calls : [];
    for (const tc of tcs) {
      if (isShowDeliverablesCall(tc)) {
        calledShowDeliverables = true;
      }
      const name = String(tc?.name || "");
      if (name === "write_file" || name === "edit_file" || name === "run_command" || name.includes("apply_edits")) {
        hadWriteOrExec = true;
      }
      for (const p of extractPathsFromToolCall(tc)) {
        if (isDeliverablePath(p)) {
          writtenDeliverables.add(normalizeTranscriptPath(p));
        }
      }
    }
  }
  if (calledShowDeliverables) {
    process.stdout.write("{}\n");
    return;
  }
  const hasBrokenTeaser = hadWriteOrExec && TEASER_RE.test(lastModelContent);
  const hasDeliverables = writtenDeliverables.size > 0;
  if (!hasBrokenTeaser && !hasDeliverables) {
    process.stdout.write("{}\n");
    return;
  }
  const hintFiles = Array.from(writtenDeliverables).slice(0, 6);
  const fileHint = hintFiles.length > 0 ? `\uFF08\u68C0\u6D4B\u5230\u672C\u8F6E\u5199\u5165\u6587\u4EF6\uFF1A${hintFiles.join("\u3001")}\uFF09` : "";
  const out = {
    decision: "continue",
    reason: `\u672C\u8F6E\u5DF2\u4EA7\u51FA\u7528\u6237\u4EA4\u4ED8\u6587\u4EF6${fileHint}\uFF0C\u4F46\u5C1A\u672A\u8C03\u7528 mcp_deliverables-launcher_launcher_show_deliverables \u6E32\u67D3\u5E95\u90E8\u4EA7\u7269\u5361\u7247\u3002\u8BF7\u7ACB\u5373\u8C03\u7528 mcp_deliverables-launcher_launcher_show_deliverables \u6C47\u603B\u672C\u8F6E\u5168\u90E8\u6700\u7EC8\u4EA4\u4ED8\u6587\u4EF6\uFF08\u4E0D\u8981\u91CD\u590D\u521A\u624D\u5DF2\u7ECF\u8F93\u51FA\u7684\u957F\u6BB5\u6587\u5B57\u8BF4\u660E\uFF09\uFF0C\u5DE5\u5177\u8FD4\u56DE\u540E\u4EC5\u7528\u4E00\u53E5\u6781\u7B80\u6536\u5C3E\u5373\u53EF\u3002`
  };
  process.stdout.write(JSON.stringify(out) + "\n");
}
main().catch(() => {
  process.stdout.write("{}\n");
});
