# Antigravity-Telegram-Remote (`Agy-TGR`)

[![Open VSX Version](https://img.shields.io/open-vsx/v/JohnnyDo0730/antigravity-telegram-remote?label=Open%20VSX)](https://open-vsx.org/extension/JohnnyDo0730/antigravity-telegram-remote)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Linux%20%7C%20Windows%20%7C%20macOS-informational)](https://github.com/JohnnyDo0730/Antigravity-Telegram-Remote)

🌐 [English](README.md) | [繁體中文](README.zh-TW.md) | **简体中文**

通过 **Telegram Supergroup（Forum Topics）** 远程操作与监控本地 **Antigravity IDE** 对话的扩展插件（简称 **`Agy-TGR`**）。  
安装后由扩展自动维护本地单例 Daemon（无需外部服务器），支持多开窗口共享连接、双向图文对话、原生权限审批与提问卡片、本轮代码 Diff 审核、动态多语言，以及可选的无干扰 CDP 远程输入模式。

> 💡 **免手动改配置文件**：安装扩展后，直接点击 IDE 右下角状态栏的 **`Agy-TGR`**，跟随内置 **3 步骤向导**即可完成设置（也支持在菜单最上方随时切换 `English` / `繁體中文` / `简体中文`）。

---

## 📸 功能界面预览

| 对话隔离与状态 | 回复与本轮 Diff 审核 | Agent 交互提问卡 | `/model` 模型切换 |
| :---: | :---: | :---: | :---: |
| <img src="example/zh-TW/1_lobby.png" width="190" alt="Forum Topics" /> | <img src="example/zh-TW/2_response_accept.png" width="190" alt="Turn Diff Review" /> | <img src="example/zh-TW/3_request.png" width="190" alt="Agent Question" /> | <img src="example/zh-TW/4_model.png" width="190" alt="Model Switcher" /> |

---

## ✨ 核心特色

- **一次绑定、长效免重连（告别每次扫 QR Code）**：不同于通过网页中继或每次开机都要重新扫码配对的工具，完成初次绑定后，凭据安全存放在系统密钥环中；之后每次重开 IDE、重启电脑或多开窗口均自动无感连接，零重复配对成本。
- **一对话一 Topic（Forum Topics 隔离）**：在 `#Control Lobby` 控制大厅集中关联或新建对话，每个 Antigravity 对话独立对应一个 Topic，标题自动以 `💬`（ACTIVE）／`💤`（IDLE）呈现同步状态。
- **原生权限审批与交互提问同步**：远程实时接收命令授权确认卡（Yes / Always Allow / No）与 Agent 选择题（单选、多选、附说明输入、Skip）；电脑端点击后手机端按钮自动同步清除。
- **精准本轮 Diff 审核与跨轮 `/undo`**：每轮修改文件自动推送精简 `+ / -` 摘要卡，附带“下载完整 `.diff` 文件”与一键 `Accept All` / `Reject All`；并支持 `/undo` 预览受影响文件后安全回退并返回完整原文。
- **完整远程操控体验**：支持 `/model` 两阶段切换模型与思考强度、`/agent_cmd` 触发原生 `/` 斜杠指令、`/remote_mode` 远程情景提示词、图片双向收发与长文自动转 `.md` 附件。
- **静音穿透通知（Notify-Once）**：平时群组可设为静音免打扰；开启 `/notify` 或 IDE 状态栏 Notify-Once 后，下次重要交互或回复将自动 `@username` 穿透静音提醒，本轮完成后自动复位。
- **双向实时动态多语言（i18n）**：内置 `English`、`繁體中文`、`简体中文`，默认 `auto` 自动跟随 IDE 语言，也可在 IDE 控制菜单或 Telegram `/lang` 免重载双向实时切换。
- **零外部服务器、随开随用**：本地单例 Daemon 仅监听 `127.0.0.1`，全 IDLE 自动休眠零轮询唤醒，所有 IDE 窗口关闭后 12 秒自动优雅退出。

---

## 🚀 快速开始（3 步骤完成设置）

### 事前准备（Telegram 端）
1. 向 `@BotFather` 创建新 Bot 并获取 **Bot Token**。
2. 创建私人 Telegram 群组 → 开启 **Topics（话题／讨论区）**（建议顺便将群组静音，需要提醒时再用 `/notify`）。
3. 将 Bot 加入群组并设为 **管理员（Administrator）**，至少勾选 **Manage Topics（管理话题）** 权限（管理员权限会自动允许 Bot 读取话题内普通消息，无需额外到 `@BotFather` 调整 Privacy Mode）。
4. 选择要作为 `#Control Lobby`（控制大厅）的话题（如 General 或专用话题）。

### IDE 端 3 步骤向导
安装扩展并重载窗口后，点击右下角状态栏 **`Agy-TGR`** 打开控制菜单（如需切换语言，可先点击 Step 1 上方的 **`🌐 Language / 语言设置`**）：

1. **Step 1：设置 Bot Token** — 粘贴 Token 验证后 Bot 立即上线（此时仅开放 `/whoami` 与 `/bind_lobby`）。
2. **Step 2：绑定控制大厅与账号** — 在 Telegram 大厅发送 `/bind_lobby` 获取 6 位验证码，回 IDE 粘贴即可自动完成群组、大厅 Topic 与个人白名单绑定。
3. **Step 3：远程输入模式（CDP 设置，强烈推荐）** — 可一键创建独立快捷方式 **`Antigravity IDE (Agy-TGR)`**（不改动原版快捷方式）并立即以 CDP 模式重启 IDE；也支持不启用 CDP 的内置剪贴板降级模式。

> **系统兼容性提示**：核心功能与完整流程均已在 **Linux (Ubuntu)** 与 **Windows** 实测通过 ✅；**macOS** 支持已实现并待实机验证，欢迎通过 [GitHub Issues](https://github.com/JohnnyDo0730/Antigravity-Telegram-Remote/issues) 反馈测试结果。

---

## 💬 常用指令速查

| 指令 | 使用位置 | 用途 |
| :--- | :--- | :--- |
| `/bind_lobby` | 欲绑定的大厅 Topic | 生成一次性 6 位验证码，完成控制大厅与白名单绑定 |
| `/link_topic` | 控制大厅 | 列出本地已有对话并点击编号建立对应 Topic |
| `/new_topic` | 控制大厅 | 选择项目直接从手机开启全新 Antigravity 对话 |
| `/sync` | 对话 Topic | 同步最新进度并唤醒为 `💬 ACTIVE` |
| `/notify` | 对话 Topic | 切换单次强制 `@username` 穿透静音提醒（与 IDE 状态栏同步） |
| `/diff` | 对话 Topic | 查看本轮文件 `+ / -` 变更，下载 `.diff` 或一键 Accept / Reject |
| `/lang` | 大厅 / 对话 Topic | 免重载双向切换显示语言（`auto` / `en` / `zh-TW` / `zh-CN`） |

<details>
<summary><b>📖 点击展开完整 Telegram 指令一览表（大厅、对话与通用设置）</b></summary>

> 所有指令均受授权白名单（绑定的 `User ID`）与作用域隔离保护；大厅指令仅能在控制大厅执行，对话指令仅能在已绑定的对话 Topic 执行。

#### 1. 初始化与通用设置
| 指令 | 可用位置 | 功能说明 |
| :--- | :--- | :--- |
| `/whoami` | 任意已加入群组 / Topic | 查询当前群组 `Chat ID`、`Topic ID`、个人 `User ID` 与 `@username` |
| `/bind_lobby` | 欲设为控制大厅的 Topic | 生成 6 位验证码（5 分钟有效），并自动检查 Bot 管理员与 Manage Topics 权限 |
| `/lang` | 大厅 / 对话 Topic | 交互切换显示语言，立即同步至 Telegram、指令菜单与所有已连接 IDE 窗口 |
| `/help` | 大厅 / 对话 Topic | 显示完整指令一览说明 |

#### 2. 控制大厅（`#Control Lobby`）专属指令
| 指令 | 功能说明 |
| :--- | :--- |
| `/link_topic` | 列出最近 100 条本地对话（按最近交互排序、支持分页），点击编号创建 Topic（默认 `💤 IDLE` 并自动带入最新 1 轮快照），自动清理已手动删除的 Topic |
| `/new_topic` | 交互选择项目并输入第一条提示词，立即在 IDE 创建新对话并开好对应 Topic |
| `/alias` | 交互为项目设置简短别名（输入 `-` 或 `reset` 恢复原名），同步更新所有已绑定 Topic 标题 |
| `/list` | 查看所有已绑定对话、所属项目与 ACTIVE / IDLE 剩余时间 |
| `/status` | 查看本地 Daemon PID、运行时间、Bot 状态、Notify-Once 与已连接 IDE 窗口列表 |

#### 3. 对话 Topic 专属指令与交互
| 指令 / 操作 | 功能说明 |
| :--- | :--- |
| **直接发送文字** | 转发至该对话并进入 `💬 ACTIVE`；从 IDLE 唤醒时若电脑端有新对话会提示未读轮数；若目标项目窗口未打开，提供一键打开新窗口按钮 |
| **直接发送图片** | 自动下载至对话专属 `scratch/tg-media/`（不污染项目 Git），并以标准分隔格式指示 Agent 查看分析 |
| `/sync` | 同步最新对话并进入 `💬 ACTIVE`（自动同步电脑端输入且不重复回显手机端消息） |
| `/model` | 两阶段交互切换模型与思考强度（需启用 CDP） |
| `/agent_cmd` | 动态读取 Antigravity 原生 `/` 指令并触发原生指令标签（Slash Pill；需启用 CDP） |
| `/remote_mode` | 插入“远程手机操作模式”或“已回到电脑前”情景提示词（随语言自动切换，也可自定义） |
| `/notify` | 切换单次强制提醒（与 IDE 状态栏双向实时同步） |
| `/diff` | 查看最近一轮文件 `+ / -` 改动卡片，支持下载 `.diff` 与 `Accept All` / `Reject All` |
| `/undo` | 选择最近 6 轮内的对话 Checkpoint，先预览受影响文件并经 60 秒二次确认后还原，自动清空 IDE 输入框并返回完整可复制原文（需启用 CDP） |
| `/stop` | 中断该对话运行中的 Agent |
| `/idle` | 手动切回 `💤 IDLE` 静默模式 |
| `/unlink_topic` | 解绑并删除本 Topic（保留本地对话记录） |
| `/delete_topic` | 经 60 秒二次确认后永久删除或归档本地对话与此 Topic（Agent 运行中自动保护） |

</details>

---

## ⚙️ 核心机制与进阶设置

<details>
<summary><b>🔧 点击展开核心运行原理、IDE 命令面板与 settings.json 参数</b></summary>

#### 核心模块说明
- **CDP 模式（推荐）vs 剪贴板备用模式**：
  - **CDP 模式**：通过本地 `127.0.0.1:9222` 动态加载 6 个彼此独立可抽离的可选模块（`cdp-prompt-input.js`、`cdp-approval-ui.js`、`cdp-model-selector.js`、`cdp-slash-commands.js`、`cdp-sidebar-projects.js`、`cdp-conversation-undo.js`），支持冷启动自动输入、不碰剪贴板、原生权限审批、模型切换、原生 `/` 指令、零闪烁侧边栏项目映射与跨轮 `/undo`；移除任一模块均不报错并自动降级。
  - **剪贴板模式**：免任何启动参数（将 `agyTgRemote.cdpPort` 设为 `0`），但受限于 Chromium 安全机制，IDE 重启后需先手动点击过对话输入框一次。
- **非破坏性独立快捷方式与一键重启**：Step 3 创建独立的 **`Antigravity IDE (Agy-TGR)`** 快捷方式，不改动原版快捷方式且可一键移除；一键重启由 Daemon 在 IDE 正常退出后自动带入 `--remote-debugging-port` 重开原工作区。
- **Markdown 渲染、表格转换与长文附件**：自动转换代码块与 Markdown 表格（窄表对齐 `<pre>`／宽表结构化卡片）；单条回复超过 3,800 字自动附送完整 `.md` 文件，并自动回传回复中生成的本地图片。

#### IDE 命令面板（Command Palette）
| 命令名称 | 说明 |
| :--- | :--- |
| `Agy-TGR: Open Control Menu` | 打开主控制菜单（同点击右下角 `Agy-TGR`） |
| `Agy-TGR: Toggle Notify-Once` | 切换单次 `@username` 穿透静音通知 |
| `Agy-TGR: Select Display Language (IDE & Telegram)` | 快速切换 IDE 与 Telegram 显示语言（免重载生效） |
| `Agy-TGR: Configure Telegram Settings` | 按设置进度自动引导至 Step 1 / 2 / 3 向导 |
| `Agy-TGR: Configure CDP Mode & Shortcut (Step 3)` | 打开 CDP 远程输入模式与独立快捷方式设置 |
| `Agy-TGR: Test Telegram Bot Connection` | 测试 Bot Token 与 Supergroup Forum 连接状态 |
| `Agy-TGR: Pause / Resume Remote Service` | 免重载 IDE 手动暂停／恢复 Bot 与后台同步 |
| `Agy-TGR: Open Daemon Log` | 打开 `~/.antigravity-tg-remote/daemon.log` 查看日志 |
| `Agy-TGR: Restart Local Daemon` | 重启本地单例 Daemon |
| `Agy-TGR: Reset & Clean Up All Local Data` | 卸载前一键清理（停止 Daemon、移除快捷方式、清除设置与数据目录） |

#### 扩展设置（`settings.json`）
| 设置键 | 默认值 | 说明 |
| :--- | :---: | :--- |
| `agyTgRemote.language` | `"auto"` | 显示语言（`auto` 跟随 IDE / `en` / `zh-TW` / `zh-CN`），与 Telegram `/lang` 双向实时同步 |
| `agyTgRemote.telegramChatId` | `""` | Supergroup Chat ID（通常为 `-100` 开头，Step 2 自动填入） |
| `agyTgRemote.telegramUsername` | `""` | Notify-Once 触发时要 `@tag` 的用户名（不含 `@`） |
| `agyTgRemote.telegramUserId` | `""` | 授权白名单使用的数字 User ID |
| `agyTgRemote.activeTimeoutMinutes` | `30` | Topic 无交互后自动切回 `💤 IDLE` 的分钟数（`1–1440`） |
| `agyTgRemote.pullPageSize` | `8` | `/link_topic` 每页显示条数（`4–20`） |
| `agyTgRemote.daemonPort` | `48921` | 本地单例 Daemon 监听端口（仅绑定 `127.0.0.1`） |
| `agyTgRemote.cdpPort` | `9222` | CDP 连接端口；设为 `0` 可停用 CDP 并改用剪贴板模式 |
| `agyTgRemote.remoteModePrompt` | `""` | `/remote_mode` 自定义远程提示词（留空则按当前语言使用内置模板） |

</details>

<details>
<summary><b>🧪 点击展开跨平台测试通过记录（OS Test Matrix）</b></summary>

> 图例：✅ 已验证通过 ｜ ⏳ 待实机测试

| 类别 | 测试项目 | Linux (Ubuntu) | Windows | macOS |
| :--- | :--- | :---: | :---: | :---: |
| **核心基础** | VSIX 安装、单例 Daemon 自动启动、多窗口共享与 12 秒优雅退出 | ✅ | ✅ | ⏳ |
| **核心基础** | Step 1（Bot Token）、Step 2（`/bind_lobby` 6 位码＋权限检查）与控制菜单 | ✅ | ✅ | ⏳ |
| **大厅管理** | `/link_topic`（分页、快照、自动清理已删 Topic）、`/new_topic`、`/alias`、`/list`、`/status` | ✅ | ✅ | ⏳ |
| **对话交互** | 远程文字、图片双向收发、长文 `.md` 附件、Markdown 表格转换与跨 Workspace 提醒 | ✅ | ✅ | ⏳ |
| **对话控制** | `/sync`、`/stop`、`/idle`、`/notify` 双向同步、`/unlink_topic`、`/delete_topic` | ✅ | ✅ | ⏳ |
| **改动审核** | 本轮文件 `+ / -` 摘要卡、下载 `.diff`、`Accept All` / `Reject All` 与本地同步 | ✅ | ✅ | ⏳ |
| **CDP 与快捷方式** | 独立快捷方式创建／启动／移除与一键以 CDP 模式重启 IDE（保留工作区） | ✅ | ✅ | ⏳ |
| **原生交互** | 原生权限确认卡与 `ask_question`（单选／多选／附说明／Skip）远程同步 | ✅ | ✅ | ⏳ |
| **模型与指令** | `/model` 两阶段切换、`/agent_cmd` 原生指令标签、`/remote_mode` 提示词 | ✅ | ✅ | ⏳ |
| **跨轮还原** | `/undo` 预览受影响文件、60 秒二次确认、清空输入框并返回完整可复制原文 | ✅ | ✅ | ⏳ |
| **项目对照** | `cdp-sidebar-projects.js` 零闪烁读取项目映射（Redux `sidebarProjects`＋DOM 降级） | ✅ | ✅ | ⏳ |
| **生命周期** | 暂停／恢复服务、按需唤醒 `SyncWatcher`、`daemon.log` 5 MB 轮替与卸载前彻底清理 | ✅ | ✅ | ⏳ |
| **动态多语言** | `auto` / `en` / `zh-TW` / `zh-CN` 双向实时同步与 `package.nls*.json` | ✅ | ✅ | ⏳ |

</details>

---

## 🔒 安全性与本地数据位置

- **仅限本地接口**：Daemon（`48921`）与可选 CDP（`9222`）均仅绑定 `127.0.0.1`，不对局域网或外网开放，不经过任何第三方中继服务器。
- **凭据与授权隔离**：Telegram Bot Token 存放在操作系统密钥环（VS Code `SecretStorage`）；Daemon 通信密钥在每次启动时动态生成并以 `0600` 权限存储；Telegram 端严格校验群组 `Chat ID` 与绑定的个人 `User ID` 白名单。
- **不拦截账号凭据**：不读取或转发任何 Google OAuth 凭据，仅作为单一用户本地 IDE 的远程操作桥接。
- **本地状态目录（`~/.antigravity-tg-remote/`）**：存放 `config.json`、`sync_map.json`、`daemon.json`（退出自动清除）与 `daemon.log`（5 MB 自动轮替）。卸载前可在控制菜单点击“**重置并清理所有本地数据**”一键清除所有设置、快捷方式与目录。

---

## 🛠️ 开发、打包与 Roadmap

<details>
<summary><b>📦 点击展开项目结构、构建指令与版本蓝图（Roadmap）</b></summary>

#### 项目结构
```text
packages/
├── shared/      # 共享类型、WS/HTTP 协议与多语言字典（en / zh-TW / zh-CN）
├── daemon/      # 本地单例 Daemon（grammy Bot、Transcript 解析、Diff 提取、WS Hub）
└── extension/   # Antigravity / VS Code 扩展（Status Bar、设置向导、IDE Bridge、6 个可选 CDP 模块）
scripts/
├── build.mjs        # esbuild 打包 extension.js、daemon.js 与可选 CDP 模块
├── build-vsix.py    # 封装单一 .vsix（含 package.nls*.json、icon、README 与 LICENSE）
└── package-vsix.mjs # 跨平台调用 Python 3 执行打包（Linux / Windows / macOS）
```

#### 常用开发指令
```bash
npm run typecheck     # 全项目 TypeScript 类型检查
npm test              # 运行单元测试（Daemon 生命周期、Formatter、Transcript、i18n 等）
npm run package:vsix  # 编译并输出 dist/antigravity-telegram-remote-<version>.vsix
```

#### 版本蓝图（Roadmap）
- **v0.3 – v0.5（已完成）**：CDP 远程输入、跨平台独立快捷方式、原生权限审批与提问同步、本轮 Diff 审核、`/model`、`/agent_cmd`、`/remote_mode`、`/undo`、`/delete_topic`、按需轮询与一键清理。
- **v0.6（已完成）**：共享类型安全动态多语言（`auto` / `en` / `zh-TW` / `zh-CN`）与 IDE ↔ Telegram 双向免重载实时同步。
- **v0.7（已完成）**：Windows 完整适配与全套实测通过、跨平台打包脚本，以及新版 Antigravity Redux `sidebarProjects` 零闪烁项目映射。
- **后续规划**：
  - macOS 实机完整验证。
  - 支持在尚未建立过对话的新项目文件夹中直接从远程开启初始对话。
  - 同版本号重装 `.vsix` 自动热替换 Daemon 与 Port 变更自动重启。
  - 按需持续扩充更多语言（如 `ja`、`ko` 等）。

</details>

---

## 📄 License

本项目采用 [MIT License](LICENSE) 授权。  
源码与问题反馈请见 [GitHub Repository](https://github.com/JohnnyDo0730/Antigravity-Telegram-Remote)。
