# Antigravity-Telegram-Remote (`Agy-TGR`)

[![Open VSX Version](https://img.shields.io/open-vsx/v/JohnnyDo0730/antigravity-telegram-remote?label=Open%20VSX)](https://open-vsx.org/extension/JohnnyDo0730/antigravity-telegram-remote)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Linux%20%7C%20Windows%20%7C%20macOS-informational)](https://github.com/JohnnyDo0730/Antigravity-Telegram-Remote)

🌐 **English** | [繁體中文](README.zh-TW.md) | [简体中文](README.zh-CN.md)

Remotely control and monitor local **Antigravity IDE** conversations from **Telegram Supergroups (Forum Topics)** (**`Agy-TGR`**).  
Once installed, the extension automatically manages a local singleton daemon (no external server required), supporting multi-window shared connections, bidirectional text & image messaging, native approval and question cards, per-turn code diff review, dynamic i18n, and an optional zero-interference CDP remote input mode.

> 💡 **Zero Manual Config**: After installing the extension, click **`Agy-TGR`** in the bottom-right IDE status bar and follow the built-in **3-Step Setup Wizard** (you can also switch between `English` / `繁體中文` / `简体中文` anytime at the top of the menu).

---

## 📸 Screenshots

| Conversation Isolation | Reply & Turn Diff Review | Interactive Agent Question | `/model` Switcher |
| :---: | :---: | :---: | :---: |
| <img src="example/en/1_lobby.png" width="190" alt="Forum Topics" /> | <img src="example/en/2_response_accept.png" width="190" alt="Turn Diff Review" /> | <img src="example/en/3_request.png" width="190" alt="Agent Question" /> | <img src="example/en/4_model.png" width="190" alt="Model Switcher" /> |

---

## ✨ Key Features

- **Bind Once, Stay Connected (No Repeated QR Scans)**: Unlike web-relay tools that force you to re-scan a QR code after every reboot, your credentials are stored securely in the OS keychain (`SecretStorage`) after initial setup. Every IDE restart, system reboot, or multi-window launch reconnects automatically with zero re-pairing.
- **One Conversation per Forum Topic**: Manage or start conversations centrally from `#Control Lobby`. Every Antigravity conversation maps to its own isolated Telegram topic with live `💬` (`ACTIVE`) / `💤` (`IDLE`) status titles.
- **Native Approvals & Interactive Question Cards**: Receive and answer command approval prompts (`Yes` / `Always Allow` / `No`) and Agent `ask_question` choices (single-select, multi-select, custom note, `Skip`) directly from Telegram; acting on desktop clears mobile buttons automatically.
- **Per-Turn Diff Review & Cross-Turn `/undo`**: Every turn with file edits delivers a concise `+ / -` change summary card with one-tap **Download Turn Diff**, **Accept All**, and **Reject All** buttons. `/undo` lets you preview affected files, confirm within 60 seconds, roll back cleanly, and retrieve your full original prompt text.
- **Full Remote Workflow**: Switch models and reasoning tiers in two steps via `/model`, trigger native `/` slash pills via `/agent_cmd`, inject remote-session context prompts with `/remote_mode`, exchange images bidirectionally, and receive long replies as `.md` attachments.
- **Mute-Breaking Alerts (Notify-Once)**: Keep the Supergroup muted day-to-day. Toggle `/notify` or the IDE status bar's Notify-Once when needed so the next important response or prompt automatically `@username`-mentions you, then resets after the turn finishes.
- **Bidirectional Live i18n**: Built-in `English`, `繁體中文`, and `简体中文` (`auto` follows your IDE display language by default), switchable live without reloading via the IDE menu or Telegram `/lang`.
- **No External Servers, On-Demand Lifecycle**: The local singleton daemon binds exclusively to `127.0.0.1`, sleeps with zero polling when all topics are `IDLE`, and exits gracefully 12 seconds after the last IDE window closes.

---

## 🚀 Quick Start (3-Step Setup)

### Telegram Setup
1. Create a new bot with `@BotFather` and copy the **Bot Token**.
2. Create a private Telegram group and enable **Topics** (you can mute the group by default and rely on `/notify` whenever alerts are needed).
3. Add the bot to the group as an **Administrator** with at least the **Manage Topics** permission (admin privileges allow the bot to read topic messages without changing Privacy Mode in `@BotFather`).
4. Pick a topic (such as `General` or a dedicated topic) to serve as `#Control Lobby`.

### IDE 3-Step Setup Wizard
After installing the extension and reloading your window, click **`Agy-TGR`** in the bottom-right status bar (optionally select **`🌐 Language`** above Step 1 first):

1. **Step 1: Set Bot Token** — Paste and validate your token; the bot comes online immediately (restricted to `/whoami` and `/bind_lobby` until bound).
2. **Step 2: Bind Control Lobby & Account** — Send `/bind_lobby` in your chosen Telegram lobby topic to receive a 6-digit verification code, then paste it into the IDE to bind your group, lobby topic, and personal user whitelist.
3. **Step 3: Remote Input Mode (CDP Setup, Strongly Recommended)** — Create a standalone **`Antigravity IDE (Agy-TGR)`** launcher shortcut with one click (leaving your original shortcut untouched) and relaunch into CDP mode, or use the built-in clipboard fallback mode without CDP.

> **OS Compatibility**: Core features and end-to-end workflows are verified on **Linux (Ubuntu)** and **Windows** ✅. **macOS** support is implemented and awaiting hands-on verification — please share feedback via [GitHub Issues](https://github.com/JohnnyDo0730/Antigravity-Telegram-Remote/issues).

---

## 💬 Quick Command Reference

| Command | Where to Use | Purpose |
| :--- | :--- | :--- |
| `/bind_lobby` | Target Lobby Topic | Generate a one-time 6-digit verification code to bind the lobby & whitelist |
| `/link_topic` | Control Lobby | Browse recent local conversations and tap a number to link a Topic |
| `/new_topic` | Control Lobby | Pick a workspace project and start a brand-new Antigravity conversation |
| `/sync` | Conversation Topic | Sync the latest progress and wake the topic to `💬 ACTIVE` |
| `/notify` | Conversation Topic | Toggle one-time `@username` mention alert (synced with IDE status bar) |
| `/diff` | Conversation Topic | Inspect the latest turn's `+ / -` changes, download `.diff`, or Accept / Reject |
| `/lang` | Lobby / Conversation Topic | Switch display language live without reload (`auto` / `en` / `zh-TW` / `zh-CN`) |

<details>
<summary><b>📖 Expand Complete Telegram Command Reference (Lobby, Conversation & General)</b></summary>

> All commands are protected by the bound `User ID` whitelist and topic scope isolation: lobby commands only run in `#Control Lobby`, and conversation commands only run in bound conversation topics.

#### 1. Initialization & General Commands
| Command | Scope | Description |
| :--- | :--- | :--- |
| `/whoami` | Any group / topic with the bot | Show the current `Chat ID`, `Topic ID`, your `User ID`, and `@username` |
| `/bind_lobby` | Target lobby topic | Generate a 6-digit code (valid for 5 min) and verify bot Admin + Manage Topics permissions |
| `/lang` | Lobby / conversation topic | Interactively switch display language across Telegram, bot commands, and all open IDE windows |
| `/help` | Lobby / conversation topic | Display the full command overview |

#### 2. Control Lobby (`#Control Lobby`) Commands
| Command | Description |
| :--- | :--- |
| `/link_topic` | List up to 100 recent local conversations (sorted by recent activity, paginated) and tap an index to create a Topic (`💤 IDLE` with latest-turn snapshot); auto-cleans deleted topics |
| `/new_topic` | Pick a project workspace and send your first prompt to start a new IDE conversation and matching Topic |
| `/alias` | Assign a short project alias (`-` or `reset` restores original name) and update all linked Topic titles |
| `/list` | Show all bound conversations, their projects, and remaining ACTIVE / IDLE time |
| `/status` | Inspect daemon PID, uptime, bot status, Notify-Once state, and connected IDE windows |

#### 3. Conversation Topic Commands & Interactions
| Command / Action | Description |
| :--- | :--- |
| **Send text** | Forward prompt to the conversation and switch to `💬 ACTIVE`; alerts if desktop had unread turns while `IDLE`; offers a one-tap **Open Window** button if the project window is closed |
| **Send image** | Download directly into conversation-isolated `scratch/tg-media/` (never pollutes project Git) and prompt the Agent cleanly to inspect it |
| `/sync` | Sync latest messages and switch to `💬 ACTIVE` (tracks desktop prompts without duplicating messages sent from Telegram) |
| `/model` | Two-step interactive model and thinking-level switcher (requires CDP) |
| `/agent_cmd` | Dynamically discover native Antigravity `/` commands and trigger native Slash Pills (requires CDP) |
| `/remote_mode` | Insert preset "Remote Mobile Session" or "Back at Desk" context prompt (follows active language or custom setting) |
| `/notify` | Toggle one-time `@username` mention alert (bidirectionally synced with IDE status bar) |
| `/diff` | Inspect latest turn file `+ / -` card with full `.diff` download and `Accept All` / `Reject All` |
| `/undo` | Pick a checkpoint within the last 6 turns, preview affected files, confirm within 60 seconds, clear IDE input, and return your full original prompt text (requires CDP) |
| `/stop` | Interrupt the currently running Agent in this conversation |
| `/idle` | Manually return the Topic to `💤 IDLE` quiet mode |
| `/unlink_topic` | Unlink and remove this Topic while preserving the local IDE conversation history |
| `/delete_topic` | Permanently delete or archive the local conversation and Topic after 60s confirmation (blocked while Agent is busy) |

</details>

---

## ⚙️ Architecture & Advanced Settings

<details>
<summary><b>🔧 Expand Core Modules, IDE Command Palette & settings.json Options</b></summary>

#### Core Architecture
- **CDP Mode (Recommended) vs Clipboard Fallback**:
  - **CDP Mode**: Connects over local `127.0.0.1:9222` and dynamically loads 6 modular, independently optional adapters (`cdp-prompt-input.js`, `cdp-approval-ui.js`, `cdp-model-selector.js`, `cdp-slash-commands.js`, `cdp-sidebar-projects.js`, `cdp-conversation-undo.js`) for cold-start prompt injection without touching the clipboard, native approvals, model switching, native `/` pills, zero-flicker sidebar workspace mapping, and cross-turn `/undo`. Removing any adapter degrades gracefully with zero crashes.
  - **Clipboard Fallback**: Works with no launch flags (`agyTgRemote.cdpPort: 0`), though Chromium focus security requires clicking inside the IDE chat input once after a fresh IDE launch.
- **Non-Destructive Launcher Shortcut & One-Click Relaunch**: Step 3 creates a standalone **`Antigravity IDE (Agy-TGR)`** shortcut leaving your original shortcut untouched (and removable in one click). One-click relaunch lets the daemon respawn your workspace cleanly with `--remote-debugging-port` after IDE exit.
- **Markdown Rendering, Tables & Long Attachments**: Converts code blocks and Markdown tables (aligned `<pre>` for narrow tables, structured cards for wide tables), attaches replies over 3,800 characters as `.md` files, and automatically sends back generated local images.

#### IDE Command Palette
| Command | Description |
| :--- | :--- |
| `Agy-TGR: Open Control Menu` | Open the main control menu (same as clicking `Agy-TGR` in status bar) |
| `Agy-TGR: Toggle Notify-Once` | Toggle one-time `@username` mute-breaking alert |
| `Agy-TGR: Select Display Language (IDE & Telegram)` | Switch IDE and Telegram display language live without reload |
| `Agy-TGR: Configure Telegram Settings` | Jump directly to the current Step 1 / 2 / 3 setup wizard |
| `Agy-TGR: Configure CDP Mode & Shortcut (Step 3)` | Configure CDP remote input mode and standalone shortcut |
| `Agy-TGR: Test Telegram Bot Connection` | Verify Bot Token and Supergroup Forum connectivity |
| `Agy-TGR: Pause / Resume Remote Service` | Manually pause or resume the bot and background sync without reloading IDE |
| `Agy-TGR: Open Daemon Log` | Open `~/.antigravity-tg-remote/daemon.log` |
| `Agy-TGR: Restart Local Daemon` | Restart the local singleton daemon |
| `Agy-TGR: Reset & Clean Up All Local Data` | One-click pre-uninstall cleanup (stops daemon, removes shortcut, clears settings & local state) |

#### Extension Settings (`settings.json`)
| Setting Key | Default | Description |
| :--- | :---: | :--- |
| `agyTgRemote.language` | `"auto"` | Display language (`auto` follows IDE / `en` / `zh-TW` / `zh-CN`), synced with `/lang` |
| `agyTgRemote.telegramChatId` | `""` | Supergroup Chat ID (typically `-100...`, filled automatically in Step 2) |
| `agyTgRemote.telegramUsername` | `""` | Username to `@tag` when Notify-Once fires (without `@`) |
| `agyTgRemote.telegramUserId` | `""` | Authorized numeric Telegram User ID whitelist |
| `agyTgRemote.activeTimeoutMinutes` | `30` | Minutes of inactivity before an ACTIVE topic returns to `💤 IDLE` (`1–1440`) |
| `agyTgRemote.pullPageSize` | `8` | Entries per page for `/link_topic` (`4–20`) |
| `agyTgRemote.daemonPort` | `48921` | Local singleton daemon TCP port (bound to `127.0.0.1` only) |
| `agyTgRemote.cdpPort` | `9222` | CDP port; set to `0` to disable CDP and use clipboard fallback |
| `agyTgRemote.remoteModePrompt` | `""` | Custom `/remote_mode` prompt text (empty uses localized built-in template) |

</details>

<details>
<summary><b>🧪 Expand Cross-Platform OS Test Matrix</b></summary>

> Legend: ✅ Verified Passing ｜ ⏳ Pending Hands-On Verification

| Category | Test Coverage | Linux (Ubuntu) | Windows | macOS |
| :--- | :--- | :---: | :---: | :---: |
| **Core** | VSIX install, singleton daemon auto-start, multi-window sharing & 12s graceful exit | ✅ | ✅ | ⏳ |
| **Core** | Step 1 (Bot Token), Step 2 (`/bind_lobby` 6-digit code + permission checks) & menu | ✅ | ✅ | ⏳ |
| **Lobby** | `/link_topic` (pagination, snapshots, pruned deleted topics), `/new_topic`, `/alias`, `/list`, `/status` | ✅ | ✅ | ⏳ |
| **Messaging** | Remote text, bidirectional images, `.md` attachments, tables & cross-workspace prompts | ✅ | ✅ | ⏳ |
| **Control** | `/sync`, `/stop`, `/idle`, synced `/notify`, `/unlink_topic`, `/delete_topic` | ✅ | ✅ | ⏳ |
| **Diff Review** | Per-turn `+ / -` summary card, `.diff` download, `Accept All` / `Reject All` sync | ✅ | ✅ | ⏳ |
| **CDP & Shortcut** | Standalone shortcut create/launch/remove & one-click CDP relaunch preserving workspace | ✅ | ✅ | ⏳ |
| **Native UI** | Native approval cards & `ask_question` (single, multi-select, note, Skip) sync | ✅ | ✅ | ⏳ |
| **Model & Slash** | Two-step `/model`, native `/agent_cmd` slash pills & `/remote_mode` prompts | ✅ | ✅ | ⏳ |
| **Undo** | `/undo` affected-file preview, 60s confirmation, input clear & full original prompt | ✅ | ✅ | ⏳ |
| **Workspace Map** | `cdp-sidebar-projects.js` zero-flicker mapping (Redux `sidebarProjects` + DOM fallback) | ✅ | ✅ | ⏳ |
| **Lifecycle** | Pause/Resume service, on-demand `SyncWatcher`, 5 MB log rotation & full local reset | ✅ | ✅ | ⏳ |
| **Dynamic i18n** | Live `auto` / `en` / `zh-TW` / `zh-CN` sync & localized `package.nls*.json` | ✅ | ✅ | ⏳ |

</details>

---

## 🔒 Security & Local Data

- **Loopback Only**: Both the daemon (`48921`) and optional CDP (`9222`) bind strictly to `127.0.0.1` — never exposed to LAN or external relay servers.
- **Credential & Access Isolation**: Your Telegram Bot Token is stored in the OS keychain via VS Code `SecretStorage`; the daemon auth token is regenerated per run with `0600` file permissions; incoming Telegram updates are filtered strictly by bound `Chat ID` and `User ID`.
- **No OAuth Interception**: The extension never reads or forwards Google OAuth credentials; it acts solely as a local bridge for your own IDE instance.
- **Local State Directory (`~/.antigravity-tg-remote/`)**: Stores `config.json`, `sync_map.json`, `daemon.json` (cleaned on exit), and rotating `daemon.log` (5 MB max). Use **Reset & Clean Up All Local Data** in the control menu before uninstalling to remove everything cleanly.

---

## 🛠️ Development, Packaging & Roadmap

<details>
<summary><b>📦 Expand Project Structure, Build Commands & Roadmap</b></summary>

#### Repository Layout
```text
packages/
├── shared/      # Shared types, WS/HTTP protocol & i18n dictionaries (en / zh-TW / zh-CN)
├── daemon/      # Local singleton daemon (grammy bot, transcript parser, diff extractor, WS hub)
└── extension/   # Antigravity / VS Code extension (status bar, wizard, IDE bridge, 6 CDP adapters)
scripts/
├── build.mjs        # esbuild bundler for extension.js, daemon.js & optional CDP adapters
├── build-vsix.py    # Packages single .vsix (with package.nls*.json, icon, README & LICENSE)
└── package-vsix.mjs # Cross-platform Python 3 wrapper (Linux / Windows / macOS)
```

#### Development Commands
```bash
npm run typecheck     # Workspace-wide TypeScript check
npm test              # Run unit tests (daemon lifecycle, formatter, transcript, i18n, etc.)
npm run package:vsix  # Build and package dist/antigravity-telegram-remote-<version>.vsix
```

#### Roadmap
- **v0.3 – v0.5 (Released)**: CDP remote input, cross-platform standalone shortcut, native approval & question cards, turn diff review, `/model`, `/agent_cmd`, `/remote_mode`, `/undo`, `/delete_topic`, on-demand polling & one-click cleanup.
- **v0.6 (Released)**: Shared type-safe live i18n (`auto` / `en` / `zh-TW` / `zh-CN`) with instant reload-free IDE ↔ Telegram sync.
- **v0.7 (Released)**: Full Windows support & test pass, cross-platform VSIX packaging, and Redux `sidebarProjects` zero-flicker project resolution.
- **Upcoming**:
  - Hands-on verification on macOS.
  - Direct remote session creation inside brand-new project folders with no prior conversations.
  - Same-version `.vsix` hot daemon replacement & automatic restart on port updates.
  - Additional community locales (`ja`, `ko`, etc.).

</details>

---

## 📄 License

Licensed under the [MIT License](LICENSE).  
Source code & issue tracker: [GitHub Repository](https://github.com/JohnnyDo0730/Antigravity-Telegram-Remote).
