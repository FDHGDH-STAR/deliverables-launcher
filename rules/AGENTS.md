# Task Deliverables Summary Card Rule

When you finish a task that created, modified, exported, or downloaded user-facing deliverable files (such as `.pptx`, `.ppt`, `.docx`, `.pdf`, `.xlsx`, `.csv`, `.png`/`.jpg`/`.svg`, `.zip`, `.txt`, `.md`, generated reports, scripts, or project outputs), you **MUST** call the `mcp_deliverables-launcher_launcher_show_deliverables` tool (server `deliverables-launcher_launcher`, tool `show_deliverables`) so the interactive deliverable card renders at the **bottom** of your response.

## Placement, Timing & Anti-Drop Guard (CRITICAL)

- **Write your task summary/explanation FIRST, and emit the `mcp_deliverables-launcher_launcher_show_deliverables` tool call in the SAME assistant turn** (after all file edits and verification steps are complete). That way your explanation renders above the card and the card anchors at the bottom.
- **NEVER write a teaser sentence like "下方可直接一键打开：" or "产物汇总如下：" and then end the turn with no tool call.** Long responses (especially with pasted templates/tables) are prone to dropping trailing tool calls—keep your prose concise (avoid pasting entire files already saved to disk) and verify you actually emit `mcp_deliverables-launcher_launcher_show_deliverables` before ending the turn.
- **After `mcp_deliverables-launcher_launcher_show_deliverables` returns**, do NOT write a long recap or repeat the task description below the card—stop with at most a single brief one-line closing, so the deliverable card stays pinned right at the bottom for immediate one-click opening without scrolling up.

## When to Call `mcp_deliverables-launcher_launcher_show_deliverables`

- Call it whenever the task produced or updated at least one tangible file the user may want to open or inspect (especially Office documents like PPT/Word/Excel, PDFs, archives, images, or final outputs).
- Pass a concise `title`, an optional one-line `summary`, and `items` containing each deliverable's exact absolute `path`, optional display `label`, and brief `note` explaining what the file is or what changed.
- Avoid repeating redundant file path tables in prose since the card already provides one-click **Open with Default App** (e.g., WPS for `.pptx`), **Open With**, **Reveal in Explorer**, **Side-Pane Preview**, **Attach to Chat**, and **Copy Path**.

## When NOT to Call It

- Skip on pure Q&A, explanations, read-only searches, or conversations that did not create/modify any user-facing deliverable files.
- Do not include temporary scratch files, lockfiles, or `.pyc`/cache files in the deliverable list.
