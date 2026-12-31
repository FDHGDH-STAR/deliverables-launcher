import fs from "node:fs";
import path from "node:path";

const DELIVERABLE_EXTS = new Set([
  "pptx", "ppt", "ppsx", "docx", "doc", "xlsx", "xls", "csv", "pdf",
  "png", "jpg", "jpeg", "webp", "svg", "gif", "zip", "rar", "7z",
  "md", "txt", "html", "htm", "json", "yaml", "yml",
]);

const TEASER_RE = /(下方可直接|下方卡片|一键打开或预览|产物汇总如下|产物如下|以下为全部交付|交付文件如下)[:：]?\s*$/;

function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => { data += chunk; });
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", () => resolve(data));
  });
}

function normalizeTranscriptPath(rawPath) {
  if (!rawPath || typeof rawPath !== "string") return "";
  let s = rawPath.trim();
  // Transcript logs sometimes store tool string args JSON-quoted (e.g. "\"C:\\\\...\"")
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

  // Only guard normal NO_TOOL_CALL stops, and NEVER fire twice in the same turn (loop-proof)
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

  // Find last explicit USER_INPUT step to scope inspection strictly to the current turn
  const steps = [];
  for (const line of lines) {
    try {
      steps.push(JSON.parse(line));
    } catch {
      // skip malformed line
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
  const writtenDeliverables = new Set();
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

  // Trigger guard if:
  // (a) the model wrote a teaser promising a deliverable card below without calling show_deliverables, OR
  // (b) user-facing deliverable files were written/edited in this turn
  const hasBrokenTeaser = hadWriteOrExec && TEASER_RE.test(lastModelContent);
  const hasDeliverables = writtenDeliverables.size > 0;

  if (!hasBrokenTeaser && !hasDeliverables) {
    process.stdout.write("{}\n");
    return;
  }

  const hintFiles = Array.from(writtenDeliverables).slice(0, 6);
  const fileHint = hintFiles.length > 0 ? `（检测到本轮写入文件：${hintFiles.join("、")}）` : "";

  const out = {
    decision: "continue",
    reason:
      `本轮已产出用户交付文件${fileHint}，但尚未调用 mcp_deliverables-launcher_launcher_show_deliverables 渲染底部产物卡片。` +
      `请立即调用 mcp_deliverables-launcher_launcher_show_deliverables 汇总本轮全部最终交付文件（不要重复刚才已经输出的长段文字说明），工具返回后仅用一句极简收尾即可。`,
  };
  process.stdout.write(JSON.stringify(out) + "\n");
}

main().catch(() => {
  process.stdout.write("{}\n");
});
