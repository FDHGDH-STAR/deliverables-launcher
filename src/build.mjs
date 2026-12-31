import * as esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
fs.mkdirSync(distDir, { recursive: true });

await esbuild.build({
  entryPoints: [path.join(__dirname, "server.mjs")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile: path.join(distDir, "server.mjs"),
  banner: {
    js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
});

await esbuild.build({
  entryPoints: [path.join(__dirname, "stop-guard.mjs")],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  outfile: path.join(distDir, "stop-guard.mjs"),
});

const uiResult = await esbuild.build({
  entryPoints: [path.join(__dirname, "ui", "app.ts")],
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "es2022",
  minify: true,
  write: false,
});

const bundledJs = uiResult.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Deliverables Launcher</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: transparent;
    color: var(--color-text-primary, #1e293b);
    font-family: var(--font-sans, "Microsoft YaHei UI", "PingFang SC", system-ui, -apple-system, sans-serif);
    font-size: 13px;
    line-height: 1.4;
    -webkit-font-smoothing: antialiased;
    overflow-x: hidden;
  }

  .shell {
    padding: 4px 2px 6px 2px;
  }

  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
    padding: 0 2px;
  }

  .topbar-left {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }

  .topbar-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary, #0f172a);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 1px 7px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    background: var(--color-background-tertiary, rgba(148, 163, 184, 0.16));
    color: var(--color-text-secondary, #64748b);
  }

  .text-btn {
    border: none;
    background: transparent;
    color: var(--color-text-secondary, #64748b);
    font-size: 12px;
    padding: 3px 8px;
    border-radius: 7px;
    cursor: pointer;
    transition: background 0.14s ease, color 0.14s ease;
  }
  .text-btn:hover {
    background: var(--color-background-tertiary, rgba(148, 163, 184, 0.16));
    color: var(--color-text-primary, #0f172a);
  }

  .summary-line {
    margin: -2px 2px 9px 2px;
    font-size: 12px;
    color: var(--color-text-secondary, #64748b);
  }

  .cards-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
    gap: 10px;
  }

  /* Fixed height card guarantees 0px layout shift when toggling the action dock */
  .file-card {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    height: 62px;
    padding: 0 12px;
    border-radius: 14px;
    background: var(--color-background-secondary, #f7f8fa);
    border: 1px solid var(--color-border-primary, rgba(15, 23, 42, 0.08));
    transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
  }

  .file-card:hover {
    border-color: var(--color-border-secondary, rgba(15, 23, 42, 0.16));
    box-shadow: 0 3px 10px rgba(15, 23, 42, 0.05);
  }

  .file-card.is-dock-open {
    background: var(--color-background-primary, #ffffff);
    border-color: var(--color-ring-primary, rgba(59, 130, 246, 0.42));
    box-shadow: 0 4px 14px rgba(15, 23, 42, 0.07);
    padding: 0 8px 0 10px;
    gap: 6px;
  }

  .file-card.is-missing {
    opacity: 0.62;
  }

  .file-card-body {
    display: flex;
    align-items: center;
    gap: 11px;
    min-width: 0;
    flex: 1;
    cursor: pointer;
    outline: none;
  }

  .icon-tile {
    width: 38px;
    height: 38px;
    flex-shrink: 0;
    border-radius: 10px;
    background: var(--color-background-primary, #ffffff);
    border: 1px solid var(--color-border-primary, rgba(15, 23, 42, 0.06));
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  }

  .file-text {
    min-width: 0;
    flex: 1;
  }

  .file-name {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary, #0f172a);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .file-sub {
    margin-top: 2px;
    font-size: 11.5px;
    color: var(--color-text-secondary, #64748b);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .split-btn {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    height: 30px;
    border-radius: 9px;
    background: var(--color-background-primary, #ffffff);
    border: 1px solid var(--color-border-primary, rgba(15, 23, 42, 0.12));
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    overflow: hidden;
  }

  .split-main, .split-more {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    border: none;
    background: transparent;
    color: var(--color-text-primary, #334155);
    cursor: pointer;
    transition: background 0.13s ease;
  }

  .split-main { width: 32px; padding: 0 4px; }
  .split-more { width: 22px; padding: 0 2px; color: var(--color-text-secondary, #64748b); }

  .split-main:hover:not(:disabled),
  .split-more:hover:not(:disabled) {
    background: var(--color-background-tertiary, rgba(148, 163, 184, 0.16));
  }

  .split-main:disabled { opacity: 0.38; cursor: not-allowed; }

  .split-divider {
    width: 1px;
    height: 16px;
    background: var(--color-border-primary, rgba(15, 23, 42, 0.1));
  }

  /* Zero-layout-shift in-card horizontal action dock */
  .dock-bar {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 1;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
    animation: dockIn 0.14s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .dock-bar::-webkit-scrollbar { display: none; }

  @keyframes dockIn {
    from { opacity: 0; transform: translateX(6px); }
    to { opacity: 1; transform: translateX(0); }
  }

  .dock-btn {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-width: 48px;
    height: 46px;
    padding: 4px 6px;
    border: none;
    border-radius: 9px;
    background: transparent;
    color: var(--color-text-primary, #334155);
    font-family: inherit;
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.13s ease, color 0.13s ease;
  }

  .dock-btn:hover:not(:disabled) {
    background: var(--color-background-tertiary, rgba(148, 163, 184, 0.16));
  }

  .dock-btn.dock-primary {
    background: var(--color-background-secondary, rgba(59, 130, 246, 0.08));
    color: var(--color-text-primary, #0f172a);
    font-weight: 600;
  }

  .dock-btn:disabled { opacity: 0.38; cursor: not-allowed; }

  .dock-ico {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 16px;
  }

  .dock-lbl {
    font-size: 10.5px;
    line-height: 1.1;
    white-space: nowrap;
  }

  .dock-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    flex-shrink: 0;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--color-text-secondary, #64748b);
    cursor: pointer;
    transition: background 0.13s ease, color 0.13s ease;
  }

  .dock-close:hover {
    background: var(--color-background-tertiary, rgba(148, 163, 184, 0.18));
    color: var(--color-text-primary, #0f172a);
  }

  .runs-stack {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .run-group {
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .run-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 2px;
  }

  .run-title {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--color-text-primary, #1e293b);
  }

  .run-time {
    font-size: 11px;
    color: var(--color-text-secondary, #94a3b8);
  }

  .run-summary {
    font-size: 11.5px;
    color: var(--color-text-secondary, #64748b);
    padding: 0 2px;
    margin-top: -3px;
  }

  .empty {
    padding: 16px 14px;
    text-align: center;
    border-radius: 12px;
    background: var(--color-background-secondary, #f7f8fa);
    color: var(--color-text-secondary, #64748b);
    font-size: 12.5px;
  }

  .toast {
    position: fixed;
    left: 50%;
    bottom: 8px;
    max-width: calc(100% - 20px);
    transform: translateX(-50%) translateY(6px);
    padding: 5px 13px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 500;
    background: var(--color-background-inverse, #0f172a);
    color: var(--color-text-inverse, #ffffff);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.15s ease, transform 0.15s ease;
    z-index: 200;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .toast.toast-error {
    background: var(--color-background-danger, #dc2626);
    color: #ffffff;
  }

  .toast.show {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
</style>
</head>
<body>
  <div id="root"></div>
  <div id="toast" class="toast" role="status" aria-live="polite"></div>
  <script>${bundledJs}</script>
</body>
</html>
`;

fs.writeFileSync(path.join(distDir, "app.html"), html, "utf8");
console.log("Built v1.1.0 dist/server.mjs and dist/app.html successfully.");
