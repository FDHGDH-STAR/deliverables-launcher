# Deliverables Launcher · Antigravity 任务产物汇总与默认软件打开插件

一个适用于 **Google Antigravity 2.0 桌面端** 的原生 MCP App 插件：在每次生成、修改或导出交付文件（如 PPT、Word、Excel、PDF、图片、压缩包、脚本等）的任务结束后，自动在对话**最底部**渲染一张交互式**产物汇总卡片**，一键用本机默认软件直接打开。

## 核心特性

- **一键默认软件打开**：直接点击 PPT / Word / Excel / PDF 卡片主体或右侧分体按钮左半边，立即调用系统默认软件（如 WPS Office、PowerPoint、PDF 阅读器等）打开，无需绕道侧边栏预览。
- **零位移展开操作栏**：点击卡片右侧 `⌄` 在原地平滑切换操作栏（不挤动页面下方文字），支持：
  - 默认软件打开
  - 打开方式（Windows 系统原生「选择应用」浮窗）
  - 在资源管理器 / 访达中定位文件
  - 在 Antigravity 右侧边栏预览
  - 添加到当前对话框
  - 一键复制完整路径
- **防漏显 Stop Hook 兜底（v1.1.1 新增）**：当任务产出交付文件但模型因正文较长漏发卡片调用时，生命周期 `Stop` Hook 会自动拦截并补出底部产物卡片，杜绝“写了下方可打开却没有卡片”的情况。
- **侧边栏「产物中心」**：点击 Antigravity 右侧边栏 `+` 菜单可随时回看和打开最近 40 次任务的历史产物。
- **开箱即用**：仓库与 Release 包内均已包含打包好的单文件服务端、前端 UI 与 Hook，**无需另装 Node.js 或任何外部依赖**（直接复用 Antigravity 内置 Node 运行时）。

---

## 安装方法

### 方式一：下载便携安装包（推荐）

前往 [**Releases 页面**](https://github.com/FDHGDH-STAR/deliverables-launcher/releases/latest) 下载 `deliverables-launcher-v1.1.1.zip` 并**全部解压**：

- **Windows**：双击解压目录内的 `install_windows.bat` 即可一键安装。
- **macOS / Linux**：终端进入解压目录运行：
  ```bash
  bash install_mac_linux.sh
  ```

### 方式二：通过 Git 直接克隆安装

直接克隆到 Antigravity 插件目录即可生效：

```bash
git clone https://github.com/FDHGDH-STAR/deliverables-launcher.git ~/.gemini/config/plugins/deliverables-launcher
```

> **macOS / Linux 用户注意**：若采用方式二直接 `git clone`，请将 `hooks.json` 中的 `command` 改为 `"node dist/stop-guard.mjs"`（使用方式一的 `install_mac_linux.sh` 会自动完成此适配）。

安装完成后回到 Antigravity 发起新对话即可生效，也可在左侧 **Customizations（自定义）→ Plugins** 中随时开关或卸载。

---

## 目录结构

```text
deliverables-launcher/
├── plugin.json         # 插件元数据（名称、版本、示例提示词）
├── mcp_config.json     # MCP Server 注册（show_deliverables / recent_deliverables）
├── hooks.json          # 防漏显 Stop 生命周期 Hook
├── rules/
│   └── AGENTS.md       # 引导 Agent 规范调用与卡片置底的规则
├── src/                # TypeScript / ESM 源码（server、stop-guard、UI 与构建脚本）
└── dist/               # 预编译单文件运行产物（server.mjs、stop-guard.mjs、app.html）
```

## 从源码重新构建

如需二次开发或修改前端卡片样式，安装依赖后运行构建脚本即可重新生成 `dist/`：

```bash
pnpm install
pnpm run build
```

## 问题反馈与联系

使用过程中如遇到 Bug、有功能建议或使用疑问，欢迎通过以下方式联系：

- **GitHub Issues**：在 [Issues 页面](https://github.com/FDHGDH-STAR/deliverables-launcher/issues) 提交反馈
- **反馈邮箱**：`1077470741@qq.com` / `thyshy795@gmail.com`

## 赞赏支持

如果这个小工具帮到了你，欢迎请作者喝杯咖啡，感谢支持！

<p align="left">
  <img src="docs/wechat-donate.jpg" alt="微信赞赏码" width="240" />
</p>

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
