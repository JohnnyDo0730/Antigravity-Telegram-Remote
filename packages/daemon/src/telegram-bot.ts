import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Bot, InlineKeyboard, InputFile, type ApiClientOptions, type Context } from 'grammy';
import type {
  ConfirmBindResult,
  ConversationRecord,
  DaemonStatusSnapshot,
  InteractionRespondResult,
  InteractionResponseAction,
  ModelListResult,
  ModelMenuItem,
  ModelSelectResult,
  PendingInteractionCard,
  PendingLobbyBindInfo,
  SidebarProjectsResult,
  SlashCommandItem,
  SlashCommandListResult,
  TopicBinding,
  UndoCheckpointItem,
  UndoExecuteResult,
  UndoListResult,
  UndoPreviewResult
} from '@agy-tg/shared';
import {
  TELEGRAM_SAFE_HTML_LIMIT,
  buildMentionHtml,
  buildTopicTitle,
  escapeHtml,
  extractLocalImagePaths,
  markdownToTelegramHtml
} from './formatter.js';
import type { DaemonLogger } from './logger.js';
import type { StateManager } from './state.js';
import {
  discoverEditorWorkspaces,
  extractLatestTurnChanges,
  extractWorkspaceVotesFromTranscript,
  getBrainDir,
  inferWorkspaceFromTranscript,
  readTranscriptEvents,
  readTranscriptTurns,
  resolveWorkspaceForProjectName,
  type TranscriptTurn,
  type TurnChangesSummary
} from './transcript.js';
import type { WindowRegistry } from './window-registry.js';

interface PendingAddState {
  threadId?: number;
  projectId?: string;
  workspacePath?: string;
  projectName: string;
  originalProjectName?: string;
  createdAt: number;
}

interface PendingAliasState {
  threadId?: number;
  projectId?: string;
  workspacePath?: string;
  originalName: string;
  currentDisplayName: string;
  createdAt: number;
}

interface KnownProjectItem {
  projectId?: string;
  workspacePath?: string;
  originalName: string;
  projectName: string;
  alias?: string;
}

interface InteractionCardEntry {
  cardKey: string;
  topicId: number;
  conversationId: string;
  card: PendingInteractionCard;
  messageId?: number;
  selectedIndices: number[];
  resolved: boolean;
  resolvedLabel?: string;
  createdAt: number;
}

interface PendingWriteInState {
  cardKey: string;
  optionIndex: number;
  badge: string;
  label: string;
  createdAt: number;
}

interface DeleteConfirmEntry {
  key: string;
  topicId: number;
  conversationId: string;
  projectName: string;
  title: string;
  createdAt: number;
}

interface ModelSession {
  sessionId: string;
  topicId: number;
  conversationId: string;
  currentModel: string;
  models: ModelMenuItem[];
  createdAt: number;
}

interface SlashCmdSession {
  sessionId: string;
  topicId: number;
  conversationId: string;
  commands: SlashCommandItem[];
  pageSize: number;
  createdAt: number;
}

interface PendingAgentCmdState {
  commandName: string;
  description: string;
  createdAt: number;
}

interface PendingRemoteNoteState {
  mode: 'remote' | 'desktop';
  text: string;
  createdAt: number;
}

interface UndoListSession {
  sessionId: string;
  topicId: number;
  conversationId: string;
  items: UndoCheckpointItem[];
  createdAt: number;
}

interface UndoConfirmEntry {
  key: string;
  topicId: number;
  conversationId: string;
  item: UndoCheckpointItem;
  hasFileChanges: boolean;
  affectedFiles: string[];
  createdAt: number;
}

const DEFAULT_REMOTE_MODE_PROMPT =
  '[遠端模式說明]\n' +
  '我目前是透過手機 Telegram 遠端操作本機 Antigravity IDE，人不在電腦前：\n' +
  '- 目前可以做：文字討論、讀寫與修改程式碼、執行終端指令、點擊指令審核／提問按鈕、檢視 Diff 與 Accept / Reject。\n' +
  '- 目前不方便做：操作瀏覽器或 IDE 以外的桌面視窗、手動重啟 IDE 或重新打包／安裝擴展（重啟會中斷目前的遠端連線）、進行需要本機 GUI 視覺操作或拖曳的步驟。\n' +
  '- 若有需要回電腦才能驗證或手動執行的項目，請記錄為待測／待辦項目即可，不要要求我現在立刻重啟或操作本機視窗。';

const DEFAULT_DESKTOP_MODE_PROMPT =
  '[操作模式更新]\n' +
  '我目前已回到電腦前直接操作 Antigravity IDE，先前的遠端操作限制已解除，可以正常執行本機視窗操作、重新打包／重載擴展與手動測試。';

interface ProgressTracker {
  messageId: number;
  lastEditMs: number;
  lastText: string;
}

export interface TelegramBotEngineOptions {
  state: StateManager;
  registry: WindowRegistry;
  logger: DaemonLogger;
  getStatusSnapshot: () => DaemonStatusSnapshot;
  onStateChanged: () => void;
}

interface PullItem {
  conv: ConversationRecord;
  projectName: string;
  originalProjectName: string;
  workspacePath?: string;
  title: string;
  updatedMs: number;
}

interface PullSession {
  items: PullItem[];
  pageSize: number;
  filter: string;
  createdAt: number;
}

function formatRelativeTime(ms: number): string {
  if (!ms) return '未知時間';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return '剛剛';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} 分鐘前`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} 小時前`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 14) return `${diffDay} 天前`;
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export class TelegramBotEngine {
  private bot: Bot | null = null;
  private running = false;
  private botUsername?: string;
  private activeToken = '';
  private activeChatId = '';
  private lifecycleQueue: Promise<void> = Promise.resolve();
  private retryTimer: NodeJS.Timeout | null = null;
  private stoppedExplicitly = false;

  // Ephemeral UI state for interactive callbacks
  private readonly pullSessions = new Map<string, PullSession>();
  private readonly pendingAddByUser = new Map<number, PendingAddState>();
  private readonly pendingAliasByUser = new Map<number, PendingAliasState>();
  private readonly progressByTopic = new Map<number, ProgressTracker>();
  private readonly reviewCardCache = new Map<
    string,
    { topicId: number; projectName: string; changes: TurnChangesSummary; messageId?: number; createdAt: number }
  >();
  private readonly activeReviewByTopic = new Map<
    number,
    { cardKey: string; turnLine: number; sawIdeReviewBar: boolean }
  >();
  private readonly openWorkspaceCache = new Map<
    string,
    { workspacePath: string; projectName: string; createdAt: number }
  >();
  private readonly workspaceWarnCooldownByKey = new Map<string, number>();
  private readonly interactionCardCache = new Map<string, InteractionCardEntry>();
  private readonly activeInteractionByTopic = new Map<number, string>();
  private readonly pendingWriteInByTopic = new Map<number, PendingWriteInState>();
  private readonly deleteConfirmCache = new Map<string, DeleteConfirmEntry>();
  private readonly modelSessions = new Map<string, ModelSession>();
  private readonly slashCmdSessions = new Map<string, SlashCmdSession>();
  private readonly pendingAgentCmdByTopic = new Map<number, PendingAgentCmdState>();
  private readonly pendingRemoteNoteByTopic = new Map<number, PendingRemoteNoteState>();
  private readonly undoSessions = new Map<string, UndoListSession>();
  private readonly undoConfirmCache = new Map<string, UndoConfirmEntry>();
  private pendingLobbyBind: PendingLobbyBindInfo | null = null;

  constructor(private readonly opts: TelegramBotEngineOptions) {}

  isRunning(): boolean {
    return this.running;
  }

  getBotUsername(): string | undefined {
    return this.botUsername;
  }

  hasPendingLobbyBind(): boolean {
    if (!this.pendingLobbyBind) return false;
    if (Date.now() - Date.parse(this.pendingLobbyBind.createdAt) > 5 * 60_000) {
      this.pendingLobbyBind = null;
      return false;
    }
    return true;
  }

  async confirmLobbyBind(code: string): Promise<ConfirmBindResult> {
    if (!this.hasPendingLobbyBind() || !this.pendingLobbyBind) {
      return { ok: false, error: '目前沒有待確認的綁定請求（或已超過 5 分鐘過期），請先在 Telegram 大廳輸入 /bind_lobby。' };
    }
    if (code.trim() !== this.pendingLobbyBind.code) {
      return { ok: false, error: '6 位驗證碼不正確，請確認 Telegram 中 /bind_lobby 回傳的驗證碼。' };
    }

    const bind = this.pendingLobbyBind;
    this.pendingLobbyBind = null;

    this.opts.state.updateConfig({
      telegramChatId: bind.chatId,
      telegramUserId: bind.userId,
      telegramUsername: bind.username
    });
    this.opts.state.setLobbyTopicId(bind.lobbyTopicId);
    this.activeChatId = bind.chatId;

    await this.syncBotCommandMenu();
    this.opts.onStateChanged();

    await this.sendHtml(
      bind.lobbyTopicId,
      `✅ <b>綁定完成！</b>\n` +
        `• 群組：${escapeHtml(bind.chatTitle || bind.chatId)}\n` +
        `• 控制大廳 Topic：<code>${bind.lobbyTopicId ?? 'General'}</code>\n` +
        `• 授權帳號：${bind.username ? `@${escapeHtml(bind.username)}` : ''} (<code>${bind.userId}</code>)\n\n` +
        `現在可在此大廳使用 <code>/link_topic</code>、<code>/new_topic</code>、<code>/list</code>、<code>/status</code>！`
    );

    return {
      ok: true,
      chatId: bind.chatId,
      lobbyTopicId: bind.lobbyTopicId,
      chatTitle: bind.chatTitle,
      userId: bind.userId,
      username: bind.username
    };
  }

  private async syncBotCommandMenu(): Promise<void> {
    if (!this.bot) return;
    const isBound = Boolean(this.opts.state.getConfig().telegramChatId.trim());
    const commands = isBound
      ? [
          { command: 'link_topic', description: '[大廳] 將本機既有對話連結成新 Topic' },
          { command: 'new_topic', description: '[大廳] 從遠端對專案建立全新對話' },
          { command: 'alias', description: '[大廳] 設定或重設專案名稱別名' },
          { command: 'list', description: '[大廳] 查看各 Topic 同步狀態' },
          { command: 'status', description: '[大廳] 查看本機 Daemon 與 IDE 狀態' },
          { command: 'sync', description: '[對話] 同步最新對話並進入 ACTIVE' },
          { command: 'model', description: '[對話] 切換目前使用的模型與思考程度' },
          { command: 'agent_cmd', description: '[對話] 選擇 Antigravity 原生 / 指令並套用至下則訊息' },
          { command: 'remote_mode', description: '[對話] 帶入遠端／回電腦操作提示詞給 Agent' },
          { command: 'notify', description: '[對話] 切換 Notify-Once 強制通知標籤' },
          { command: 'diff', description: '[對話] 檢視專案變更並確認/還原' },
          { command: 'undo', description: '[對話] 選擇還原點退回先前的對話與檔案變更' },
          { command: 'stop', description: '[對話] 中斷執行中的 Agent' },
          { command: 'idle', description: '[對話] 手動切回 IDLE 靜音模式' },
          { command: 'unlink_topic', description: '[對話] 解除同步並刪除此 Topic（保留本機對話）' },
          { command: 'delete_topic', description: '[對話] 永久刪除或封存本機對話與此 Topic' },
          { command: 'bind_lobby', description: '[設定] 重新綁定目前主題為控制大廳' },
          { command: 'whoami', description: '[設定] 查詢 Chat ID、Topic ID 與 User ID' },
          { command: 'help', description: '顯示指令說明' }
        ]
      : [
          { command: 'whoami', description: '查詢目前群組 Chat ID、Topic ID 與 User ID' },
          { command: 'bind_lobby', description: '綁定目前主題為 #控制大廳（產生驗證碼）' }
        ];

    const chatIdRaw = this.opts.state.getConfig().telegramChatId.trim();
    const calls: Array<Promise<unknown>> = [
      this.bot.api.setMyCommands(commands, { scope: { type: 'default' } }).catch(() => undefined),
      this.bot.api.setMyCommands(commands, { scope: { type: 'all_group_chats' } }).catch(() => undefined)
    ];
    if (chatIdRaw) {
      const chatId = /^-?\d+$/.test(chatIdRaw) ? Number(chatIdRaw) : chatIdRaw;
      calls.push(
        this.bot.api.setMyCommands(commands, { scope: { type: 'chat', chat_id: chatId } }).catch(() => undefined)
      );
    }
    await Promise.all(calls);
  }

  private enqueueLifecycle(fn: () => Promise<void>): Promise<void> {
    const next = this.lifecycleQueue.then(fn, fn);
    this.lifecycleQueue = next.catch(() => undefined);
    return next;
  }

  startIfConfigured(): Promise<void> {
    return this.enqueueLifecycle(async () => {
      this.stoppedExplicitly = false;
      if (this.retryTimer) {
        clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }

      const cfg = this.opts.state.getConfig();
      const token = cfg.telegramBotToken.trim();
      const chatId = cfg.telegramChatId.trim();

      // Start polling as soon as Bot Token is present so /whoami works for zero-friction setup
      if (!token) {
        await this.stopInternal();
        return;
      }

      if (this.running && this.activeToken === token && this.activeChatId === chatId) {
        return;
      }

      // If only chatId changed while already polling with the same valid token, just update state & menu!
      if (this.running && this.activeToken === token) {
        this.activeChatId = chatId;
        await this.syncBotCommandMenu();
        this.opts.onStateChanged();
        return;
      }

      await this.stopInternal();
      await this.startBot(token, chatId);
    });
  }

  stop(): Promise<void> {
    return this.enqueueLifecycle(async () => {
      this.stoppedExplicitly = true;
      if (this.retryTimer) {
        clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }
      await this.stopInternal();
    });
  }

  private async stopInternal(): Promise<void> {
    if (!this.bot) {
      this.running = false;
      return;
    }
    const oldBot = this.bot;
    this.bot = null;
    this.running = false;
    this.activeToken = '';
    this.activeChatId = '';
    try {
      await oldBot.stop();
    } catch (err) {
      this.opts.logger.warn('Error stopping Telegram bot', {
        error: err instanceof Error ? err.message : String(err)
      });
    }
    this.opts.onStateChanged();
  }

  reconfigure(): Promise<void> {
    return this.startIfConfigured();
  }

  private schedulePollingRetry(reason: string): void {
    if (this.stoppedExplicitly || this.retryTimer) return;
    this.opts.logger.info('Scheduling Telegram bot polling retry in 6s', { reason });
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.stoppedExplicitly && !this.running) {
        void this.startIfConfigured();
      }
    }, 6_000);
  }

  private async startBot(token: string, chatId: string): Promise<void> {
    // Use Node 22 native fetch (undici) instead of grammy's bundled node-fetch v2,
    // which fails inside Electron ELECTRON_RUN_AS_NODE=1 bundles.
    const nativeFetch = ((url: string | URL, init?: Record<string, unknown>) => {
      const { agent: _agent, compress: _compress, ...rest } = init ?? {};
      return globalThis.fetch(url, rest as RequestInit);
    }) as unknown as NonNullable<ApiClientOptions['fetch']>;

    const bot = new Bot(token, {
      client: {
        fetch: nativeFetch
      }
    });

    bot.catch((err) => {
      this.opts.logger.error('Telegram bot error', {
        error: err.error instanceof Error ? err.error.message : String(err.error)
      });
    });

    this.registerHandlers(bot);

    try {
      const me = await bot.api.getMe();
      this.bot = bot;
      this.botUsername = me.username;
      this.activeToken = token;
      this.activeChatId = chatId;
      this.running = true;

      this.opts.logger.info('Telegram bot starting long polling', {
        botUsername: me.username,
        chatId
      });
      this.opts.onStateChanged();

      // Register bot command hints based on whether Step 2 lobby binding is complete
      void this.syncBotCommandMenu();

      // Start long polling in background
      void bot
        .start({
          drop_pending_updates: false,
          onStart: () => {
            this.opts.logger.info('Telegram bot polling active', { botUsername: me.username });
          }
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          this.opts.logger.error('Telegram bot polling terminated', { error: msg });
          if (this.bot === bot) {
            this.bot = null;
            this.running = false;
            this.activeToken = '';
            this.opts.onStateChanged();
            this.schedulePollingRetry(msg);
          }
        });
    } catch (err) {
      this.running = false;
      const inner =
        err && typeof err === 'object' && 'error' in err
          ? (err as { error?: unknown }).error
          : undefined;
      const innerMsg =
        inner instanceof Error
          ? `${inner.message}${inner.cause ? ` (${String(inner.cause)})` : ''}`
          : inner
            ? String(inner)
            : undefined;
      this.opts.logger.error('Failed to initialize Telegram bot', {
        error: err instanceof Error ? err.message : String(err),
        ...(innerMsg ? { innerError: innerMsg } : {})
      });
      this.opts.onStateChanged();
    }
  }

  private getConfiguredChatId(): number | string {
    const raw = this.opts.state.getConfig().telegramChatId.trim();
    return /^-?\d+$/.test(raw) ? Number(raw) : raw;
  }

  private isAuthorized(ctx: Context): boolean {
    const cfg = this.opts.state.getConfig();
    const chatIdStr = String(ctx.chat?.id ?? '');
    if (!chatIdStr || chatIdStr !== cfg.telegramChatId.trim()) {
      return false;
    }

    const fromId = ctx.from?.id ? String(ctx.from.id) : '';
    const fromUser = (ctx.from?.username || '').toLowerCase();
    const expectedId = cfg.telegramUserId.trim();
    const expectedUser = cfg.telegramUsername.trim().replace(/^@/, '').toLowerCase();

    if (expectedId) {
      return fromId === expectedId;
    }
    if (expectedUser) {
      return fromUser === expectedUser;
    }
    // If neither userId nor username configured yet, allow group messages from configured chatId
    return true;
  }

  private isLobbyThread(threadId?: number): boolean {
    const lobbyId = this.opts.state.getSyncMap().lobbyTopicId;
    if (lobbyId !== undefined) {
      return threadId === lobbyId;
    }
    return !threadId || threadId === 1;
  }

  private async ensureLobbyOnly(threadId: number | undefined): Promise<boolean> {
    if (this.isLobbyThread(threadId)) return true;
    await this.sendHtml(threadId, '⚠️ 此指令僅限在 <b>#控制大廳</b> 使用，無法在對話 Topic 執行。');
    return false;
  }

  private async ensureTopicOnly(threadId: number | undefined): Promise<TopicBinding | null> {
    if (!threadId || this.isLobbyThread(threadId)) {
      await this.sendHtml(threadId, '⚠️ 此指令僅限在<b>已綁定的對話 Topic</b> 內使用，無法在 #控制大廳 執行。');
      return null;
    }
    const topic = this.opts.state.getTopicById(threadId);
    if (!topic) {
      await this.sendHtml(
        threadId,
        '⚠️ 此 Topic 尚未綁定任何 Antigravity 對話（請到 #控制大廳 使用 <code>/link_topic</code> 或 <code>/new_topic</code>）。'
      );
      return null;
    }
    return topic;
  }

  private registerHandlers(bot: Bot): void {
    // Stage-1 Setup commands (allowed before Chat ID is bound): ONLY /whoami and /bind_lobby
    bot.command('whoami', async (ctx) => {
      const chatId = ctx.chat?.id;
      const threadId = ctx.message?.message_thread_id;
      const userId = ctx.from?.id;
      const username = ctx.from?.username ? `@${ctx.from.username}` : '(未設定)';
      await ctx.reply(
        `<b>身分與聊天室資訊</b>\n` +
          `• Chat ID: <code>${chatId}</code>\n` +
          `• Topic ID: <code>${threadId ?? 'General (none)'}</code>\n` +
          `• User ID: <code>${userId}</code>\n` +
          `• Username: ${escapeHtml(username)}`,
        { parse_mode: 'HTML', message_thread_id: threadId }
      );
    });

    bot.command('bind_lobby', async (ctx) => {
      const cfg = this.opts.state.getConfig();
      const alreadyBound = Boolean(cfg.telegramChatId.trim());
      if (alreadyBound && !this.isAuthorized(ctx)) {
        return;
      }

      const chat = ctx.chat;
      const threadId = ctx.message?.message_thread_id;
      const userId = ctx.from?.id ? String(ctx.from.id) : '';
      const username = (ctx.from?.username || '').trim();
      const chatTitle = chat && 'title' in chat ? chat.title : undefined;
      const isForum = chat && 'is_forum' in chat ? Boolean(chat.is_forum) : false;

      if (!chat || chat.type !== 'supergroup' || !isForum) {
        await ctx.reply(
          '⚠️ 請在<b>已開啟 Forum Topics（主題模式）的 Supergroup</b> 內執行 <code>/bind_lobby</code>。',
          { parse_mode: 'HTML', message_thread_id: threadId }
        );
        return;
      }

      // Check whether the Bot has Admin + Manage Topics permission in this Supergroup
      let permWarning = '';
      try {
        const meMember = await ctx.api.getChatMember(chat.id, ctx.me.id);
        if (meMember.status !== 'administrator') {
          permWarning =
            `\n\n⚠️ <b>偵測到 Bot 尚未設為群組管理員</b>：\n` +
            `請在群組設定中將 Bot 設為管理員並開啟「<b>管理主題（Manage Topics）</b>」權限，否則無法自動建立／更名／刪除 Topic。`;
        } else if (!meMember.can_manage_topics) {
          permWarning =
            `\n\n⚠️ <b>偵測到 Bot 缺少「管理主題（Manage Topics）」權限</b>：\n` +
            `請在群組管理員權限中為 Bot 開啟「<b>管理主題</b>」，否則無法自動建立／更名／刪除 Topic。`;
        }
      } catch {
        // Ignore getChatMember failure
      }

      const code = String(crypto.randomInt(100000, 1000000));
      this.pendingLobbyBind = {
        code,
        chatId: String(chat.id),
        lobbyTopicId: threadId && threadId !== 1 ? threadId : undefined,
        chatTitle,
        userId,
        username,
        createdAt: new Date().toISOString()
      };
      this.opts.onStateChanged();

      await ctx.reply(
        `🔐 <b>控制大廳綁定驗證碼：</b> <code>${code}</code>（5 分鐘內有效）\n\n` +
          `• Chat ID: <code>${chat.id}</code>\n` +
          `• 控制大廳 Topic ID: <code>${threadId ?? 'General'}</code>\n` +
          `• User ID: <code>${userId}</code>\n` +
          `• Username: ${username ? `@${escapeHtml(username)}` : '(未設定)'}${permWarning}\n\n` +
          `請回到 Antigravity IDE 點選右下角 <b>Agy-TGR → 步驟 2：綁定控制大廳</b>，輸入上方 6 位驗證碼即可一鍵完成設定！`,
        { parse_mode: 'HTML', message_thread_id: threadId }
      );
    });

    // Authorization middleware: blocks everything else until Step 2 binding is complete!
    bot.use(async (ctx, next) => {
      if (!this.isAuthorized(ctx)) return;
      await next();
    });

    bot.command('help', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      await this.sendHtml(
        threadId,
        `<b>Antigravity-Telegram-Remote (Agy-TGR) 指令一覽</b>\n\n` +
          `<b>📌 #控制大廳 專用</b>\n` +
          `• <code>/link_topic</code> — 選擇本機既有對話連結成新 Topic\n` +
          `• <code>/new_topic</code> — 選擇專案遠端建立全新對話\n` +
          `• <code>/alias</code> — 選擇專案設定或重設簡短別名\n` +
          `• <code>/list</code> — 查看所有 Topic 同步狀態\n` +
          `• <code>/status</code> — 查看 Daemon 與 IDE 連線資訊\n\n` +
          `<b>💬 對話 Topic 專用</b>\n` +
          `• 直接傳文字／圖片 — 送入對應對話並進入 ACTIVE\n` +
          `• <code>/sync</code> — 同步最新對話並進入 ACTIVE\n` +
          `• <code>/model</code> — 互動切換目前使用的模型與思考程度\n` +
          `• <code>/agent_cmd</code> — 選擇 Antigravity 原生 / 指令（如 /btw、/compact）\n` +
          `• <code>/remote_mode</code> — 插入遠端／回電腦操作模式提示詞給 Agent\n` +
          `• <code>/notify</code> — 切換 Notify-Once（與 IDE 狀態列同步）\n` +
          `• <code>/diff</code> — 檢視本輪程式更動與 Accept/Reject 按鈕\n` +
          `• <code>/undo</code> — 選擇還原點退回先前的對話與檔案變更（附預覽與二次確認）\n` +
          `• <code>/stop</code> — 中斷執行中的 Agent\n` +
          `• <code>/idle</code> — 手動切回 IDLE 靜音模式\n` +
          `• <code>/unlink_topic</code> — 解除同步並刪除此 Topic（保留本機對話）\n` +
          `• <code>/delete_topic</code> — 永久刪除或封存本機對話與此 Topic（附二次確認）\n\n` +
          `<b>⚙️ 通用設定</b>\n` +
          `• <code>/bind_lobby</code> — 綁定／切換 #控制大廳\n` +
          `• <code>/whoami</code> — 查看 Chat ID / Topic ID / User ID`
      );
    });

    bot.command('status', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      if (!(await this.ensureLobbyOnly(threadId))) return;
      const st = this.opts.getStatusSnapshot();
      const windowLines =
        st.windows.length > 0
          ? st.windows
              .map((w, i) => {
                const wsNames = w.workspacePaths.map((p) => path.basename(p)).join(', ') || '(無工作區)';
                return `  ${i + 1}. <code>${escapeHtml(wsNames)}</code> ${w.hasLsCreds ? '✅' : '⚠️ 無 LS 憑證'}`;
              })
              .join('\n')
          : '  （目前無已連線的 Antigravity IDE 視窗）';

      await this.sendHtml(
        threadId,
        `<b>🖥️ Agy-TGR 運作狀態</b>\n` +
          `• Daemon PID: <code>${st.pid}</code> (127.0.0.1:${st.port})\n` +
          `• 運行時間: <code>${st.uptimeSec}s</code>\n` +
          `• Bot: @${escapeHtml(st.botUsername || 'unknown')} (${st.botRunning ? '🟢 Polling' : '🔴 Stopped'})\n` +
          `• 全域 Notify-Once: ${st.globalNotifyOnce ? '🔔 <b>ON</b>' : '🔕 OFF'}\n` +
          `• Topics: <b>${st.activeTopics}</b> ACTIVE / ${st.totalTopics} 總計\n` +
          `• 已連線 IDE 視窗 (${st.connectedWindows}):\n${windowLines}`
      );
    });

    bot.command('list', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      if (!(await this.ensureLobbyOnly(threadId))) return;
      await this.pruneDeletedTopics();
      const topics = this.opts.state.listTopics();
      if (topics.length === 0) {
        await this.sendHtml(
          threadId,
          '目前尚未綁定任何對話 Topic。請在此大廳使用 <code>/link_topic</code> 或 <code>/new_topic</code>。'
        );
        return;
      }

      const now = Date.now();
      const lines = topics.map((t) => {
        const isActive = t.state === 'ACTIVE' && (!t.activeUntil || Date.parse(t.activeUntil) > now);
        const icon = isActive ? '💬' : '💤';
        const remain =
          isActive && t.activeUntil
            ? ` (剩 ${Math.max(1, Math.ceil((Date.parse(t.activeUntil) - now) / 60_000))} 分)`
            : '';
        const notify = t.notifyOnce ? ' 🔔' : '';
        return `${icon} <b>[${escapeHtml(t.projectName)}] ${escapeHtml(t.title)}</b>${notify}\n   Topic <code>${t.topicId}</code> · <code>${t.conversationId.slice(0, 8)}</code>${remain}`;
      });

      await this.sendHtml(threadId, `<b>📋 已同步對話清單 (${topics.length})</b>\n\n${lines.join('\n\n')}`);
    });

    bot.command('link_topic', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      if (!(await this.ensureLobbyOnly(threadId))) return;
      await this.handlePullCommand(threadId, (ctx.match || '').trim());
    });

    bot.command('new_topic', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      if (!(await this.ensureLobbyOnly(threadId))) return;
      const userId = ctx.from?.id ?? 0;
      await this.handleAddCommand(threadId, userId, (ctx.match || '').trim());
    });

    bot.command('alias', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      if (!(await this.ensureLobbyOnly(threadId))) return;
      const userId = ctx.from?.id ?? 0;
      await this.handleAliasCommand(threadId, userId, (ctx.match || '').trim());
    });

    bot.command('sync', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      const rawArg = (ctx.match || '').trim();
      let count = 1;
      if (rawArg) {
        const parsed = Number.parseInt(rawArg, 10);
        if (!Number.isFinite(parsed) || parsed < 1) {
          await this.sendHtml(topic.topicId, '⚠️ 請輸入有效的輪數，例如 <code>/sync</code> 或 <code>/sync 3</code>（上限 10 輪）。');
          return;
        }
        count = Math.min(10, parsed);
      }
      await this.handleTopicSync(topic.topicId, count);
    });

    bot.command('notify', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      const nextGlobal = this.opts.state.toggleGlobalNotifyOnce();
      this.opts.state.setTopicNotifyOnce(topic.topicId, nextGlobal);
      this.opts.onStateChanged();
      await this.sendHtml(
        topic.topicId,
        nextGlobal
          ? '🔔 <b>Notify-Once 已開啟</b>（IDE 狀態列已同步）。下次 Agent 回覆時將強制 @tag 提醒你。'
          : '🔕 <b>Notify-Once 已關閉</b>（IDE 狀態列已同步）。'
      );
    });

    bot.command('idle', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      this.opts.state.deactivateTopic(topic.topicId);
      this.clearProgressMessage(topic.topicId);
      await this.updateTopicTitle(topic);
      this.opts.onStateChanged();
      await this.sendHtml(topic.topicId, '💤 已切換為 <b>IDLE</b> 靜音模式。傳送訊息或 <code>/sync</code> 可再次喚醒。');
    });

    bot.command('stop', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      try {
        const workspacePath = this.resolveWorkspacePath(topic);
        await this.opts.registry.callWindowRpc(
          'ide:interruptAgent',
          { conversationId: topic.conversationId },
          { workspacePath }
        );
        await this.sendHtml(topic.topicId, '🛑 已發送中斷指令給 Antigravity Agent。');
      } catch (err) {
        await this.sendHtml(
          topic.topicId,
          `❌ 中斷失敗：<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`
        );
      }
    });

    bot.command('diff', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      await this.handleTopicDiff(topic.topicId);
    });

    bot.command('unlink_topic', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      await this.handleUnlinkCommand(topic.topicId);
    });

    bot.command('delete_topic', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      await this.handleDeleteTopicCommand(topic.topicId);
    });

    bot.command('model', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      await this.handleModelCommand(topic.topicId);
    });

    bot.command('agent_cmd', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      await this.handleAgentCmdCommand(topic.topicId);
    });

    bot.command('remote_mode', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      await this.handleRemoteModeCommand(topic.topicId);
    });

    bot.command('undo', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      await this.handleUndoCommand(topic.topicId);
    });

    // Inline Keyboard callback router
    bot.on('callback_query:data', async (ctx) => {
      const data = ctx.callbackQuery.data;
      const threadId = ctx.callbackQuery.message?.message_thread_id;

      try {
        if (data.startsWith('pullpage:')) {
          const [, sessionId, pageStr] = data.split(':');
          await this.handlePullPageSwitch(ctx, sessionId, Number(pageStr));
          return;
        }
        if (data.startsWith('pull:')) {
          const [, sessionId, idxStr] = data.split(':');
          await this.handlePullSelection(ctx, sessionId, Number(idxStr), threadId);
          return;
        }
        if (data.startsWith('addproj:')) {
          const idx = Number(data.slice(8));
          await this.handleAddProjectSelection(ctx, idx, threadId);
          return;
        }
        if (data.startsWith('aliasproj:')) {
          const idx = Number(data.slice(10));
          await this.handleAliasProjectSelection(ctx, idx, threadId);
          return;
        }
        if (data.startsWith('openws:')) {
          const key = data.slice(7);
          await this.handleOpenWorkspaceCallback(ctx, key);
          return;
        }
        if (data.startsWith('diff:file:')) {
          const cardKey = data.slice(10);
          await this.handleDownloadReviewDiff(ctx, cardKey);
          return;
        }
        if (data.startsWith('diff:accept:')) {
          const cardKey = data.slice(12);
          await this.handleDiffDecision(ctx, cardKey, 'accept');
          return;
        }
        if (data.startsWith('diff:reject:')) {
          const cardKey = data.slice(12);
          await this.handleDiffDecision(ctx, cardKey, 'reject');
          return;
        }
        if (data.startsWith('ia:')) {
          await this.handleInteractionCallback(ctx, data);
          return;
        }
        if (data.startsWith('del:')) {
          await this.handleDeleteTopicCallback(ctx, data);
          return;
        }
        if (data.startsWith('mdl:')) {
          await this.handleModelCallback(ctx, data);
          return;
        }
        if (data.startsWith('acmd:')) {
          await this.handleAgentCmdCallback(ctx, data);
          return;
        }
        if (data.startsWith('rmode:')) {
          await this.handleRemoteModeCallback(ctx, data);
          return;
        }
        if (data.startsWith('undo:')) {
          await this.handleUndoCallback(ctx, data);
          return;
        }
      } catch (err) {
        await ctx.answerCallbackQuery({
          text: `操作失敗: ${err instanceof Error ? err.message.slice(0, 120) : 'unknown'}`,
          show_alert: true
        });
      }
    });

    // Handle plain text messages in topics (or pending /add prompt in any lobby/topic)
    bot.on('message:text', async (ctx) => {
      const text = ctx.message.text.trim();
      if (!text || text.startsWith('/')) return;

      const threadId = ctx.message.message_thread_id;
      const userId = ctx.from?.id ?? 0;

      // Check pending /alias input first
      const pendingAlias = this.pendingAliasByUser.get(userId);
      if (pendingAlias && pendingAlias.threadId === threadId && Date.now() - pendingAlias.createdAt < 5 * 60_000) {
        this.pendingAliasByUser.delete(userId);
        await this.applyProjectAlias(threadId, pendingAlias, text);
        return;
      }

      // Check pending /add prompt first regardless of whether /lobby was explicitly configured
      const pending = this.pendingAddByUser.get(userId);
      if (pending && pending.threadId === threadId && Date.now() - pending.createdAt < 5 * 60_000) {
        this.pendingAddByUser.delete(userId);
        await this.sendHtml(threadId, `⏳ 正在於 <b>${escapeHtml(pending.projectName)}</b> 建立新對話...`);
        await this.createNewConversationAndTopic(threadId, pending, text);
        return;
      }

      if (!threadId || this.isLobbyThread(threadId)) return;
      const topic = this.opts.state.getTopicById(threadId);
      if (!topic) return;

      const pendingWriteIn = this.pendingWriteInByTopic.get(threadId);
      if (pendingWriteIn && Date.now() - pendingWriteIn.createdAt < 5 * 60_000) {
        this.pendingWriteInByTopic.delete(threadId);
        await this.submitPendingWriteIn(topic, pendingWriteIn, text);
        return;
      }

      let outboundText = text;
      const pendingRemoteNote = this.pendingRemoteNoteByTopic.get(threadId);
      if (pendingRemoteNote && Date.now() - pendingRemoteNote.createdAt < 5 * 60_000) {
        this.pendingRemoteNoteByTopic.delete(threadId);
        outboundText = `${pendingRemoteNote.text}\n\n---\n[用戶輸入]\n${text}`;
      }

      const pendingAgentCmd = this.pendingAgentCmdByTopic.get(threadId);
      if (pendingAgentCmd && Date.now() - pendingAgentCmd.createdAt < 5 * 60_000) {
        this.pendingAgentCmdByTopic.delete(threadId);
        await this.forwardSlashCommandToIde(topic, pendingAgentCmd.commandName, outboundText);
        return;
      }

      await this.forwardUserPromptToIde(topic, outboundText);
    });

    // Handle inbound photos in bound topics (download -> brain scratch -> prompt Agent read_file)
    bot.on('message:photo', async (ctx) => {
      const threadId = ctx.message.message_thread_id;
      if (!threadId || this.isLobbyThread(threadId)) return;
      const topic = this.opts.state.getTopicById(threadId);
      if (!topic) return;

      const photos = ctx.message.photo;
      const best = photos[photos.length - 1];
      if (!best) return;

      try {
        const savedPath = await this.downloadTelegramFile(best.file_id, topic.conversationId, 'jpg');
        const caption = (ctx.message.caption || '').trim();
        const prompt = caption
          ? `[Telegram 圖片] 請先使用 read_file 讀取圖片檔案：${savedPath}\n\n使用者說明：${caption}`
          : `[Telegram 圖片] 請使用 read_file 讀取圖片檔案並回應：${savedPath}`;

        await this.forwardUserPromptToIde(topic, prompt, `🖼️ 圖片已下載至本機並送入對話`);
      } catch (err) {
        await this.sendHtml(
          threadId,
          `❌ 圖片接收失敗：<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`
        );
      }
    });
  }

  resolveTopicWorkspacePath(topic: TopicBinding): string | undefined {
    return this.resolveWorkspacePath(topic);
  }

  private resolveWorkspacePath(topic: TopicBinding): string | undefined {
    if (topic.workspacePath) return topic.workspacePath;
    const mapped = this.opts.state.getProject(topic.projectId);
    if (mapped?.workspacePath) return mapped.workspacePath;
    const origName = topic.originalProjectName || topic.projectName;
    for (const win of this.opts.registry.listInfo()) {
      for (const wp of win.workspacePaths) {
        const base = path.basename(wp);
        if (base === origName || base === topic.projectName) return wp;
      }
    }
    return undefined;
  }

  private isWorkspaceOpen(workspacePath?: string): boolean {
    if (!workspacePath) return true;
    for (const win of this.opts.registry.listInfo()) {
      if (
        win.workspacePaths.some(
          (p) => workspacePath === p || workspacePath.startsWith(p + path.sep) || workspacePath.startsWith(p + '/')
        )
      ) {
        return true;
      }
    }
    return false;
  }

  private async maybeWarnWorkspacePathNotOpen(
    threadId: number | undefined,
    projectName: string,
    workspacePath?: string,
    options?: { skipCooldown?: boolean; note?: string }
  ): Promise<void> {
    if (!workspacePath || this.isWorkspaceOpen(workspacePath)) return;

    const now = Date.now();
    const cooldownKey = `${threadId ?? 'lobby'}:${workspacePath}`;
    if (!options?.skipCooldown) {
      const lastWarn = this.workspaceWarnCooldownByKey.get(cooldownKey) ?? 0;
      if (now - lastWarn < 2 * 60_000) {
        return;
      }
    }
    this.workspaceWarnCooldownByKey.set(cooldownKey, now);

    for (const [k, v] of this.openWorkspaceCache.entries()) {
      if (now - v.createdAt > 30 * 60_000) this.openWorkspaceCache.delete(k);
    }

    const key = crypto.randomBytes(4).toString('hex');
    this.openWorkspaceCache.set(key, {
      workspacePath,
      projectName,
      createdAt: now
    });

    const kb = new InlineKeyboard().text('📂 在 IDE 新視窗開啟該專案', `openws:${key}`);
    const noteText =
      options?.note ||
      'Agent 仍會在原工作區路徑執行（不會寫錯資料夾），但部分依賴當前視窗的行為（如 Accept/Reject）可能受限。建議先開啟該專案視窗再開始改檔。';
    await this.sendHtml(
      threadId,
      `⚠️ <b>目標專案目前未在任何 IDE 視窗開啟</b>\n` +
        `• 專案工作區：<code>${escapeHtml(workspacePath)}</code>\n` +
        `<i>${escapeHtml(noteText)}</i>`,
      kb
    );
  }

  private async maybeWarnWorkspaceNotOpen(
    topic: TopicBinding,
    workspacePath?: string,
    options?: { skipCooldown?: boolean; note?: string }
  ): Promise<void> {
    await this.maybeWarnWorkspacePathNotOpen(topic.topicId, topic.projectName, workspacePath, options);
  }

  private async handleOpenWorkspaceCallback(ctx: Context, key: string): Promise<void> {
    const cached = this.openWorkspaceCache.get(key);
    if (!cached) {
      await ctx.answerCallbackQuery({ text: '此按鈕已過期，請重試操作', show_alert: true });
      return;
    }

    try {
      await this.opts.registry.callWindowRpc('ide:openWorkspace', { workspacePath: cached.workspacePath });
      for (const k of Array.from(this.workspaceWarnCooldownByKey.keys())) {
        if (k.endsWith(`:${cached.workspacePath}`)) {
          this.workspaceWarnCooldownByKey.delete(k);
        }
      }
      await ctx.answerCallbackQuery({ text: `正在新視窗開啟 ${cached.projectName}...` });
      try {
        await ctx.editMessageReplyMarkup({ reply_markup: undefined });
      } catch {
        // Ignore markup edit error
      }
      await this.sendHtml(
        ctx.callbackQuery?.message?.message_thread_id,
        `📂 已於 Antigravity IDE 新視窗開啟專案 <b>${escapeHtml(cached.projectName)}</b>（<code>${escapeHtml(cached.workspacePath)}</code>），視窗啟動完成後將自動連線。`
      );
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: `開啟失敗：${err instanceof Error ? err.message.slice(0, 100) : 'unknown'}`,
        show_alert: true
      });
    }
  }

  private async fetchSidebarProjectMap(): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    if (this.opts.registry.getCount() === 0) return map;
    try {
      const res = (await this.opts.registry.callWindowRpc(
        'ide:listSidebarProjects',
        {},
        { timeoutMs: 4000 }
      )) as SidebarProjectsResult | undefined;
      if (res?.available && Array.isArray(res.items)) {
        for (const item of res.items) {
          if (item.conversationId && item.projectName) {
            map.set(item.conversationId, item.projectName.trim());
          }
        }
      }
    } catch {
      // Optional CDP sidebar adapter unavailable — gracefully fall back to heuristic consensus
    }
    return map;
  }

  /**
   * Resolves `projectId -> { originalProjectName, workspacePath }` across all listed conversations.
   * Priority 1: Authoritative project names read from Antigravity's own sidebar via CDP, matched
   * against real editor workspaces (`storage.json` + open IDE windows).
   * Priority 2: Majority-vote transcript consensus fallback (when CDP is disabled or conversation
   * is not currently present in the sidebar).
   */
  private buildProjectConsensus(
    conversations: ConversationRecord[],
    allWorkspaces: string[],
    sidebarByConvId?: Map<string, string>
  ): Map<string, { workspacePath?: string; originalProjectName: string }> {
    const consensus = new Map<string, { workspacePath?: string; originalProjectName: string }>();
    const authoritativeNameByPid = new Map<string, string>();
    const convsByPid = new Map<string, ConversationRecord[]>();

    for (const conv of conversations) {
      const pid = conv.metadata?.projectId;
      if (!pid) continue;
      let list = convsByPid.get(pid);
      if (!list) {
        list = [];
        convsByPid.set(pid, list);
      }
      list.push(conv);

      const sidebarName = sidebarByConvId?.get(conv.id);
      if (sidebarName && !authoritativeNameByPid.has(pid)) {
        authoritativeNameByPid.set(pid, sidebarName);
      }
    }

    const collectVotesForProject = (convs: ConversationRecord[]): Map<string, number> => {
      const bucket = new Map<string, number>();
      for (const conv of convs) {
        const convVotes = extractWorkspaceVotesFromTranscript(conv.id, allWorkspaces);
        for (const [wp, score] of convVotes.entries()) {
          bucket.set(wp, (bucket.get(wp) ?? 0) + score);
        }
      }
      return bucket;
    };

    // 1. Authoritative CDP sidebar project names
    for (const [pid, exactName] of authoritativeNameByPid.entries()) {
      const exactMatches = allWorkspaces.filter((wp) => path.basename(wp) === exactName);
      let workspacePath: string | undefined;
      if (exactMatches.length === 1) {
        workspacePath = exactMatches[0];
      } else {
        const votes = collectVotesForProject(convsByPid.get(pid) ?? []);
        workspacePath = resolveWorkspaceForProjectName(exactName, allWorkspaces, votes);
      }
      consensus.set(pid, { workspacePath, originalProjectName: exactName });
      this.opts.state.upsertProject(pid, workspacePath || '', exactName);
    }

    // 2. Fallback: transcript majority-vote consensus for projectIds not seen in sidebar
    for (const [pid, convs] of convsByPid.entries()) {
      if (consensus.has(pid)) continue;
      const bucket = collectVotesForProject(convs);
      let bestPath: string | null = null;
      let bestScore = 0;
      for (const [wp, score] of bucket.entries()) {
        if (score > bestScore) {
          bestPath = wp;
          bestScore = score;
        }
      }
      if (bestPath) {
        const originalProjectName = path.basename(bestPath);
        consensus.set(pid, { workspacePath: bestPath, originalProjectName });
        this.opts.state.upsertProject(pid, bestPath, originalProjectName);
      }
    }

    return consensus;
  }

  private async refreshKnownProjectsFromIde(): Promise<void> {
    if (this.opts.registry.getCount() === 0) return;
    try {
      const [listRes, sidebarByConvId] = await Promise.all([
        this.opts.registry.callWindowRpc(
          'ide:listConversations',
          { pageSize: 100, includeArchived: false },
          { timeoutMs: 5000 }
        ) as Promise<{ conversations?: ConversationRecord[] }>,
        this.fetchSidebarProjectMap()
      ]);
      const conversations = listRes?.conversations ?? [];
      if (conversations.length > 0) {
        const allWorkspaces = this.getAllKnownWorkspacePaths();
        this.buildProjectConsensus(conversations, allWorkspaces, sidebarByConvId);
      }
    } catch {
      // Best-effort refresh; fall back to cached sync_map projects
    }
  }

  private getAllKnownWorkspacePaths(): string[] {
    const openWorkspaces = this.opts.registry.listInfo().flatMap((w) => w.workspacePaths);
    const editorWorkspaces = discoverEditorWorkspaces();
    return Array.from(new Set([...openWorkspaces, ...editorWorkspaces]));
  }

  private resolveProjectInfo(
    conv: ConversationRecord,
    consensus?: Map<string, { workspacePath?: string; originalProjectName: string }>,
    sidebarByConvId?: Map<string, string>,
    allWorkspacesOverride?: string[]
  ): {
    projectName: string;
    originalProjectName: string;
    workspacePath?: string;
  } {
    const projectId = conv.metadata?.projectId;
    const allWorkspaces = allWorkspacesOverride ?? this.getAllKnownWorkspacePaths();

    // 1. Highest priority: direct CDP sidebar project name for this exact conversation
    const sidebarExactName = sidebarByConvId?.get(conv.id);
    if (sidebarExactName) {
      const consensusHit = projectId ? consensus?.get(projectId) : undefined;
      const workspacePath =
        (consensusHit && consensusHit.originalProjectName === sidebarExactName ? consensusHit.workspacePath : undefined) ??
        resolveWorkspaceForProjectName(sidebarExactName, allWorkspaces);
      const displayName = this.opts.state.getProjectDisplayName(sidebarExactName, workspacePath, projectId);
      return {
        projectName: displayName,
        originalProjectName: sidebarExactName,
        workspacePath
      };
    }

    // 2. ProjectId consensus (authoritative sidebar via sibling conversation, or transcript majority vote)
    if (projectId && consensus?.has(projectId)) {
      const hit = consensus.get(projectId)!;
      const displayName = this.opts.state.getProjectDisplayName(
        hit.originalProjectName,
        hit.workspacePath,
        projectId
      );
      return {
        projectName: displayName,
        originalProjectName: hit.originalProjectName,
        workspacePath: hit.workspacePath
      };
    }

    // 3. Fallback: structured per-conversation transcript inference
    const inferred = inferWorkspaceFromTranscript(conv.id, allWorkspaces);
    if (inferred) {
      if (projectId) {
        this.opts.state.upsertProject(projectId, inferred.workspacePath, inferred.projectName);
      }
      const displayName = this.opts.state.getProjectDisplayName(
        inferred.projectName,
        inferred.workspacePath,
        projectId
      );
      return {
        projectName: displayName,
        originalProjectName: inferred.projectName,
        workspacePath: inferred.workspacePath
      };
    }

    // 4. Fallback: cached projectId mapping (only if non-duplicate)
    const known = this.opts.state.getProject(projectId);
    if (known) {
      const sameWorkspaceCount = known.workspacePath
        ? this.opts.state.listProjects().filter((p) => p.workspacePath === known.workspacePath).length
        : 1;
      if (sameWorkspaceCount === 1) {
        const displayName = this.opts.state.getProjectDisplayName(known.name, known.workspacePath, projectId);
        return {
          projectName: displayName,
          originalProjectName: known.name,
          workspacePath: known.workspacePath || undefined
        };
      }
    }

    const fallbackName = projectId ? `Proj-${projectId.slice(0, 6)}` : 'Antigravity';
    return {
      projectName: this.opts.state.getProjectDisplayName(fallbackName, undefined, projectId),
      originalProjectName: fallbackName,
      workspacePath: undefined
    };
  }

  private renderPullPage(sessionId: string, session: PullSession, page: number): { html: string; kb: InlineKeyboard } {
    const total = session.items.length;
    const totalPages = Math.max(1, Math.ceil(total / session.pageSize));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const start = safePage * session.pageSize;
    const slice = session.items.slice(start, start + session.pageSize);

    const lines: string[] = [];
    const kb = new InlineKeyboard();

    for (let i = 0; i < slice.length; i++) {
      const globalIdx = start + i;
      const num = globalIdx + 1;
      const item = slice[i];
      const runBadge = item.conv.state?.runState === 'RUN_STATE_RUNNING' ? '🟢' : '⚪';
      const relTime = formatRelativeTime(item.updatedMs);
      lines.push(
        `<b>${num}.</b> ${runBadge} <b>${escapeHtml(item.projectName)}</b> · <code>${escapeHtml(relTime)}</code>\n` +
          `   ${escapeHtml(item.title)}`
      );

      kb.text(`${num}`, `pull:${sessionId}:${globalIdx}`);
      if ((i + 1) % 4 === 0 && i + 1 < slice.length) {
        kb.row();
      }
    }

    if (totalPages > 1) {
      kb.row();
      if (safePage > 0) {
        kb.text('⬅️ 上一頁', `pullpage:${sessionId}:${safePage - 1}`);
      }
      if (safePage + 1 < totalPages) {
        kb.text(`More ➡️ (${safePage + 2}/${totalPages})`, `pullpage:${sessionId}:${safePage + 1}`);
      }
    }

    const filterNote = session.filter ? ` · 篩選: <code>${escapeHtml(session.filter)}</code>` : '';
    const html =
      `<b>🔗 選擇要連結成 Topic 的本機對話</b>\n` +
      `<i>依最近使用排序 · 第 ${safePage + 1}/${totalPages} 頁（共 ${total} 筆未綁定）${filterNote}</i>\n\n` +
      `${lines.join('\n\n')}\n\n` +
      `點擊下方對應編號立即建立 Topic：`;

    return { html, kb };
  }

  private async handlePullCommand(threadId: number | undefined, filter: string): Promise<void> {
    await this.pruneDeletedTopics();
    let listRes: { conversations?: ConversationRecord[] };
    let sidebarByConvId: Map<string, string>;
    try {
      [listRes, sidebarByConvId] = await Promise.all([
        this.opts.registry.callWindowRpc('ide:listConversations', {
          pageSize: 100,
          includeArchived: false
        }) as Promise<{ conversations?: ConversationRecord[] }>,
        this.fetchSidebarProjectMap()
      ]);
    } catch (err) {
      await this.sendHtml(
        threadId,
        `❌ 無法讀取本機對話清單（請確認 Antigravity IDE 視窗已開啟）：\n<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`
      );
      return;
    }

    const conversations = listRes.conversations ?? [];
    const unbound = conversations.filter((c) => !this.opts.state.getTopicByConversationId(c.id));
    const filtered = filter
      ? unbound.filter((c) => {
          const label = `${c.annotations?.title || ''} ${c.state?.summary || ''} ${c.id}`.toLowerCase();
          return label.includes(filter.toLowerCase());
        })
      : unbound;

    if (filtered.length === 0) {
      await this.sendHtml(
        threadId,
        filter
          ? `找不到符合「<code>${escapeHtml(filter)}</code>」的未綁定本機對話。`
          : '本機最近的對話都已經建立過對應的 Topic 囉！（可用 <code>/list</code> 查看）'
      );
      return;
    }

    const allWorkspaces = this.getAllKnownWorkspacePaths();
    const projectConsensus = this.buildProjectConsensus(conversations, allWorkspaces, sidebarByConvId);

    const items: PullItem[] = filtered
      .map((conv) => {
        const { projectName, originalProjectName, workspacePath } = this.resolveProjectInfo(
          conv,
          projectConsensus,
          sidebarByConvId,
          allWorkspaces
        );
        const rawTitle = (conv.annotations?.title || conv.state?.summary || conv.id.slice(0, 8))
          .replace(/\s+/g, ' ')
          .trim();
        const title = rawTitle.length > 48 ? rawTitle.slice(0, 47) + '…' : rawTitle;
        const ts = conv.state?.updateTime || conv.metadata?.createTime || '';
        const updatedMs = ts ? Date.parse(ts) || 0 : 0;
        return { conv, projectName, originalProjectName, workspacePath, title, updatedMs };
      })
      .sort((a, b) => b.updatedMs - a.updatedMs);

    // Prune stale sessions (> 15 min)
    const now = Date.now();
    for (const [k, s] of this.pullSessions.entries()) {
      if (now - s.createdAt > 15 * 60_000) this.pullSessions.delete(k);
    }

    const sessionId = crypto.randomBytes(3).toString('hex');
    const pageSize = Math.max(4, Math.min(20, this.opts.state.getConfig().pullPageSize || 8));
    const session: PullSession = { items, pageSize, filter, createdAt: now };
    this.pullSessions.set(sessionId, session);

    const { html, kb } = this.renderPullPage(sessionId, session, 0);
    await this.sendHtml(threadId, html, kb);
  }

  private async handlePullPageSwitch(ctx: Context, sessionId: string, page: number): Promise<void> {
    const session = this.pullSessions.get(sessionId);
    if (!session) {
      await ctx.answerCallbackQuery({ text: '此清單已過期，請重新輸入 /link_topic', show_alert: true });
      return;
    }
    const { html, kb } = this.renderPullPage(sessionId, session, page);
    await ctx.answerCallbackQuery();
    await ctx.editMessageText(html, {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: kb
    });
  }

  private async handlePullSelection(
    ctx: Context,
    sessionId: string,
    idx: number,
    lobbyThreadId?: number
  ): Promise<void> {
    const session = this.pullSessions.get(sessionId);
    const cached = session?.items[idx];
    if (!cached) {
      await ctx.answerCallbackQuery({ text: '此清單已過期，請重新輸入 /link_topic', show_alert: true });
      return;
    }

    const { conv, projectName, originalProjectName, workspacePath } = cached;
    const existing = this.opts.state.getTopicByConversationId(conv.id);
    if (existing) {
      await ctx.answerCallbackQuery({ text: `此對話已綁定在 Topic ${existing.topicId}` });
      return;
    }

    const title = (conv.annotations?.title || conv.state?.summary || conv.id.slice(0, 8))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 48);
    const topicName = buildTopicTitle('IDLE', projectName, title);

    await ctx.answerCallbackQuery({ text: `正在建立 Topic: ${topicName}` });
    const created = await this.bot!.api.createForumTopic(this.getConfiguredChatId(), topicName);

    const readTurns = readTranscriptTurns(conv.id, 0);
    const binding = this.opts.state.upsertTopic({
      topicId: created.message_thread_id,
      conversationId: conv.id,
      projectId: conv.metadata?.projectId,
      projectName,
      originalProjectName,
      workspacePath,
      title,
      state: 'IDLE',
      notifyOnce: false,
      transcriptPath: readTurns.filePath ?? undefined,
      lastSyncedLine: readTurns.totalLines,
      updatedAt: new Date().toISOString()
    });
    this.opts.onStateChanged();

    await this.sendHtml(
      created.message_thread_id,
      `✅ 已綁定本機對話 <b>[${escapeHtml(projectName)}] ${escapeHtml(title)}</b>\n` +
        `• Conversation ID: <code>${conv.id}</code>\n` +
        `• 目前狀態: 💤 <b>IDLE</b>（預設靜音不洗版）\n\n` +
        `輸入 <code>/sync</code> 同步最新對話並進入 ACTIVE，或直接在此傳訊息給 Agent！`
    );

    // Auto-sync the latest 1 turn snapshot while keeping the Topic IDLE
    const latestTurn = readTurns.turns[readTurns.turns.length - 1];
    if (latestTurn) {
      await this.sendTurnToTopic(binding, latestTurn, {
        headerLabel: '🔄 <b>最新一輪對話快照</b>',
        showTgPrompts: false
      });
    }

    // Proactively warn right after linking if the target workspace is not currently open in IDE
    await this.maybeWarnWorkspaceNotOpen(binding, this.resolveWorkspacePath(binding), { skipCooldown: true });

    await this.sendHtml(
      lobbyThreadId,
      `✅ 已建立 Topic：<b>${escapeHtml(topicName)}</b> (ID: <code>${created.message_thread_id}</code>)`
    );
  }

  private getKnownProjects(): KnownProjectItem[] {
    const list: KnownProjectItem[] = [];
    const seenPaths = new Set<string>();
    const seenNames = new Set<string>();

    for (const p of this.opts.state.listProjects()) {
      if (p.workspacePath) seenPaths.add(p.workspacePath);
      if (p.name) seenNames.add(p.name);
      const alias = this.opts.state.getProjectAlias(p.name, p.workspacePath || undefined, p.projectId);
      list.push({
        projectId: p.projectId,
        workspacePath: p.workspacePath || undefined,
        originalName: p.name,
        projectName: alias || p.name,
        alias
      });
    }
    for (const win of this.opts.registry.listInfo()) {
      for (const wp of win.workspacePaths) {
        const originalName = path.basename(wp);
        if (!seenPaths.has(wp) && !seenNames.has(originalName)) {
          seenPaths.add(wp);
          seenNames.add(originalName);
          const alias = this.opts.state.getProjectAlias(originalName, wp);
          list.push({
            workspacePath: wp,
            originalName,
            projectName: alias || originalName,
            alias
          });
        }
      }
    }
    return list;
  }

  private async handleAddCommand(threadId: number | undefined, userId: number, args: string): Promise<void> {
    await this.refreshKnownProjectsFromIde();
    const projects = this.getKnownProjects();

    // One-shot syntax: /new_topic <projectNameOrIndex> <initial prompt>
    if (args) {
      const firstSpace = args.indexOf(' ');
      if (firstSpace > 0) {
        const projQuery = args.slice(0, firstSpace).trim();
        const prompt = args.slice(firstSpace + 1).trim();
        const matched =
          (/^\d+$/.test(projQuery) ? projects[Number(projQuery) - 1] : undefined) ||
          projects.find(
            (p) =>
              p.projectName.toLowerCase().includes(projQuery.toLowerCase()) ||
              p.originalName.toLowerCase().includes(projQuery.toLowerCase())
          );

        const target: PendingAddState = matched
          ? {
              projectId: matched.projectId,
              workspacePath: matched.workspacePath,
              projectName: matched.projectName,
              originalProjectName: matched.originalName,
              createdAt: Date.now()
            }
          : { projectName: projQuery, originalProjectName: projQuery, createdAt: Date.now() };
        await this.createNewConversationAndTopic(threadId, target, prompt);
        return;
      }
    }

    if (projects.length === 0) {
      await this.sendHtml(
        threadId,
        '目前尚無已知專案映射。請先在此大廳執行一次 <code>/link_topic</code>（或開啟 IDE 專案視窗），即可用 <code>/new_topic</code> 建立新對話。'
      );
      return;
    }

    const kb = new InlineKeyboard();
    const topProjects = projects.slice(0, 12);
    const lines = topProjects.map((p, idx) => {
      kb.text(`${idx + 1}`, `addproj:${idx}`);
      if ((idx + 1) % 4 === 0 && idx + 1 < topProjects.length) {
        kb.row();
      }
      const aliasHint = p.alias ? ` <i>(${escapeHtml(p.originalName)})</i>` : '';
      return `<b>${idx + 1}.</b> <b>${escapeHtml(p.projectName)}</b>${aliasHint} ${p.projectId ? '✅' : '⚠️ (將使用預設專案)'}`;
    });

    await this.sendHtml(
      threadId,
      `<b>➕ 選擇要新增對話的專案</b>\n\n${lines.join('\n')}\n\n請點擊下方對應編號繼續：`,
      kb
    );
    // Clear stale pending states
    this.pendingAddByUser.delete(userId);
    this.pendingAliasByUser.delete(userId);
  }

  private async handleAddProjectSelection(ctx: Context, idx: number, threadId?: number): Promise<void> {
    const projects = this.getKnownProjects();
    const picked = projects[idx];
    if (!picked) {
      await ctx.answerCallbackQuery({ text: '專案選項已過期，請重新輸入 /new_topic', show_alert: true });
      return;
    }
    const userId = ctx.from?.id ?? 0;
    this.pendingAliasByUser.delete(userId);
    this.pendingAddByUser.set(userId, {
      projectId: picked.projectId,
      workspacePath: picked.workspacePath,
      projectName: picked.projectName,
      originalProjectName: picked.originalName,
      threadId,
      createdAt: Date.now()
    });
    await ctx.answerCallbackQuery({ text: `已選擇 ${picked.projectName}` });
    await this.sendHtml(
      threadId,
      `已選擇專案 <b>${escapeHtml(picked.projectName)}</b>。\n請直接在此處輸入<b>新對話的第一句提示詞</b>（5 分鐘內有效）：`
    );

    // Proactively warn before the user even sends the first prompt if this project's IDE window is not open
    await this.maybeWarnWorkspacePathNotOpen(threadId, picked.projectName, picked.workspacePath, {
      skipCooldown: true,
      note: '建議在輸入第一句提示詞前先點上方按鈕開啟該專案視窗，避免第一輪修改檔案時 Accept/Reject 或互動面板受限。'
    });
  }

  private async handleAliasCommand(threadId: number | undefined, userId: number, args: string): Promise<void> {
    await this.refreshKnownProjectsFromIde();
    const projects = this.getKnownProjects();

    // One-shot syntax: /alias <projectNameOrIndex> <newAlias | - | reset>
    if (args) {
      const firstSpace = args.indexOf(' ');
      if (firstSpace > 0) {
        const projQuery = args.slice(0, firstSpace).trim();
        const newAlias = args.slice(firstSpace + 1).trim();
        const matched =
          (/^\d+$/.test(projQuery) ? projects[Number(projQuery) - 1] : undefined) ||
          projects.find(
            (p) =>
              p.projectName.toLowerCase().includes(projQuery.toLowerCase()) ||
              p.originalName.toLowerCase().includes(projQuery.toLowerCase())
          );
        if (!matched) {
          await this.sendHtml(threadId, `找不到專案「<code>${escapeHtml(projQuery)}</code>」，請先輸入 <code>/alias</code> 查看編號。`);
          return;
        }
        await this.applyProjectAlias(
          threadId,
          {
            threadId,
            projectId: matched.projectId,
            workspacePath: matched.workspacePath,
            originalName: matched.originalName,
            currentDisplayName: matched.projectName,
            createdAt: Date.now()
          },
          newAlias
        );
        return;
      }
    }

    if (projects.length === 0) {
      await this.sendHtml(
        threadId,
        '目前尚無已知專案清單。請先執行一次 <code>/link_topic</code> 或確認 Antigravity IDE 視窗已開啟專案。'
      );
      return;
    }

    const kb = new InlineKeyboard();
    const topProjects = projects.slice(0, 12);
    const lines = topProjects.map((p, idx) => {
      kb.text(`${idx + 1}`, `aliasproj:${idx}`);
      if ((idx + 1) % 4 === 0 && idx + 1 < topProjects.length) {
        kb.row();
      }
      return p.alias
        ? `<b>${idx + 1}.</b> <b>${escapeHtml(p.alias)}</b> <i>(原名: ${escapeHtml(p.originalName)})</i>`
        : `<b>${idx + 1}.</b> <b>${escapeHtml(p.originalName)}</b>`;
    });

    await this.sendHtml(
      threadId,
      `<b>🏷️ 選擇要設定別名的專案</b>\n\n${lines.join('\n')}\n\n請點擊下方對應編號繼續：`,
      kb
    );
    this.pendingAliasByUser.delete(userId);
    this.pendingAddByUser.delete(userId);
  }

  private async handleAliasProjectSelection(ctx: Context, idx: number, threadId?: number): Promise<void> {
    const projects = this.getKnownProjects();
    const picked = projects[idx];
    if (!picked) {
      await ctx.answerCallbackQuery({ text: '專案選項已過期，請重新輸入 /alias', show_alert: true });
      return;
    }
    const userId = ctx.from?.id ?? 0;
    this.pendingAddByUser.delete(userId);
    this.pendingAliasByUser.set(userId, {
      threadId,
      projectId: picked.projectId,
      workspacePath: picked.workspacePath,
      originalName: picked.originalName,
      currentDisplayName: picked.projectName,
      createdAt: Date.now()
    });
    await ctx.answerCallbackQuery({ text: `已選擇 ${picked.projectName}` });
    await this.sendHtml(
      threadId,
      `已選擇專案 <b>${escapeHtml(picked.originalName)}</b>${picked.alias ? `（目前別名：<b>${escapeHtml(picked.alias)}</b>）` : ''}。\n` +
        `請直接輸入新的專案別名（輸入 <code>-</code> 或 <code>reset</code> 可還原原名，5 分鐘內有效）：`
    );
  }

  private async applyProjectAlias(
    threadId: number | undefined,
    target: PendingAliasState,
    rawAlias: string
  ): Promise<void> {
    const clean = rawAlias.replace(/[\r\n]/g, ' ').trim().slice(0, 32);
    const { displayName, updatedTopics } = this.opts.state.setProjectAlias(
      {
        projectId: target.projectId,
        workspacePath: target.workspacePath,
        originalName: target.originalName
      },
      clean
    );
    this.opts.onStateChanged();

    // Immediately rename all bound Topics belonging to this project
    for (const topic of updatedTopics) {
      await this.updateTopicTitle(topic);
    }

    const isReset = displayName === target.originalName;
    const renameNote =
      updatedTopics.length > 0 ? `\n• 已同步更新 <b>${updatedTopics.length}</b> 個已綁定 Topic 標題。` : '';

    await this.sendHtml(
      threadId,
      isReset
        ? `✅ 已還原專案名稱為原名 <b>${escapeHtml(target.originalName)}</b>。${renameNote}`
        : `✅ 已將專案 <code>${escapeHtml(target.originalName)}</code> 的別名設為 <b>${escapeHtml(displayName)}</b>！${renameNote}`
    );
  }

  private async handleUnlinkCommand(targetTopicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(targetTopicId);
    if (!topic) {
      await this.sendHtml(targetTopicId, `Topic <code>${targetTopicId}</code> 目前沒有綁定紀錄。`);
      return;
    }

    this.clearProgressMessage(targetTopicId);
    this.activeInteractionByTopic.delete(targetTopicId);
    this.pendingWriteInByTopic.delete(targetTopicId);
    this.pendingAgentCmdByTopic.delete(targetTopicId);
    this.pendingRemoteNoteByTopic.delete(targetTopicId);
    this.opts.state.removeTopic(targetTopicId);
    this.opts.onStateChanged();

    let deletedTopic = false;
    try {
      await this.bot!.api.deleteForumTopic(this.getConfiguredChatId(), targetTopicId);
      deletedTopic = true;
    } catch (err) {
      this.opts.logger.warn('Could not delete forum topic after unlink', {
        targetTopicId,
        error: err instanceof Error ? err.message : String(err)
      });
    }

    if (!deletedTopic) {
      await this.sendHtml(
        targetTopicId,
        `🔓 已解除綁定 <b>[${escapeHtml(topic.projectName)}] ${escapeHtml(topic.title)}</b>（本機對話已保留；Bot 無權限自動刪除此 Topic，可手動刪除）。`
      );
    }
  }

  private async isConversationRunning(conversationId: string, workspacePath?: string): Promise<boolean> {
    try {
      const conv = (await this.opts.registry.callWindowRpc(
        'ide:getConversation',
        { conversationId },
        { workspacePath, timeoutMs: 3000 }
      )) as ConversationRecord | undefined;
      return conv?.state?.runState === 'RUN_STATE_RUNNING';
    } catch {
      return false;
    }
  }

  private async handleDeleteTopicCommand(targetTopicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(targetTopicId);
    if (!topic) {
      await this.sendHtml(targetTopicId, `Topic <code>${targetTopicId}</code> 目前沒有綁定紀錄。`);
      return;
    }

    const workspacePath = this.resolveWorkspacePath(topic);
    if (await this.isConversationRunning(topic.conversationId, workspacePath)) {
      await this.sendHtml(
        targetTopicId,
        '⚠️ 此對話的 Agent 目前仍在執行中，無法刪除。\n請先輸入 <code>/stop</code> 中斷任務後再執行 <code>/delete_topic</code>。'
      );
      return;
    }

    const now = Date.now();
    for (const [k, v] of this.deleteConfirmCache.entries()) {
      if (now - v.createdAt > 5 * 60_000) this.deleteConfirmCache.delete(k);
    }

    const key = crypto.randomBytes(4).toString('hex');
    this.deleteConfirmCache.set(key, {
      key,
      topicId: topic.topicId,
      conversationId: topic.conversationId,
      projectName: topic.projectName,
      title: topic.title,
      createdAt: now
    });

    const kb = new InlineKeyboard()
      .text('🗑️ 永久刪除（本機＋Topic）', `del:perm:${key}`)
      .row()
      .text('📦 改為封存（Archive＋刪 Topic）', `del:arch:${key}`)
      .row()
      .text('❌ 取消', `del:cancel:${key}`);

    await this.sendHtml(
      targetTopicId,
      `⚠️ <b>確認刪除本機對話與此 Topic？</b>\n` +
        `• 專案：<b>[${escapeHtml(topic.projectName)}]</b>\n` +
        `• 對話：<b>${escapeHtml(topic.title)}</b>\n` +
        `• ID：<code>${topic.conversationId}</code>\n\n` +
        `<i>「永久刪除」將徹底清空本機對話且無法復原；若想留存紀錄僅從清單隱藏，請選「改為封存」。（60 秒內有效）</i>`,
      kb
    );
  }

  private async handleDeleteTopicCallback(ctx: Context, data: string): Promise<void> {
    const [, action, key] = data.split(':');
    const entry = key ? this.deleteConfirmCache.get(key) : undefined;
    if (!entry) {
      await ctx.answerCallbackQuery({ text: '此刪除確認已過期或已處理', show_alert: true });
      return;
    }

    if (action === 'cancel') {
      this.deleteConfirmCache.delete(key);
      await ctx.answerCallbackQuery({ text: '已取消刪除' });
      try {
        await ctx.editMessageText('❌ 已取消刪除操作（本機對話與此 Topic 皆已保留）。', {
          parse_mode: 'HTML',
          reply_markup: undefined
        });
      } catch {
        // ignore
      }
      return;
    }

    if (Date.now() - entry.createdAt > 60_000) {
      this.deleteConfirmCache.delete(key);
      await ctx.answerCallbackQuery({ text: '已超過 60 秒確認時限，請重新輸入 /delete_topic', show_alert: true });
      try {
        await ctx.editMessageText('⌛ 刪除確認已逾時取消，若仍需刪除請重新輸入 <code>/delete_topic</code>。', {
          parse_mode: 'HTML',
          reply_markup: undefined
        });
      } catch {
        // ignore
      }
      return;
    }

    if (action !== 'perm' && action !== 'arch') return;

    const topic = this.opts.state.getTopicById(entry.topicId);
    const workspacePath = topic ? this.resolveWorkspacePath(topic) : undefined;

    if (await this.isConversationRunning(entry.conversationId, workspacePath)) {
      await ctx.answerCallbackQuery({
        text: '此對話仍在執行中，請先 /stop 再刪除',
        show_alert: true
      });
      return;
    }

    this.deleteConfirmCache.delete(key);

    try {
      const rpcMethod = action === 'perm' ? 'ide:deleteConversation' : 'ide:archiveConversation';
      await this.opts.registry.callWindowRpc(
        rpcMethod,
        { conversationId: entry.conversationId },
        { workspacePath, timeoutMs: 12_000 }
      );
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: `操作失敗：${err instanceof Error ? err.message.slice(0, 100) : 'unknown'}`,
        show_alert: true
      });
      return;
    }

    this.clearProgressMessage(entry.topicId);
    this.activeInteractionByTopic.delete(entry.topicId);
    this.pendingWriteInByTopic.delete(entry.topicId);
    this.pendingAgentCmdByTopic.delete(entry.topicId);
    this.pendingRemoteNoteByTopic.delete(entry.topicId);
    this.opts.state.removeTopic(entry.topicId);
    this.opts.onStateChanged();

    await ctx.answerCallbackQuery({
      text: action === 'perm' ? '🗑️ 已永久刪除本機對話與 Topic' : '📦 已封存本機對話並刪除 Topic'
    });

    let deletedTopic = false;
    try {
      await this.bot!.api.deleteForumTopic(this.getConfiguredChatId(), entry.topicId);
      deletedTopic = true;
    } catch (err) {
      this.opts.logger.warn('Could not delete forum topic after delete_topic', {
        topicId: entry.topicId,
        error: err instanceof Error ? err.message : String(err)
      });
    }

    if (!deletedTopic) {
      try {
        await ctx.editMessageText(
          action === 'perm'
            ? `🗑️ 已永久刪除本機對話 <b>[${escapeHtml(entry.projectName)}] ${escapeHtml(entry.title)}</b>（Bot 無權限自動刪除此 Topic，可手動刪除）。`
            : `📦 已封存本機對話 <b>[${escapeHtml(entry.projectName)}] ${escapeHtml(entry.title)}</b>（Bot 無權限自動刪除此 Topic，可手動刪除）。`,
          { parse_mode: 'HTML', reply_markup: undefined }
        );
      } catch {
        // ignore
      }
    }

    // Leave a concise audit record in the Control Lobby
    const lobbyTopicId = this.opts.state.getSyncMap().lobbyTopicId;
    const label = `[${escapeHtml(entry.projectName)}] ${escapeHtml(entry.title)}`;
    const shortId = escapeHtml(entry.conversationId.slice(0, 8));
    await this.sendHtml(
      lobbyTopicId,
      action === 'perm'
        ? `🗑️ 已永久刪除本機對話與 Topic：<b>${label}</b> (<code>${shortId}</code>)`
        : `📦 已封存本機對話並刪除 Topic：<b>${label}</b> (<code>${shortId}</code>)`
    );
  }

  private async createNewConversationAndTopic(
    lobbyThreadId: number | undefined,
    proj: PendingAddState,
    initialPrompt: string
  ): Promise<void> {
    const shortTitle = initialPrompt.replace(/\s+/g, ' ').trim().slice(0, 32) || 'New Chat';
    const payload: Record<string, unknown> = {
      title: shortTitle,
      prompt: [{ text: initialPrompt }]
    };
    if (proj.projectId) {
      payload.projectId = proj.projectId;
    }

    try {
      const res = (await this.opts.registry.callWindowRpc('ide:createConversation', payload, {
        workspacePath: proj.workspacePath
      })) as { conversation?: ConversationRecord };

      const conv = res.conversation;
      if (!conv?.id) {
        throw new Error('CreateConversation 未回傳 conversation.id');
      }

      const topicName = buildTopicTitle('ACTIVE', proj.projectName, shortTitle);
      const created = await this.bot!.api.createForumTopic(this.getConfiguredChatId(), topicName);
      const mins = this.opts.state.getConfig().activeTimeoutMinutes;

      const createdTopic = this.opts.state.upsertTopic({
        topicId: created.message_thread_id,
        conversationId: conv.id,
        projectId: conv.metadata?.projectId ?? proj.projectId,
        projectName: proj.projectName,
        originalProjectName: proj.originalProjectName ?? proj.projectName,
        workspacePath: proj.workspacePath,
        title: shortTitle,
        state: 'ACTIVE',
        activeUntil: new Date(Date.now() + mins * 60_000).toISOString(),
        notifyOnce: false,
        lastSyncedLine: 0,
        updatedAt: new Date().toISOString()
      });
      this.opts.state.recordTgPrompt(created.message_thread_id, initialPrompt);
      this.opts.onStateChanged();

      // Best-effort: bring the new conversation to foreground so CDP approval/review polling aligns immediately
      void this.opts.registry
        .callWindowRpc('ide:openConversation', { conversationId: conv.id }, { workspacePath: proj.workspacePath, timeoutMs: 4000 })
        .catch(() => undefined);

      await this.sendHtml(
        created.message_thread_id,
        `🚀 已建立新對話並進入 <b>ACTIVE</b> 同步（${mins} 分鐘）\n` +
          `• 專案: <b>${escapeHtml(proj.projectName)}</b>\n` +
          `• Conversation ID: <code>${conv.id}</code>\n` +
          `• 初始提示詞: <blockquote>${escapeHtml(initialPrompt.slice(0, 400))}</blockquote>`
      );

      await this.maybeWarnWorkspaceNotOpen(createdTopic, this.resolveWorkspacePath(createdTopic));

      await this.sendHtml(
        lobbyThreadId,
        `✅ 已於 <b>${escapeHtml(proj.projectName)}</b> 建立新對話並開好 Topic：<b>${escapeHtml(topicName)}</b>`
      );
    } catch (err) {
      await this.sendHtml(
        lobbyThreadId,
        `❌ 建立新對話失敗：<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`
      );
    }
  }

  async sendHostUserPrompt(topicId: number, promptText: string, label = '💻 <b>你（主機端）：</b>'): Promise<void> {
    const clean = promptText.trim();
    if (!clean) return;
    const clipped = clean.length > 500 ? clean.slice(0, 497) + '...' : clean;
    await this.sendHtml(topicId, `${label}\n<blockquote>${escapeHtml(clipped)}</blockquote>`);
  }

  private async sendTurnToTopic(
    topic: TopicBinding,
    turn: TranscriptTurn,
    options?: {
      headerLabel?: string;
      showTgPrompts?: boolean;
    }
  ): Promise<void> {
    if (turn.userText) {
      const fromTg = this.opts.state.isTgSentPrompt(topic.topicId, turn.userText);
      if (!fromTg) {
        const label = options?.headerLabel
          ? `${options.headerLabel}\n💻 <b>你（主機端）：</b>`
          : '💻 <b>你（主機端）：</b>';
        await this.sendHostUserPrompt(topic.topicId, turn.userText, label);
      } else if (options?.showTgPrompts) {
        const label = options?.headerLabel ? `${options.headerLabel}\n📱 <b>你：</b>` : '📱 <b>你：</b>';
        await this.sendHostUserPrompt(topic.topicId, turn.userText, label);
      } else if (options?.headerLabel && !turn.assistantText) {
        await this.sendHtml(topic.topicId, options.headerLabel);
      }
    }

    if (turn.assistantText) {
      // Only prepend headerLabel on assistant reply if we did not already display it on the user prompt
      const headerUsedOnUser =
        Boolean(turn.userText) &&
        (!this.opts.state.isTgSentPrompt(topic.topicId, turn.userText!) || Boolean(options?.showTgPrompts));
      const headerHtml = options?.headerLabel && !headerUsedOnUser ? `${options.headerLabel}\n\n` : undefined;
      await this.sendMarkdownReply(topic.topicId, turn.assistantText, {
        consumeNotifyOnce: false,
        imagePaths: extractLocalImagePaths(turn.assistantText),
        headerHtml
      });
    }
  }

  private async handleTopicSync(topicId: number, count = 1): Promise<void> {
    const topic = this.opts.state.getTopicById(topicId);
    if (!topic) {
      await this.sendHtml(topicId, '此 Topic 尚未綁定任何 Antigravity 對話。');
      return;
    }

    // Advance cursor BEFORE activating so SyncWatcher cannot race during await updateTopicTitle()
    const fullRead = readTranscriptTurns(topic.conversationId, 0, topic.transcriptPath);
    this.opts.state.updateTopicCursor(topicId, fullRead.totalLines, fullRead.filePath ?? undefined);

    const wasIdle = topic.state !== 'ACTIVE';
    this.opts.state.activateTopic(topicId);
    this.opts.onStateChanged();
    if (wasIdle) {
      await this.updateTopicTitle(topic);
    }

    const workspacePath = this.resolveWorkspacePath(topic);
    // Best-effort: switch IDE chat pane to the synced conversation so CDP polling aligns immediately
    if (this.opts.registry.getCount() > 0) {
      void this.opts.registry
        .callWindowRpc(
          'ide:openConversation',
          { conversationId: topic.conversationId },
          { workspacePath, timeoutMs: 4000 }
        )
        .catch(() => undefined);
    }

    if (fullRead.turns.length === 0) {
      await this.sendHtml(
        topicId,
        `💬 已進入 <b>ACTIVE</b> 同步模式（${this.opts.state.getConfig().activeTimeoutMinutes} 分鐘），目前此對話尚無內容。`
      );
      await this.maybeWarnWorkspaceNotOpen(topic, workspacePath, { skipCooldown: true });
      return;
    }

    const safeCount = Math.max(1, Math.min(10, count));
    const slice = fullRead.turns.slice(-safeCount);
    const total = slice.length;

    for (let i = 0; i < total; i++) {
      const turn = slice[i];
      const headerLabel =
        total > 1 ? `🔄 <b>同步對話 (${i + 1}/${total})</b>` : undefined;
      await this.sendTurnToTopic(topic, turn, {
        headerLabel,
        showTgPrompts: total > 1
      });
    }

    await this.maybeWarnWorkspaceNotOpen(topic, workspacePath, { skipCooldown: true });
  }

  private async forwardUserPromptToIde(topic: TopicBinding, prompt: string, customAck?: string): Promise<void> {
    const wasIdle = topic.state !== 'ACTIVE';
    const prevLine = topic.lastSyncedLine ?? 0;

    // Read & advance cursor BEFORE activating so SyncWatcher never races during await calls
    const before = readTranscriptEvents(topic.conversationId, 0, topic.transcriptPath);
    const missedTurns =
      wasIdle && before.totalLines > prevLine
        ? readTranscriptTurns(topic.conversationId, prevLine, topic.transcriptPath).turns.length
        : 0;
    if (before.totalLines > prevLine) {
      this.opts.state.updateTopicCursor(topic.topicId, before.totalLines, before.filePath ?? undefined);
    }

    // Record prompt hash before activating/sending so host-prompt sync never echoes Telegram prompts
    this.opts.state.recordTgPrompt(topic.topicId, prompt);

    this.opts.state.activateTopic(topic.topicId);
    this.opts.onStateChanged();
    if (wasIdle) {
      await this.updateTopicTitle(topic);
    }

    if (missedTurns > 0) {
      const suggest = Math.min(missedTurns + 1, 10);
      await this.sendHtml(
        topic.topicId,
        `ℹ️ 此對話在 IDLE 期間於主機端新增了 <b>${missedTurns}</b> 輪對話（如需回顧可輸入 <code>/sync ${suggest}</code>）。`
      );
    }

    try {
      const workspacePath = this.resolveWorkspacePath(topic);
      await this.maybeWarnWorkspaceNotOpen(topic, workspacePath);

      this.opts.logger.info('Forwarding Telegram prompt to IDE', {
        topicId: topic.topicId,
        conversationId: topic.conversationId,
        promptLen: prompt.length
      });
      const result = (await this.opts.registry.callWindowRpc(
        'ide:sendToConversation',
        { conversationId: topic.conversationId, prompt },
        { workspacePath, timeoutMs: 25_000 }
      )) as { sent?: boolean; verified?: boolean; method?: string; detail?: string } | undefined;

      this.opts.logger.info('IDE sendToConversation completed', {
        topicId: topic.topicId,
        conversationId: topic.conversationId,
        verified: result?.verified,
        method: result?.method,
        detail: result?.detail
      });

      if (result && result.verified === false) {
        await this.sendHtml(
          topic.topicId,
          `⚠️ 已嘗試送出至 IDE，但尚未偵測到對話進入執行狀態（<code>${escapeHtml(result.detail || 'unverified')}</code>）。\n請確認電腦端 Antigravity IDE 聊天面板是否開啟，或檢查 <code>daemon.log</code>。`
        );
      } else {
        await this.upsertProgressMessage(topic.topicId, customAck || '⏳ 已送入 Antigravity IDE，等待 Agent 回覆...');
      }
    } catch (err) {
      this.opts.logger.error('Failed to forward prompt to IDE', {
        topicId: topic.topicId,
        conversationId: topic.conversationId,
        error: err instanceof Error ? err.message : String(err)
      });
      await this.sendHtml(
        topic.topicId,
        `❌ 無法送出訊息到 Antigravity IDE：<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`
      );
    }
  }

  private async handleTopicDiff(topicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(topicId);
    if (!topic) {
      await this.sendHtml(topicId, '此 Topic 尚未綁定任何 Antigravity 對話。');
      return;
    }

    const workspacePath = this.resolveWorkspacePath(topic);
    const changes = extractLatestTurnChanges(topic.conversationId, workspacePath, topic.transcriptPath);
    if (changes.files.length === 0) {
      await this.sendHtml(topicId, '✅ 本輪對話沒有對工作區檔案進行更動。');
      return;
    }

    await this.sendTurnChangeReviewCard(topic, changes);
  }

  private renderReviewCard(
    topic: TopicBinding,
    changes: TurnChangesSummary,
    cardKey: string
  ): { html: string; kb?: InlineKeyboard } {
    const alreadyReviewed =
      topic.lastReviewedTurnLine !== undefined && topic.lastReviewedTurnLine === changes.turnLine;

    const fileLines = changes.files.slice(0, 15).map((f) => {
      const plus = f.addedLines > 0 ? `+${f.addedLines}` : '';
      const minus = f.removedLines > 0 ? `-${f.removedLines}` : '';
      const delta = [plus, minus].filter(Boolean).join(' ') || '+0';
      return `${delta.padEnd(9)} ${f.displayPath}`;
    });
    if (changes.files.length > 15) {
      fileLines.push(`... (+${changes.files.length - 15} more files)`);
    }

    const totalParts = [
      changes.totalAdded > 0 ? `+${changes.totalAdded}` : '',
      changes.totalRemoved > 0 ? `-${changes.totalRemoved}` : ''
    ].filter(Boolean);
    const header = `<b>📝 本輪更動</b>（${changes.files.length} files · <code>${totalParts.join(' ') || '+0'}</code>）`;
    const summaryBlock = `<pre><code>${escapeHtml(fileLines.join('\n'))}</code></pre>`;

    const reviewedBadge = alreadyReviewed
      ? topic.lastReviewDecision === 'accepted'
        ? '\n\n✅ <b>本輪更動已確認套用 (Accept All)</b>'
        : topic.lastReviewDecision === 'rejected'
          ? '\n\n❌ <b>本輪更動已還原 (Reject All)</b>'
          : '\n\n💻 <b>本輪更動已於電腦端處理完成</b>'
      : '';

    const kb = new InlineKeyboard();
    const hasDiffFile = Boolean(changes.cleanDiff.trim() || changes.unifiedDiff.trim());
    if (hasDiffFile) {
      kb.text('📄 下載本輪 Diff 檔', `diff:file:${cardKey}`);
    }
    if (!alreadyReviewed) {
      if (hasDiffFile) kb.row();
      kb.text('✅ Accept All', `diff:accept:${cardKey}`).text('❌ Reject All', `diff:reject:${cardKey}`);
    }

    return {
      html: `${header}\n${summaryBlock}${reviewedBadge}`,
      kb: hasDiffFile || !alreadyReviewed ? kb : undefined
    };
  }

  async sendTurnChangeReviewCard(topic: TopicBinding, changes: TurnChangesSummary): Promise<void> {
    if (!this.bot || changes.files.length === 0) return;

    const now = Date.now();
    for (const [k, v] of this.reviewCardCache.entries()) {
      if (now - v.createdAt > 30 * 60_000) this.reviewCardCache.delete(k);
    }

    const cardKey = crypto.randomBytes(4).toString('hex');
    const cacheEntry = {
      topicId: topic.topicId,
      projectName: topic.projectName,
      changes,
      messageId: undefined as number | undefined,
      createdAt: now
    };
    this.reviewCardCache.set(cardKey, cacheEntry);

    const { html, kb } = this.renderReviewCard(topic, changes, cardKey);
    const msgId = await this.sendHtml(topic.topicId, html, kb);
    if (msgId) {
      cacheEntry.messageId = msgId;
    }

    const alreadyReviewed =
      topic.lastReviewedTurnLine !== undefined && topic.lastReviewedTurnLine === changes.turnLine;
    if (!alreadyReviewed && msgId) {
      // Probe immediately whether the IDE currently shows an Accept/Reject review bar
      let sawBar = false;
      try {
        const workspacePath = this.resolveWorkspacePath(topic);
        const probe = (await this.opts.registry.callWindowRpc(
          'ide:inspectPendingReview',
          { conversationId: topic.conversationId },
          { workspacePath, timeoutMs: 2500 }
        )) as { available?: boolean; hasPending?: boolean; skippedBusy?: boolean; skippedMismatch?: boolean } | undefined;
        sawBar = Boolean(probe?.available && !probe.skippedBusy && !probe.skippedMismatch && probe?.hasPending);
      } catch {
        sawBar = false;
      }
      this.activeReviewByTopic.set(topic.topicId, {
        cardKey,
        turnLine: changes.turnLine,
        sawIdeReviewBar: sawBar
      });
    }
  }

  async pollTopicReviewStatus(topic: TopicBinding): Promise<void> {
    if (!this.bot || this.opts.registry.getCount() === 0) return;
    const active = this.activeReviewByTopic.get(topic.topicId);
    if (!active) return;

    const cached = this.reviewCardCache.get(active.cardKey);
    if (!cached || !cached.messageId) {
      this.activeReviewByTopic.delete(topic.topicId);
      return;
    }

    if (topic.lastReviewedTurnLine !== undefined && topic.lastReviewedTurnLine === active.turnLine) {
      this.activeReviewByTopic.delete(topic.topicId);
      return;
    }

    const workspacePath = this.resolveWorkspacePath(topic);
    let probe:
      | { available?: boolean; hasPending?: boolean; skippedBusy?: boolean; skippedMismatch?: boolean }
      | undefined;
    try {
      probe = (await this.opts.registry.callWindowRpc(
        'ide:inspectPendingReview',
        { conversationId: topic.conversationId },
        { workspacePath, timeoutMs: 2500 }
      )) as
        | { available?: boolean; hasPending?: boolean; skippedBusy?: boolean; skippedMismatch?: boolean }
        | undefined;
    } catch {
      return;
    }

    if (!probe?.available || probe.skippedBusy || probe.skippedMismatch) return;
    if (probe.hasPending) {
      active.sawIdeReviewBar = true;
      return;
    }

    // Only auto-resolve when we actually observed the IDE review bar previously and now it disappeared
    if (!active.sawIdeReviewBar) return;

    this.activeReviewByTopic.delete(topic.topicId);
    if (Number.isFinite(active.turnLine)) {
      this.opts.state.markTurnReviewed(topic.topicId, active.turnLine, 'desktop');
      this.opts.onStateChanged();
    }

    const refreshedTopic = this.opts.state.getTopicById(topic.topicId) ?? topic;
    const { html, kb } = this.renderReviewCard(refreshedTopic, cached.changes, active.cardKey);
    try {
      await this.bot.api.editMessageText(this.getConfiguredChatId(), cached.messageId, html, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: kb
      });
    } catch {
      // ignore if message unchanged or deleted
    }
  }

  private async handleDownloadReviewDiff(ctx: Context, cardKey: string): Promise<void> {
    const cached = this.reviewCardCache.get(cardKey);
    if (!cached) {
      await ctx.answerCallbackQuery({ text: '此卡片快取已過期，請輸入 /diff 重新載入', show_alert: true });
      return;
    }

    const content = cached.changes.cleanDiff.trim() || cached.changes.unifiedDiff.trim();
    if (!content) {
      await ctx.answerCallbackQuery({ text: '本輪沒有可供下載的差異內容', show_alert: true });
      return;
    }

    await ctx.answerCallbackQuery({ text: '正在傳送 Diff 檔案...' });
    const chatId = this.getConfiguredChatId();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    await this.bot!.api.sendDocument(
      chatId,
      new InputFile(Buffer.from(content + '\n', 'utf8'), `${cached.projectName}-${stamp}.diff`),
      {
        message_thread_id: cached.topicId,
        caption: `📄 本輪程式更動 (${cached.changes.files.length} files)`
      }
    );
  }

  private async handleDiffDecision(
    ctx: Context,
    cardKey: string,
    action: 'accept' | 'reject'
  ): Promise<void> {
    const cached = this.reviewCardCache.get(cardKey);
    const threadId = ctx.callbackQuery?.message?.message_thread_id;
    const targetTopicId = cached?.topicId ?? threadId;
    if (!targetTopicId) {
      await ctx.answerCallbackQuery({ text: '找不到對應的 Topic', show_alert: true });
      return;
    }

    const topic = this.opts.state.getTopicById(targetTopicId);
    if (!topic) {
      await ctx.answerCallbackQuery({ text: '此 Topic 尚未綁定對話', show_alert: true });
      return;
    }

    const workspacePath = this.resolveWorkspacePath(topic);
    const changes =
      cached?.changes ?? extractLatestTurnChanges(topic.conversationId, workspacePath, topic.transcriptPath);
    const turnLine = changes.turnLine;

    if (
      Number.isFinite(turnLine) &&
      topic.lastReviewedTurnLine !== undefined &&
      topic.lastReviewedTurnLine === turnLine
    ) {
      const label = topic.lastReviewDecision === 'accepted' ? '已確認套用' : '已還原';
      await ctx.answerCallbackQuery({ text: `本輪更動已處理過（${label}），不重複執行` });
      return;
    }

    const method = action === 'accept' ? 'ide:acceptAllChanges' : 'ide:rejectAllChanges';
    await this.opts.registry.callWindowRpc(method, { conversationId: topic.conversationId }, { workspacePath });

    if (Number.isFinite(turnLine)) {
      this.opts.state.markTurnReviewed(targetTopicId, turnLine, action === 'accept' ? 'accepted' : 'rejected');
      this.activeReviewByTopic.delete(targetTopicId);
      this.opts.onStateChanged();
    }

    await ctx.answerCallbackQuery({
      text: action === 'accept' ? '✅ 已觸發 IDE Accept All' : '❌ 已觸發 IDE Reject All'
    });

    // Re-render full HTML card so <b> and <pre><code> formatting is 100% preserved!
    const refreshedTopic = this.opts.state.getTopicById(targetTopicId) ?? topic;
    const { html, kb } = this.renderReviewCard(refreshedTopic, changes, cardKey);

    try {
      await ctx.editMessageText(html, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: kb
      });
    } catch {
      await this.sendHtml(targetTopicId, html, kb);
    }
  }

  async pollTopicInteraction(topic: TopicBinding): Promise<void> {
    if (!this.bot || this.opts.registry.getCount() === 0) return;

    const workspacePath = this.resolveWorkspacePath(topic);
    const activeKey = this.activeInteractionByTopic.get(topic.topicId);
    const activeEntry = activeKey ? this.interactionCardCache.get(activeKey) : undefined;

    // Gate 1: Only inspect CDP interaction DOM while this specific conversation is actually RUNNING!
    // This ensures 0% interference with other non-remote desktop conversations in the same IDE window.
    let runState = 'UNKNOWN';
    try {
      const conv = (await this.opts.registry.callWindowRpc(
        'ide:getConversation',
        { conversationId: topic.conversationId },
        { workspacePath, timeoutMs: 2500 }
      )) as ConversationRecord | undefined;
      runState = conv?.state?.runState || 'UNKNOWN';
    } catch {
      return;
    }

    if (runState !== 'RUN_STATE_RUNNING') {
      if (activeEntry && !activeEntry.resolved) {
        activeEntry.resolved = true;
        activeEntry.resolvedLabel = '💻 <b>已於電腦端處理完成</b>';
        await this.updateInteractionCardMessage(activeEntry);
      }
      if (activeKey) {
        this.activeInteractionByTopic.delete(topic.topicId);
        this.pendingWriteInByTopic.delete(topic.topicId);
      }
      return;
    }

    let res:
      | { available?: boolean; card?: PendingInteractionCard | null; skippedBusy?: boolean; skippedMismatch?: boolean }
      | undefined;
    try {
      res = (await this.opts.registry.callWindowRpc(
        'ide:inspectInteraction',
        { conversationId: topic.conversationId },
        { workspacePath, timeoutMs: 3000 }
      )) as
        | { available?: boolean; card?: PendingInteractionCard | null; skippedBusy?: boolean; skippedMismatch?: boolean }
        | undefined;
    } catch {
      return;
    }

    if (!res?.available || res.skippedBusy || res.skippedMismatch) return;
    const card = res.card ?? null;

    // Case 1: No card visible in IDE now -> if Telegram had an unresolved card, user handled it on desktop!
    if (!card) {
      if (activeEntry && !activeEntry.resolved) {
        activeEntry.resolved = true;
        activeEntry.resolvedLabel = '💻 <b>已於電腦端處理完成</b>';
        await this.updateInteractionCardMessage(activeEntry);
      }
      if (activeKey) {
        this.activeInteractionByTopic.delete(topic.topicId);
        this.pendingWriteInByTopic.delete(topic.topicId);
      }
      return;
    }

    // Case 2: Same card still waiting -> nothing to do
    if (activeEntry && activeEntry.card.fingerprint === card.fingerprint) {
      return;
    }

    this.opts.logger.info('Detected native IDE interaction card via CDP', {
      topicId: topic.topicId,
      conversationId: topic.conversationId,
      kind: card.kind,
      optionsCount: card.options.length,
      multiSelect: card.multiSelect,
      fingerprint: card.fingerprint
    });

    // Case 3: New card appeared (or stepped to next question)!
    if (activeEntry && !activeEntry.resolved) {
      activeEntry.resolved = true;
      activeEntry.resolvedLabel = '✅ <b>已進入下一步</b>';
      await this.updateInteractionCardMessage(activeEntry);
    }

    // Prune stale cached cards (> 60 min)
    const now = Date.now();
    for (const [k, v] of this.interactionCardCache.entries()) {
      if (now - v.createdAt > 60 * 60_000) this.interactionCardCache.delete(k);
    }

    // Promote IDLE -> ACTIVE when triggered via Notify-Once
    if (topic.state !== 'ACTIVE') {
      this.opts.state.activateTopic(topic.topicId);
      await this.updateTopicTitle(topic);
      this.opts.onStateChanged();
    } else {
      this.opts.state.activateTopic(topic.topicId);
    }

    this.clearProgressMessage(topic.topicId);
    this.pendingWriteInByTopic.delete(topic.topicId);

    const cardKey = crypto.randomBytes(4).toString('hex');
    const entry: InteractionCardEntry = {
      cardKey,
      topicId: topic.topicId,
      conversationId: topic.conversationId,
      card,
      selectedIndices: card.options.filter((o) => o.checked).map((o) => o.index),
      resolved: false,
      createdAt: now
    };
    this.interactionCardCache.set(cardKey, entry);
    this.activeInteractionByTopic.set(topic.topicId, cardKey);

    const cfg = this.opts.state.getConfig();
    let mentionPrefix = '';
    // Ping with @username when Notify-Once is armed, but DO NOT consume it here —
    // keep Notify-Once armed until the turn finishes with its final assistant reply.
    if (this.opts.state.isNotifyOnceArmed(topic.topicId)) {
      mentionPrefix = `${buildMentionHtml(cfg.telegramUsername, cfg.telegramUserId)} 🔔\n`;
    }

    const { html, kb } = this.renderInteractionCard(entry, mentionPrefix);
    const msgId = await this.sendHtml(topic.topicId, html, kb);
    if (msgId) {
      entry.messageId = msgId;
    }
  }

  private renderInteractionCard(
    entry: InteractionCardEntry,
    mentionPrefix = ''
  ): { html: string; kb?: InlineKeyboard } {
    const { card } = entry;
    const title =
      card.kind === 'approval'
        ? '🔐 <b>權限確認請求</b>'
        : card.kind === 'question'
          ? `❓ <b>Agent 提問確認</b>${card.multiSelect ? '（可複選）' : ''}`
          : '⚡ <b>等待確認操作</b>';

    const promptBlock = card.promptText
      ? `\n<blockquote>${escapeHtml(card.promptText)}</blockquote>`
      : '';

    const optionLines = card.options.map((opt) => {
      const checkedMark = card.multiSelect ? (entry.selectedIndices.includes(opt.index) ? '☑ ' : '⬜ ') : '';
      const wiNote = opt.isWriteIn ? ' <i>(可附說明)</i>' : '';
      return `${checkedMark}<b>${escapeHtml(opt.badge)}.</b> ${escapeHtml(opt.label)}${wiNote}`;
    });

    const optionsBlock = optionLines.length > 0 ? `\n\n${optionLines.join('\n')}` : '';
    const statusBlock = entry.resolved && entry.resolvedLabel ? `\n\n${entry.resolvedLabel}` : '';
    const html = `${mentionPrefix}${title}${promptBlock}${optionsBlock}${statusBlock}`;

    if (entry.resolved) {
      return { html, kb: undefined };
    }

    const kb = new InlineKeyboard();
    if (card.options.length > 0) {
      if (!card.multiSelect) {
        // Single-select: compact numbered buttons (4 per row)
        card.options.forEach((opt, i) => {
          kb.text(`${opt.badge}`, `ia:sel:${entry.cardKey}:${opt.index}`);
          if ((i + 1) % 4 === 0 && i + 1 < card.options.length) {
            kb.row();
          }
        });
        const writeinOpt = card.options.find((o) => o.isWriteIn);
        if (writeinOpt || card.hasSkip) {
          kb.row();
          if (writeinOpt) {
            kb.text(`✍️ 選 ${writeinOpt.badge} 並附說明`, `ia:wi:${entry.cardKey}:${writeinOpt.index}`);
          }
          if (card.hasSkip) {
            kb.text('⏭️ Skip', `ia:skip:${entry.cardKey}`);
          }
        }
      } else {
        // Multi-select: toggle buttons + Submit row
        card.options.forEach((opt, i) => {
          const isOn = entry.selectedIndices.includes(opt.index);
          kb.text(`${isOn ? '☑' : '⬜'} ${opt.badge}`, `ia:tog:${entry.cardKey}:${opt.index}`);
          if ((i + 1) % 4 === 0 && i + 1 < card.options.length) {
            kb.row();
          }
        });
        kb.row();
        kb.text(`✅ ${card.submitLabel || 'Submit'}`, `ia:sub:${entry.cardKey}`);
        if (card.hasSkip) {
          kb.text('⏭️ Skip', `ia:skip:${entry.cardKey}`);
        }
      }
    } else {
      // Simple confirmation card (no option list)
      kb.text(`✅ ${card.submitLabel || '確認'}`, `ia:sub:${entry.cardKey}`);
      if (card.hasSkip) {
        kb.text('⏭️ Skip', `ia:skip:${entry.cardKey}`);
      }
    }

    return { html, kb };
  }

  private async updateInteractionCardMessage(entry: InteractionCardEntry): Promise<void> {
    if (!this.bot || !entry.messageId) return;
    const chatId = this.getConfiguredChatId();
    const { html, kb } = this.renderInteractionCard(entry);
    try {
      await this.bot.api.editMessageText(chatId, entry.messageId, html, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: kb
      });
    } catch {
      // Message may already be identical or deleted
    }
  }

  private async handleInteractionCallback(ctx: Context, data: string): Promise<void> {
    const parts = data.split(':');
    const subAction = parts[1];
    const cardKey = parts[2];
    const argStr = parts[3];

    const entry = cardKey ? this.interactionCardCache.get(cardKey) : undefined;
    if (!entry) {
      await ctx.answerCallbackQuery({ text: '此確認卡片已過期或已處理', show_alert: true });
      return;
    }

    if (subAction === 'cancelwi') {
      this.pendingWriteInByTopic.delete(entry.topicId);
      await ctx.answerCallbackQuery({ text: '已取消文字輸入' });
      try {
        await ctx.editMessageText('已取消附加說明，仍可直接點上方原卡片按鈕。');
      } catch {
        // ignore
      }
      return;
    }

    if (entry.resolved) {
      await ctx.answerCallbackQuery({ text: '此確認卡片已處理過，不重複操作' });
      return;
    }

    const topic = this.opts.state.getTopicById(entry.topicId);
    if (!topic) {
      await ctx.answerCallbackQuery({ text: '找不到對應的綁定對話', show_alert: true });
      return;
    }

    if (subAction === 'tog') {
      const idx = Number(argStr);
      if (!Number.isFinite(idx)) return;
      const pos = entry.selectedIndices.indexOf(idx);
      if (pos >= 0) {
        entry.selectedIndices.splice(pos, 1);
      } else {
        entry.selectedIndices.push(idx);
      }
      await ctx.answerCallbackQuery();
      await this.updateInteractionCardMessage(entry);
      return;
    }

    if (subAction === 'wi') {
      const idx = Number(argStr);
      const opt = entry.card.options.find((o) => o.index === idx) ?? entry.card.options.find((o) => o.isWriteIn);
      if (!opt) {
        await ctx.answerCallbackQuery({ text: '找不到可輸入的選項', show_alert: true });
        return;
      }
      this.pendingWriteInByTopic.set(entry.topicId, {
        cardKey: entry.cardKey,
        optionIndex: opt.index,
        badge: opt.badge,
        label: opt.label,
        createdAt: Date.now()
      });
      await ctx.answerCallbackQuery({ text: `請直接輸入要附給 Agent 的說明` });
      const cancelKb = new InlineKeyboard().text('❌ 取消輸入', `ia:cancelwi:${entry.cardKey}`);
      await this.sendHtml(
        entry.topicId,
        `✍️ 已選擇 <b>${escapeHtml(opt.badge)}. ${escapeHtml(opt.label)}</b>。\n請直接傳送要附給 Agent 的文字說明（5 分鐘內有效）：`,
        cancelKb
      );
      return;
    }

    let rpcAction: InteractionResponseAction;
    let resolvedLabel: string;
    let toastText: string;

    if (subAction === 'skip') {
      rpcAction = { kind: 'skip' };
      resolvedLabel = '⏭️ <b>已選擇跳過 (Skip)</b>';
      toastText = '⏭️ 已觸發 Skip';
    } else if (subAction === 'sel') {
      const idx = Number(argStr);
      const opt = entry.card.options.find((o) => o.index === idx);
      if (!opt) {
        await ctx.answerCallbackQuery({ text: '選項不存在', show_alert: true });
        return;
      }
      rpcAction = { kind: 'select_and_submit', optionIndex: opt.index };
      resolvedLabel = `✅ <b>已選擇：${escapeHtml(opt.badge)}. ${escapeHtml(opt.label)}</b>`;
      toastText = `✅ 已送出選項 ${opt.badge}`;
    } else if (subAction === 'sub') {
      if (entry.card.multiSelect && entry.card.options.length > 0) {
        const chosenLabels = entry.card.options
          .filter((o) => entry.selectedIndices.includes(o.index))
          .map((o) => `${o.badge}. ${o.label}`);
        rpcAction = { kind: 'toggle_multi_and_submit', optionIndices: [...entry.selectedIndices] };
        resolvedLabel =
          chosenLabels.length > 0
            ? `✅ <b>已複選送出：</b>${escapeHtml(chosenLabels.join('、'))}`
            : `✅ <b>已送出 (${escapeHtml(entry.card.submitLabel || 'Submit')})</b>`;
        toastText = '✅ 已複選送出';
      } else {
        rpcAction = { kind: 'submit' };
        resolvedLabel = `✅ <b>已確認 (${escapeHtml(entry.card.submitLabel || 'Submit')})</b>`;
        toastText = '✅ 已確認送出';
      }
    } else {
      return;
    }

    const workspacePath = this.resolveWorkspacePath(topic);
    const res = (await this.opts.registry.callWindowRpc(
      'ide:respondInteraction',
      { conversationId: entry.conversationId, action: rpcAction },
      { workspacePath, timeoutMs: 12_000 }
    )) as InteractionRespondResult | undefined;

    if (!res?.ok) {
      await ctx.answerCallbackQuery({
        text: `操作失敗：${(res?.detail || 'IDE 互動元件已關閉').slice(0, 120)}`,
        show_alert: true
      });
      return;
    }

    entry.resolved = true;
    entry.resolvedLabel = resolvedLabel;
    this.activeInteractionByTopic.delete(entry.topicId);
    this.pendingWriteInByTopic.delete(entry.topicId);

    await ctx.answerCallbackQuery({ text: toastText });
    await this.updateInteractionCardMessage(entry);
  }

  private async submitPendingWriteIn(
    topic: TopicBinding,
    pending: PendingWriteInState,
    text: string
  ): Promise<void> {
    const entry = this.interactionCardCache.get(pending.cardKey);
    if (!entry || entry.resolved) {
      await this.sendHtml(topic.topicId, '⚠️ 該確認卡片已經處理完畢或已關閉。');
      return;
    }

    const workspacePath = this.resolveWorkspacePath(topic);
    try {
      const res = (await this.opts.registry.callWindowRpc(
        'ide:respondInteraction',
        {
          conversationId: entry.conversationId,
          action: {
            kind: 'writein_and_submit',
            optionIndex: pending.optionIndex,
            text
          } satisfies InteractionResponseAction
        },
        { workspacePath, timeoutMs: 12_000 }
      )) as InteractionRespondResult | undefined;

      if (!res?.ok) {
        await this.sendHtml(
          topic.topicId,
          `❌ 送出說明失敗：<code>${escapeHtml(res?.detail || '未知錯誤')}</code>`
        );
        return;
      }

      entry.resolved = true;
      const preview = text.length > 120 ? text.slice(0, 117) + '...' : text;
      entry.resolvedLabel = `✅ <b>已選擇：${escapeHtml(pending.badge)}. ${escapeHtml(pending.label)}</b>\n<i>附說明：${escapeHtml(preview)}</i>`;
      this.activeInteractionByTopic.delete(entry.topicId);
      await this.updateInteractionCardMessage(entry);
      await this.upsertProgressMessage(topic.topicId, '⏳ 已送出回覆，等待 Agent 繼續...');
    } catch (err) {
      await this.sendHtml(
        topic.topicId,
        `❌ 送出說明失敗：<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`
      );
    }
  }

  private renderModelListView(session: ModelSession): { html: string; kb: InlineKeyboard } {
    const kb = new InlineKeyboard();
    const lines = session.models.map((m, idx) => {
      kb.text(`${idx + 1}`, `mdl:pick:${session.sessionId}:${idx}`);
      if ((idx + 1) % 4 === 0 && idx + 1 < session.models.length) {
        kb.row();
      }
      const effortSummary =
        m.subOptions.length > 0
          ? ` <i>(${escapeHtml(m.subOptions.map((s) => s.label).join(' / '))})</i>`
          : '';
      const activeBadge =
        session.currentModel &&
        session.currentModel.toLowerCase().startsWith(m.displayName.toLowerCase())
          ? ' ✅'
          : '';
      return `<b>${idx + 1}.</b> <b>${escapeHtml(m.displayName)}</b>${activeBadge}${effortSummary}`;
    });

    const html =
      `<b>🤖 切換模型（步驟 1/2：選擇模型）</b>\n` +
      `目前模型：<code>${escapeHtml(session.currentModel || '未知')}</code>\n\n` +
      `${lines.join('\n')}\n\n` +
      `點擊下方編號選擇模型：`;

    return { html, kb };
  }

  private async handleModelCommand(topicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(topicId);
    if (!topic) {
      await this.sendHtml(topicId, '此 Topic 尚未綁定任何 Antigravity 對話。');
      return;
    }

    const workspacePath = this.resolveWorkspacePath(topic);
    let res: ModelListResult | undefined;
    try {
      res = (await this.opts.registry.callWindowRpc(
        'ide:listModels',
        { conversationId: topic.conversationId },
        { workspacePath, timeoutMs: 15_000 }
      )) as ModelListResult | undefined;
    } catch (err) {
      await this.sendHtml(
        topicId,
        `❌ 無法讀取模型清單：<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`
      );
      return;
    }

    if (!res?.available || res.models.length === 0) {
      await this.sendHtml(
        topicId,
        `⚠️ ${escapeHtml(res?.error || '無法取得可用模型清單（請確認已啟用 CDP 模式且聊天面板已開啟）')}`
      );
      return;
    }

    const now = Date.now();
    for (const [k, s] of this.modelSessions.entries()) {
      if (now - s.createdAt > 15 * 60_000) this.modelSessions.delete(k);
    }

    const sessionId = crypto.randomBytes(3).toString('hex');
    const session: ModelSession = {
      sessionId,
      topicId,
      conversationId: topic.conversationId,
      currentModel: res.currentModel,
      models: res.models,
      createdAt: now
    };
    this.modelSessions.set(sessionId, session);

    const { html, kb } = this.renderModelListView(session);
    await this.sendHtml(topicId, html, kb);
  }

  private async handleModelCallback(ctx: Context, data: string): Promise<void> {
    const parts = data.split(':');
    const subAction = parts[1];
    const sessionId = parts[2];
    const session = sessionId ? this.modelSessions.get(sessionId) : undefined;
    if (!session) {
      await ctx.answerCallbackQuery({ text: '模型選單已過期，請重新輸入 /model', show_alert: true });
      return;
    }

    if (subAction === 'back') {
      const { html, kb } = this.renderModelListView(session);
      await ctx.answerCallbackQuery();
      await ctx.editMessageText(html, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: kb
      });
      return;
    }

    const topic = this.opts.state.getTopicById(session.topicId);
    const workspacePath = topic ? this.resolveWorkspacePath(topic) : undefined;

    if (subAction === 'pick') {
      const modelIdx = Number(parts[3]);
      const model = session.models[modelIdx];
      if (!model) {
        await ctx.answerCallbackQuery({ text: '選項無效，請重新輸入 /model', show_alert: true });
        return;
      }

      if (model.subOptions.length > 0) {
        const kb = new InlineKeyboard();
        model.subOptions.forEach((opt, i) => {
          const mark = opt.active ? ' ✓' : '';
          kb.text(`${opt.label}${mark}`, `mdl:set:${session.sessionId}:${modelIdx}:${i}`);
          if ((i + 1) % 2 === 0 && i + 1 < model.subOptions.length) {
            kb.row();
          }
        });
        kb.row().text('⬅️ 返回模型清單', `mdl:back:${session.sessionId}`);

        const subTitle = model.subHeader ? escapeHtml(model.subHeader) : '思考程度';
        const html =
          `<b>🧠 切換模型（步驟 2/2：選擇${subTitle}）</b>\n` +
          `已選模型：<b>${escapeHtml(model.displayName)}</b>\n` +
          `目前使用：<code>${escapeHtml(session.currentModel || '未知')}</code>\n\n` +
          `請點選支援的等級：`;

        await ctx.answerCallbackQuery();
        await ctx.editMessageText(html, {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          reply_markup: kb
        });
        return;
      }

      // Single-level model (no sub-options) -> select immediately
      const selRes = (await this.opts.registry.callWindowRpc(
        'ide:selectModel',
        { conversationId: session.conversationId, modelIndex: model.index },
        { workspacePath, timeoutMs: 12_000 }
      )) as ModelSelectResult | undefined;

      if (!selRes?.ok) {
        await ctx.answerCallbackQuery({ text: `切換失敗：${selRes?.detail || '未知錯誤'}`, show_alert: true });
        return;
      }
      this.modelSessions.delete(session.sessionId);
      const finalName = selRes.currentModel || model.displayName;
      await ctx.answerCallbackQuery({ text: `✅ 已切換為 ${finalName}` });
      await ctx.editMessageText(`✅ <b>已切換模型為：</b><code>${escapeHtml(finalName)}</code>`, {
        parse_mode: 'HTML',
        reply_markup: undefined
      });
      return;
    }

    if (subAction === 'set') {
      const modelIdx = Number(parts[3]);
      const subIdx = Number(parts[4]);
      const model = session.models[modelIdx];
      const subOpt = model?.subOptions[subIdx];
      if (!model || !subOpt) {
        await ctx.answerCallbackQuery({ text: '選項已過期，請重新輸入 /model', show_alert: true });
        return;
      }

      const selRes = (await this.opts.registry.callWindowRpc(
        'ide:selectModel',
        {
          conversationId: session.conversationId,
          modelIndex: model.index,
          subOptionLabel: subOpt.label
        },
        { workspacePath, timeoutMs: 12_000 }
      )) as ModelSelectResult | undefined;

      if (!selRes?.ok) {
        await ctx.answerCallbackQuery({ text: `切換失敗：${selRes?.detail || '未知錯誤'}`, show_alert: true });
        return;
      }

      this.modelSessions.delete(session.sessionId);
      const finalName = selRes.currentModel || `${model.displayName} ${subOpt.label}`;
      await ctx.answerCallbackQuery({ text: `✅ 已切換為 ${finalName}` });
      await ctx.editMessageText(`✅ <b>已切換模型為：</b><code>${escapeHtml(finalName)}</code>`, {
        parse_mode: 'HTML',
        reply_markup: undefined
      });
    }
  }

  private renderAgentCmdPage(session: SlashCmdSession, page: number): { html: string; kb: InlineKeyboard } {
    const total = session.commands.length;
    const totalPages = Math.max(1, Math.ceil(total / session.pageSize));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const start = safePage * session.pageSize;
    const slice = session.commands.slice(start, start + session.pageSize);

    const kb = new InlineKeyboard();
    const lines = slice.map((cmd, i) => {
      const globalIdx = start + i;
      const num = globalIdx + 1;
      kb.text(`${num}`, `acmd:pick:${session.sessionId}:${globalIdx}`);
      if ((i + 1) % 4 === 0 && i + 1 < slice.length) {
        kb.row();
      }
      const desc = cmd.description
        ? `\n   <i>${escapeHtml(cmd.description.length > 90 ? cmd.description.slice(0, 89) + '…' : cmd.description)}</i>`
        : '';
      return `<b>${num}.</b> <code>/${escapeHtml(cmd.name)}</code>${desc}`;
    });

    if (totalPages > 1) {
      kb.row();
      if (safePage > 0) {
        kb.text('⬅️ 上一頁', `acmd:page:${session.sessionId}:${safePage - 1}`);
      }
      if (safePage + 1 < totalPages) {
        kb.text(`More ➡️ (${safePage + 2}/${totalPages})`, `acmd:page:${session.sessionId}:${safePage + 1}`);
      }
    }

    const html =
      `<b>⚡ 選擇 Antigravity 原生 / 指令</b>\n` +
      `<i>第 ${safePage + 1}/${totalPages} 頁（共 ${total} 個可用指令）</i>\n\n` +
      `${lines.join('\n\n')}\n\n` +
      `點選編號後，下一則傳送的訊息將自動套用該指令：`;

    return { html, kb };
  }

  private async handleAgentCmdCommand(topicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(topicId);
    if (!topic) {
      await this.sendHtml(topicId, '此 Topic 尚未綁定任何 Antigravity 對話。');
      return;
    }

    const workspacePath = this.resolveWorkspacePath(topic);
    let res: SlashCommandListResult | undefined;
    try {
      res = (await this.opts.registry.callWindowRpc(
        'ide:listSlashCommands',
        { conversationId: topic.conversationId },
        { workspacePath, timeoutMs: 12_000 }
      )) as SlashCommandListResult | undefined;
    } catch (err) {
      await this.sendHtml(
        topicId,
        `❌ 無法讀取原生 / 指令清單：<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`
      );
      return;
    }

    if (!res?.available || res.commands.length === 0) {
      await this.sendHtml(
        topicId,
        `⚠️ ${escapeHtml(res?.error || '無法取得可用 / 指令清單（請確認已啟用 CDP 模式且輸入框為空）')}`
      );
      return;
    }

    const now = Date.now();
    for (const [k, s] of this.slashCmdSessions.entries()) {
      if (now - s.createdAt > 15 * 60_000) this.slashCmdSessions.delete(k);
    }

    const sessionId = crypto.randomBytes(3).toString('hex');
    const session: SlashCmdSession = {
      sessionId,
      topicId,
      conversationId: topic.conversationId,
      commands: res.commands,
      pageSize: 8,
      createdAt: now
    };
    this.slashCmdSessions.set(sessionId, session);

    const { html, kb } = this.renderAgentCmdPage(session, 0);
    await this.sendHtml(topicId, html, kb);
  }

  private async handleAgentCmdCallback(ctx: Context, data: string): Promise<void> {
    const parts = data.split(':');
    const subAction = parts[1];

    if (subAction === 'cancel') {
      const topicId = Number(parts[2]);
      this.pendingAgentCmdByTopic.delete(topicId);
      await ctx.answerCallbackQuery({ text: '已取消預備指令' });
      try {
        await ctx.editMessageText('❌ 已取消預備原生指令，後續訊息將正常送出。', {
          parse_mode: 'HTML',
          reply_markup: undefined
        });
      } catch {
        // ignore
      }
      return;
    }

    if (subAction === 'runnow') {
      const topicId = Number(parts[2]);
      const pending = this.pendingAgentCmdByTopic.get(topicId);
      const topic = this.opts.state.getTopicById(topicId);
      if (!pending || !topic) {
        await ctx.answerCallbackQuery({ text: '預備指令已過期或已執行', show_alert: true });
        return;
      }
      this.pendingAgentCmdByTopic.delete(topicId);
      await ctx.answerCallbackQuery({ text: `正在執行 /${pending.commandName}...` });
      try {
        await ctx.editMessageText(`⚡ <b>已送出原生指令 <code>/${escapeHtml(pending.commandName)}</code></b>`, {
          parse_mode: 'HTML',
          reply_markup: undefined
        });
      } catch {
        // ignore
      }
      await this.forwardSlashCommandToIde(topic, pending.commandName, '');
      return;
    }

    const sessionId = parts[2];
    const session = sessionId ? this.slashCmdSessions.get(sessionId) : undefined;
    if (!session) {
      await ctx.answerCallbackQuery({ text: '指令清單已過期，請重新輸入 /agent_cmd', show_alert: true });
      return;
    }

    if (subAction === 'page') {
      const page = Number(parts[3]);
      const { html, kb } = this.renderAgentCmdPage(session, page);
      await ctx.answerCallbackQuery();
      await ctx.editMessageText(html, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: kb
      });
      return;
    }

    if (subAction === 'pick') {
      const cmdIdx = Number(parts[3]);
      const cmd = session.commands[cmdIdx];
      if (!cmd) {
        await ctx.answerCallbackQuery({ text: '指令無效，請重新輸入 /agent_cmd', show_alert: true });
        return;
      }

      this.pendingAgentCmdByTopic.set(session.topicId, {
        commandName: cmd.name,
        description: cmd.description,
        createdAt: Date.now()
      });

      const kb = new InlineKeyboard()
        .text(`▶️ 不附文字直接執行 /${cmd.name}`, `acmd:runnow:${session.topicId}`)
        .row()
        .text('❌ 取消', `acmd:cancel:${session.topicId}`);

      const descLine = cmd.description ? `\n<i>${escapeHtml(cmd.description)}</i>` : '';
      const html =
        `⚡ <b>已預備原生指令 <code>/${escapeHtml(cmd.name)}</code></b>${descLine}\n\n` +
        `請直接傳送下一則 Prompt（系統將自動在開頭套用 <code>/${escapeHtml(cmd.name)}</code>，5 分鐘內有效），或點擊下方按鈕立即執行／取消：`;

      await ctx.answerCallbackQuery({ text: `已選擇 /${cmd.name}` });
      await ctx.editMessageText(html, {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: kb
      });
    }
  }

  private async forwardSlashCommandToIde(topic: TopicBinding, commandName: string, prompt: string): Promise<void> {
    const wasIdle = topic.state !== 'ACTIVE';
    const prevLine = topic.lastSyncedLine ?? 0;

    const before = readTranscriptEvents(topic.conversationId, 0, topic.transcriptPath);
    const missedTurns =
      wasIdle && before.totalLines > prevLine
        ? readTranscriptTurns(topic.conversationId, prevLine, topic.transcriptPath).turns.length
        : 0;
    if (before.totalLines > prevLine) {
      this.opts.state.updateTopicCursor(topic.topicId, before.totalLines, before.filePath ?? undefined);
    }

    const fullText = prompt.trim() ? `/${commandName} ${prompt.trim()}` : `/${commandName}`;
    this.opts.state.recordTgPrompt(topic.topicId, fullText);
    if (prompt.trim()) {
      this.opts.state.recordTgPrompt(topic.topicId, prompt.trim());
    }

    this.opts.state.activateTopic(topic.topicId);
    this.opts.onStateChanged();
    if (wasIdle) {
      await this.updateTopicTitle(topic);
    }

    if (missedTurns > 0) {
      await this.sendHtml(
        topic.topicId,
        `ℹ️ 此對話在 IDLE 期間於主機端新增了 <b>${missedTurns}</b> 輪對話（如需回顧可輸入 <code>/sync</code>）。`
      );
    }

    try {
      const workspacePath = this.resolveWorkspacePath(topic);
      await this.maybeWarnWorkspaceNotOpen(topic, workspacePath);

      this.opts.logger.info('Forwarding Telegram slash command to IDE', {
        topicId: topic.topicId,
        conversationId: topic.conversationId,
        commandName,
        promptLen: prompt.length
      });

      const result = (await this.opts.registry.callWindowRpc(
        'ide:sendSlashCommand',
        { conversationId: topic.conversationId, commandName, prompt },
        { workspacePath, timeoutMs: 25_000 }
      )) as { sent?: boolean; verified?: boolean; method?: string; detail?: string } | undefined;

      this.opts.logger.info('IDE sendSlashCommand completed', {
        topicId: topic.topicId,
        conversationId: topic.conversationId,
        commandName,
        verified: result?.verified,
        method: result?.method,
        detail: result?.detail
      });

      if (result && result.verified === false) {
        await this.sendHtml(
          topic.topicId,
          `⚠️ 已嘗試送出 <code>/${escapeHtml(commandName)}</code>，但尚未偵測到對話進入執行狀態（<code>${escapeHtml(result.detail || 'unverified')}</code>）。`
        );
      } else {
        await this.upsertProgressMessage(
          topic.topicId,
          `⚡ 已送出 /${commandName} 至 Antigravity IDE，等待 Agent 回覆...`
        );
      }
    } catch (err) {
      this.opts.logger.error('Failed to forward slash command to IDE', {
        topicId: topic.topicId,
        conversationId: topic.conversationId,
        commandName,
        error: err instanceof Error ? err.message : String(err)
      });
      await this.sendHtml(
        topic.topicId,
        `❌ 無法送出 <code>/${escapeHtml(commandName)}</code>：<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`
      );
    }
  }

  private getRemoteModePromptText(mode: 'remote' | 'desktop'): string {
    if (mode === 'desktop') {
      return DEFAULT_DESKTOP_MODE_PROMPT;
    }
    const custom = (this.opts.state.getConfig().remoteModePrompt || '').trim();
    return custom || DEFAULT_REMOTE_MODE_PROMPT;
  }

  private async handleRemoteModeCommand(topicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(topicId);
    if (!topic) return;

    const hasCustom = Boolean((this.opts.state.getConfig().remoteModePrompt || '').trim());
    const kb = new InlineKeyboard()
      .text('📱 告知進入遠端模式', `rmode:arm:remote:${topicId}`)
      .row()
      .text('💻 告知已回到電腦前', `rmode:arm:desktop:${topicId}`)
      .row()
      .text('👀 檢視目前遠端提示詞', `rmode:preview:${topicId}`)
      .text('❌ 取消', `rmode:cancel:${topicId}`);

    await this.sendHtml(
      topicId,
      `📡 <b>遠端操作模式提示詞</b>\n` +
        `選擇後會自動附加在你下一則訊息開頭送給 Agent（也可以直接單獨送出）。\n` +
        `• 遠端提示詞來源：<b>${hasCustom ? '自訂（VS Code 設定）' : '內建預設範本'}</b>`,
      kb
    );
  }

  private async handleRemoteModeCallback(ctx: Context, data: string): Promise<void> {
    const parts = data.split(':');
    const subAction = parts[1];

    if (subAction === 'cancel') {
      const topicId = Number(parts[2]);
      if (Number.isFinite(topicId)) {
        this.pendingRemoteNoteByTopic.delete(topicId);
      }
      await ctx.answerCallbackQuery({ text: '已取消' });
      try {
        await ctx.editMessageText('❌ 已取消遠端模式提示詞，後續訊息將正常送出。', {
          parse_mode: 'HTML',
          reply_markup: undefined
        });
      } catch {
        // ignore
      }
      return;
    }

    if (subAction === 'preview') {
      const topicId = Number(parts[2]);
      const remoteText = this.getRemoteModePromptText('remote');
      const kb = new InlineKeyboard()
        .text('📱 套用此遠端模式提示詞', `rmode:arm:remote:${topicId}`)
        .row()
        .text('💻 改用「已回到電腦前」', `rmode:arm:desktop:${topicId}`)
        .row()
        .text('❌ 取消', `rmode:cancel:${topicId}`);

      await ctx.answerCallbackQuery();
      await ctx.editMessageText(
        `👀 <b>目前遠端模式提示詞內容</b>\n` +
          `<blockquote>${escapeHtml(remoteText)}</blockquote>\n` +
          `<i>（可在 IDE 設定 <code>agyTgRemote.remoteModePrompt</code> 自訂文案）</i>`,
        {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          reply_markup: kb
        }
      );
      return;
    }

    if (subAction === 'arm') {
      const mode = parts[2] === 'desktop' ? 'desktop' : 'remote';
      const topicId = Number(parts[3]);
      if (!Number.isFinite(topicId)) return;

      const text = this.getRemoteModePromptText(mode);
      this.pendingRemoteNoteByTopic.set(topicId, {
        mode,
        text,
        createdAt: Date.now()
      });

      const title = mode === 'remote' ? '📱 已預備「遠端模式」提示詞' : '💻 已預備「已回到電腦前」提示詞';
      const kb = new InlineKeyboard()
        .text('▶️ 不附文字直接送出', `rmode:sendnow:${topicId}`)
        .row()
        .text('❌ 取消', `rmode:cancel:${topicId}`);

      await ctx.answerCallbackQuery({ text: mode === 'remote' ? '已預備遠端模式提示詞' : '已預備回電腦提示詞' });
      await ctx.editMessageText(
        `<b>${title}</b>\n\n` +
          `請直接傳送下一則訊息（系統會自動將提示詞加在開頭，5 分鐘內有效），或點下方按鈕直接送出／取消：`,
        {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          reply_markup: kb
        }
      );
      return;
    }

    if (subAction === 'sendnow') {
      const topicId = Number(parts[2]);
      const pending = this.pendingRemoteNoteByTopic.get(topicId);
      const topic = this.opts.state.getTopicById(topicId);
      if (!pending || !topic) {
        await ctx.answerCallbackQuery({ text: '預備提示詞已過期或已送出', show_alert: true });
        return;
      }
      this.pendingRemoteNoteByTopic.delete(topicId);
      const label = pending.mode === 'remote' ? '📱 遠端模式提示詞' : '💻 已回到電腦前提示詞';
      await ctx.answerCallbackQuery({ text: `正在送出${label}...` });
      try {
        await ctx.editMessageText(`✅ <b>已送出${label}給 Agent</b>`, {
          parse_mode: 'HTML',
          reply_markup: undefined
        });
      } catch {
        // ignore
      }
      await this.forwardUserPromptToIde(topic, pending.text, `📡 已送出${label}，等待 Agent 回覆...`);
    }
  }

  private async handleUndoCommand(topicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(topicId);
    if (!topic) return;

    const workspacePath = this.resolveWorkspacePath(topic);
    if (await this.isConversationRunning(topic.conversationId, workspacePath)) {
      await this.sendHtml(
        topicId,
        '⚠️ Agent 目前仍在執行中，無法執行 <code>/undo</code>。\n請先輸入 <code>/stop</code> 中斷任務後再重試。'
      );
      return;
    }

    const waitMsgId = await this.sendHtml(topicId, '⏳ 正在從 IDE 讀取可還原的 Checkpoint 清單...');

    let res: UndoListResult | undefined;
    try {
      res = (await this.opts.registry.callWindowRpc(
        'ide:listUndoCheckpoints',
        { conversationId: topic.conversationId, limit: 6 },
        { workspacePath, timeoutMs: 12_000 }
      )) as UndoListResult | undefined;
    } catch (err) {
      const msg = `❌ 無法讀取還原點清單：<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`;
      if (waitMsgId && this.bot) {
        await this.bot.api
          .editMessageText(this.getConfiguredChatId(), waitMsgId, msg, { parse_mode: 'HTML' })
          .catch(() => this.sendHtml(topicId, msg));
      } else {
        await this.sendHtml(topicId, msg);
      }
      return;
    }

    if (!res?.available) {
      const msg = `⚠️ ${escapeHtml(res?.error || '跨輪還原 (/undo) 需要啟用 CDP 模式（請於步驟 3 開啟 CDP）。')}`;
      if (waitMsgId && this.bot) {
        await this.bot.api
          .editMessageText(this.getConfiguredChatId(), waitMsgId, msg, { parse_mode: 'HTML' })
          .catch(() => this.sendHtml(topicId, msg));
      } else {
        await this.sendHtml(topicId, msg);
      }
      return;
    }

    if (!res.items || res.items.length === 0) {
      const msg = 'ℹ️ 此對話目前沒有可還原的 Checkpoint。';
      if (waitMsgId && this.bot) {
        await this.bot.api
          .editMessageText(this.getConfiguredChatId(), waitMsgId, msg, { parse_mode: 'HTML' })
          .catch(() => this.sendHtml(topicId, msg));
      } else {
        await this.sendHtml(topicId, msg);
      }
      return;
    }

    const now = Date.now();
    for (const [k, s] of this.undoSessions.entries()) {
      if (now - s.createdAt > 10 * 60_000) this.undoSessions.delete(k);
    }

    const sessionId = crypto.randomBytes(3).toString('hex');
    this.undoSessions.set(sessionId, {
      sessionId,
      topicId,
      conversationId: topic.conversationId,
      items: res.items,
      createdAt: now
    });

    const kb = new InlineKeyboard();
    const lines: string[] = [];
    for (let i = 0; i < res.items.length; i++) {
      const item = res.items[i];
      const num = i + 1;
      const preview = item.promptPreview.length > 52 ? item.promptPreview.slice(0, 51) + '…' : item.promptPreview;
      const timeSuffix = item.timeLabel ? ` · <code>${escapeHtml(item.timeLabel)}</code>` : '';
      lines.push(`<b>${num}.</b> ${escapeHtml(preview)}${timeSuffix}`);
      kb.text(`${num}`, `undo:pick:${sessionId}:${i}`);
      if ((i + 1) % 3 === 0 && i + 1 < res.items.length) {
        kb.row();
      }
    }
    kb.row().text('❌ 取消', `undo:dismiss:${sessionId}`);

    const html =
      `<b>⏪ 選擇要還原的對話 Checkpoint</b>\n` +
      `<i>（由最近往前排序；點選後會先預覽受影響檔案並提供二次確認，不會立刻還原）</i>\n\n` +
      `${lines.join('\n\n')}`;

    if (waitMsgId && this.bot) {
      try {
        await this.bot.api.editMessageText(this.getConfiguredChatId(), waitMsgId, html, {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          reply_markup: kb
        });
        return;
      } catch {
        // Fallback to new message
      }
    }
    await this.sendHtml(topicId, html, kb);
  }

  private async handleUndoCallback(ctx: Context, data: string): Promise<void> {
    const parts = data.split(':');
    const subAction = parts[1];

    if (subAction === 'dismiss') {
      const sessionId = parts[2];
      if (sessionId) this.undoSessions.delete(sessionId);
      await ctx.answerCallbackQuery({ text: '已取消' });
      try {
        await ctx.editMessageText('❌ 已取消還原操作。', { parse_mode: 'HTML', reply_markup: undefined });
      } catch {
        // ignore
      }
      return;
    }

    if (subAction === 'cancel') {
      const key = parts[2];
      if (key) this.undoConfirmCache.delete(key);
      await ctx.answerCallbackQuery({ text: '已取消還原' });
      try {
        await ctx.editMessageText('❌ 已取消還原操作（對話與檔案皆未變更）。', {
          parse_mode: 'HTML',
          reply_markup: undefined
        });
      } catch {
        // ignore
      }
      return;
    }

    if (subAction === 'pick') {
      const sessionId = parts[2];
      const itemIdx = Number(parts[3]);
      const session = sessionId ? this.undoSessions.get(sessionId) : undefined;
      const item = session?.items[itemIdx];
      if (!session || !item) {
        await ctx.answerCallbackQuery({ text: '還原點清單已過期，請重新輸入 /undo', show_alert: true });
        return;
      }

      const topic = this.opts.state.getTopicById(session.topicId);
      if (!topic) {
        await ctx.answerCallbackQuery({ text: '此 Topic 尚未綁定對話', show_alert: true });
        return;
      }
      const workspacePath = this.resolveWorkspacePath(topic);
      if (await this.isConversationRunning(topic.conversationId, workspacePath)) {
        await ctx.answerCallbackQuery({ text: 'Agent 正在執行中，請先 /stop 再還原', show_alert: true });
        return;
      }

      await ctx.answerCallbackQuery({ text: '正在預覽受影響檔案...' });
      try {
        await ctx.editMessageText('⏳ 正在讀取此還原點受影響的檔案清單...', {
          parse_mode: 'HTML',
          reply_markup: undefined
        });
      } catch {
        // ignore
      }

      let preview: UndoPreviewResult | undefined;
      try {
        preview = (await this.opts.registry.callWindowRpc(
          'ide:previewUndoCheckpoint',
          {
            conversationId: topic.conversationId,
            checkpointIndex: item.index,
            expectedPromptPreview: item.promptPreview
          },
          { workspacePath, timeoutMs: 12_000 }
        )) as UndoPreviewResult | undefined;
      } catch (err) {
        await ctx
          .editMessageText(
            `❌ 無法預覽還原點：<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`,
            { parse_mode: 'HTML', reply_markup: undefined }
          )
          .catch(() => undefined);
        return;
      }

      if (!preview?.ok) {
        await ctx
          .editMessageText(`⚠️ ${escapeHtml(preview?.error || '無法預覽該還原點，請重新輸入 /undo。')}`, {
            parse_mode: 'HTML',
            reply_markup: undefined
          })
          .catch(() => undefined);
        return;
      }

      const now = Date.now();
      for (const [k, v] of this.undoConfirmCache.entries()) {
        if (now - v.createdAt > 5 * 60_000) this.undoConfirmCache.delete(k);
      }

      const key = crypto.randomBytes(4).toString('hex');
      this.undoConfirmCache.set(key, {
        key,
        topicId: topic.topicId,
        conversationId: topic.conversationId,
        item,
        hasFileChanges: preview.hasFileChanges,
        affectedFiles: preview.affectedFiles,
        createdAt: now
      });

      const fileBlock =
        preview.affectedFiles.length > 0
          ? `\n<b>受影響檔案 (${preview.affectedFiles.length})：</b>\n<pre><code>${escapeHtml(
              preview.affectedFiles.slice(0, 15).join('\n') +
                (preview.affectedFiles.length > 15 ? `\n... (+${preview.affectedFiles.length - 15} more)` : '')
            )}</code></pre>`
          : '\n<i>（此還原點之後無工作區檔案變更）</i>';

      const kb = new InlineKeyboard();
      if (preview.hasFileChanges) {
        kb.text('⏪ 確認還原（對話＋檔案）', `undo:exec:${key}:files`)
          .row()
          .text('💬 僅還原對話（保留檔案）', `undo:exec:${key}:chatonly`)
          .row();
      } else {
        kb.text('⏪ 確認還原到此點', `undo:exec:${key}:chatonly`).row();
      }
      kb.text('❌ 取消', `undo:cancel:${key}`);

      const timePart = item.timeLabel ? `（${escapeHtml(item.timeLabel)}）` : '';
      const html =
        `⚠️ <b>確認還原到此 Checkpoint？</b>\n` +
        `• 目標訊息${timePart}：\n<blockquote>${escapeHtml(item.promptPreview)}</blockquote>` +
        `${fileBlock}\n\n` +
        `<i>此點之後的對話紀錄將被撤銷且無法復原（60 秒內有效）。</i>`;

      await ctx
        .editMessageText(html, {
          parse_mode: 'HTML',
          link_preview_options: { is_disabled: true },
          reply_markup: kb
        })
        .catch(() => this.sendHtml(topic.topicId, html, kb));
      return;
    }

    if (subAction === 'exec') {
      const key = parts[2];
      const mode = parts[3] === 'files' ? 'files' : 'chatonly';
      const entry = key ? this.undoConfirmCache.get(key) : undefined;
      if (!entry) {
        await ctx.answerCallbackQuery({ text: '此還原確認已過期或已處理', show_alert: true });
        return;
      }

      if (Date.now() - entry.createdAt > 60_000) {
        this.undoConfirmCache.delete(key);
        await ctx.answerCallbackQuery({ text: '已超過 60 秒確認時限，請重新輸入 /undo', show_alert: true });
        await ctx
          .editMessageText('⌛ 還原確認已逾時取消，若仍需還原請重新輸入 <code>/undo</code>。', {
            parse_mode: 'HTML',
            reply_markup: undefined
          })
          .catch(() => undefined);
        return;
      }

      const topic = this.opts.state.getTopicById(entry.topicId);
      if (!topic) {
        this.undoConfirmCache.delete(key);
        await ctx.answerCallbackQuery({ text: '找不到對應 Topic', show_alert: true });
        return;
      }

      const workspacePath = this.resolveWorkspacePath(topic);
      if (await this.isConversationRunning(topic.conversationId, workspacePath)) {
        await ctx.answerCallbackQuery({ text: 'Agent 正在執行中，請先 /stop 再還原', show_alert: true });
        return;
      }

      this.undoConfirmCache.delete(key);
      const revertFiles = mode === 'files';
      await ctx.answerCallbackQuery({ text: '正在執行原生 Undo 還原...' });
      await ctx
        .editMessageText('⏳ 正在執行 Antigravity 原生還原，請稍候...', {
          parse_mode: 'HTML',
          reply_markup: undefined
        })
        .catch(() => undefined);

      let execRes: UndoExecuteResult | undefined;
      try {
        execRes = (await this.opts.registry.callWindowRpc(
          'ide:executeUndoCheckpoint',
          {
            conversationId: topic.conversationId,
            checkpointIndex: entry.item.index,
            expectedPromptPreview: entry.item.promptPreview,
            revertFiles
          },
          { workspacePath, timeoutMs: 15_000 }
        )) as UndoExecuteResult | undefined;
      } catch (err) {
        await ctx
          .editMessageText(
            `❌ 還原失敗：<code>${escapeHtml(err instanceof Error ? err.message : String(err))}</code>`,
            { parse_mode: 'HTML', reply_markup: undefined }
          )
          .catch(() => undefined);
        return;
      }

      if (!execRes?.ok) {
        await ctx
          .editMessageText(`❌ 還原失敗：<code>${escapeHtml(execRes?.detail || '未知錯誤')}</code>`, {
            parse_mode: 'HTML',
            reply_markup: undefined
          })
          .catch(() => undefined);
        return;
      }

      // Wait briefly for Antigravity to finish truncating/updating transcript_full.jsonl, then realign sync cursor!
      await new Promise((r) => setTimeout(r, 1000));
      const fresh = readTranscriptEvents(topic.conversationId, 0, topic.transcriptPath);
      this.opts.state.updateTopicCursor(topic.topicId, fresh.totalLines, fresh.filePath ?? undefined);
      this.activeReviewByTopic.delete(topic.topicId);
      this.activeInteractionByTopic.delete(topic.topicId);
      this.pendingWriteInByTopic.delete(topic.topicId);
      this.clearProgressMessage(topic.topicId);
      this.opts.onStateChanged();

      const modeLabel = entry.hasFileChanges
        ? revertFiles
          ? '對話＋檔案變更已還原'
          : '僅對話已還原（檔案變更保留）'
        : '對話已還原';

      const fullRestoredPrompt = (execRes.restoredPromptText || entry.item.promptPreview || '').trim();
      const clearNote =
        execRes.inputCleared === false
          ? '（⚠️ 電腦端輸入框殘留草稿未能自動清空，發新訊息前請留意）'
          : '並已自動清空電腦端輸入框，避免影響下則訊息';

      const statusHeader =
        `✅ <b>已完成還原（${modeLabel}）</b>\n` +
        `<i>同步游標已重新對齊，${clearNote}。</i>`;

      if (!fullRestoredPrompt) {
        await ctx
          .editMessageText(statusHeader, { parse_mode: 'HTML', reply_markup: undefined })
          .catch(() => undefined);
        return;
      }

      const inlineBlock =
        `${statusHeader}\n\n` +
        `📋 <b>被退回的完整原始訊息（點擊下方區塊即可直接複製微調重送）：</b>\n` +
        `<pre><code>${escapeHtml(fullRestoredPrompt)}</code></pre>`;

      if (inlineBlock.length <= TELEGRAM_SAFE_HTML_LIMIT) {
        await ctx
          .editMessageText(inlineBlock, {
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
            reply_markup: undefined
          })
          .catch(() => this.sendHtml(topic.topicId, inlineBlock));
      } else {
        // Long restored prompt: split cleanly into full copyable <pre><code> chunks so nothing is truncated
        await ctx
          .editMessageText(
            `${statusHeader}\n\n📋 <b>被退回的完整原始訊息較長，已完整拆段顯示於下方（點擊區塊即可直接複製微調重送）：</b>`,
            { parse_mode: 'HTML', reply_markup: undefined }
          )
          .catch(() => undefined);

        const chunks: string[] = [];
        let cursor = 0;
        const maxRawChunk = 3000;
        while (cursor < fullRestoredPrompt.length) {
          let end = Math.min(fullRestoredPrompt.length, cursor + maxRawChunk);
          if (end < fullRestoredPrompt.length) {
            const nl = fullRestoredPrompt.lastIndexOf('\n', end);
            if (nl > cursor + 1200) end = nl + 1;
          }
          chunks.push(fullRestoredPrompt.slice(cursor, end));
          cursor = end;
        }

        for (let i = 0; i < chunks.length; i++) {
          const partLabel = chunks.length > 1 ? `📋 <b>原始訊息 (${i + 1}/${chunks.length})</b>\n` : '';
          await this.sendHtml(topic.topicId, `${partLabel}<pre><code>${escapeHtml(chunks[i])}</code></pre>`);
        }
      }
    }
  }

  private async downloadTelegramFile(fileId: string, conversationId: string, fallbackExt: string): Promise<string> {
    if (!this.bot) throw new Error('Telegram bot not running');
    const file = await this.bot.api.getFile(fileId);
    if (!file.file_path) throw new Error('Telegram did not return file_path');

    const url = `https://api.telegram.org/file/bot${encodeURIComponent(this.activeToken)}/${file.file_path}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);
    const buffer = Buffer.from(await res.arrayBuffer());

    const ext = path.extname(file.file_path).replace(/^\./, '') || fallbackExt;
    const mediaDir = path.join(getBrainDir(conversationId), 'scratch', 'tg-media');
    fs.mkdirSync(mediaDir, { recursive: true });
    const outPath = path.join(mediaDir, `tg-${Date.now()}.${ext}`);
    fs.writeFileSync(outPath, buffer);
    return outPath;
  }

  /**
   * Silently verifies whether bound Telegram Topics still exist without sending any message.
   * Calling editForumTopic with the existing name returns TOPIC_NOT_MODIFIED for live topics,
   * and message thread not found / TOPIC_ID_INVALID for topics deleted manually in Telegram UI.
   */
  private async pruneDeletedTopics(): Promise<number> {
    if (!this.bot) return 0;
    const topics = this.opts.state.listTopics();
    if (topics.length === 0) return 0;

    const chatId = this.getConfiguredChatId();
    let pruned = 0;

    await Promise.all(
      topics.map(async (topic) => {
        const expectedName = buildTopicTitle(topic.state, topic.projectName, topic.title);
        try {
          await this.bot!.api.editForumTopic(chatId, topic.topicId, { name: expectedName });
        } catch (err) {
          if (this.handleDeadTopicIfApplicable(topic.topicId, err)) {
            pruned++;
          }
        }
      })
    );

    return pruned;
  }

  private handleDeadTopicIfApplicable(topicId: number | undefined, err: unknown): boolean {
    if (!topicId || topicId === 1) return false;
    const msg = err instanceof Error ? err.message : String(err);
    if (/message thread not found|TOPIC_ID_INVALID|TOPIC_DELETED/i.test(msg)) {
      if (this.opts.state.removeTopic(topicId)) {
        this.progressByTopic.delete(topicId);
        this.activeInteractionByTopic.delete(topicId);
        this.pendingWriteInByTopic.delete(topicId);
        this.pendingAgentCmdByTopic.delete(topicId);
        this.pendingRemoteNoteByTopic.delete(topicId);
        this.opts.logger.warn('Auto-removed deleted Telegram topic from sync_map', { topicId });
        this.opts.onStateChanged();
      }
      return true;
    }
    return false;
  }

  async sendHtml(topicId: number | undefined, html: string, replyMarkup?: InlineKeyboard): Promise<number | null> {
    if (!this.bot) return null;
    const chatId = this.getConfiguredChatId();
    const threadOpt = topicId && topicId !== 1 ? { message_thread_id: topicId } : {};

    try {
      const sent = await this.bot.api.sendMessage(chatId, html, {
        ...threadOpt,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        ...(replyMarkup ? { reply_markup: replyMarkup } : {})
      });
      return sent.message_id;
    } catch (err) {
      if (this.handleDeadTopicIfApplicable(topicId, err)) {
        return null;
      }
      this.opts.logger.warn('HTML sendMessage failed, falling back to plain text', {
        error: err instanceof Error ? err.message : String(err)
      });
      try {
        const plain = html.replace(/<[^>]+>/g, '');
        const sent = await this.bot.api.sendMessage(chatId, plain.slice(0, 4000), {
          ...threadOpt,
          ...(replyMarkup ? { reply_markup: replyMarkup } : {})
        });
        return sent.message_id;
      } catch (fallbackErr) {
        this.handleDeadTopicIfApplicable(topicId, fallbackErr);
        return null;
      }
    }
  }

  async upsertProgressMessage(topicId: number, text: string): Promise<void> {
    if (!this.bot) return;
    const chatId = this.getConfiguredChatId();
    const tracker = this.progressByTopic.get(topicId);
    const now = Date.now();

    if (tracker) {
      if (tracker.lastText === text) return;
      if (now - tracker.lastEditMs < 1800) return;
      try {
        await this.bot.api.editMessageText(chatId, tracker.messageId, escapeHtml(text), {
          parse_mode: 'HTML'
        });
        tracker.lastEditMs = now;
        tracker.lastText = text;
        return;
      } catch {
        // Message may have been deleted or not modified; fall through to send new one
      }
    }

    const msgId = await this.sendHtml(topicId, escapeHtml(text));
    if (msgId) {
      this.progressByTopic.set(topicId, { messageId: msgId, lastEditMs: now, lastText: text });
    }
  }

  clearProgressMessage(topicId: number): void {
    const tracker = this.progressByTopic.get(topicId);
    if (!tracker || !this.bot) {
      this.progressByTopic.delete(topicId);
      return;
    }
    this.progressByTopic.delete(topicId);
    const chatId = this.getConfiguredChatId();
    void this.bot.api.deleteMessage(chatId, tracker.messageId).catch(() => undefined);
  }

  async sendMarkdownReply(
    topicId: number,
    rawMarkdown: string,
    options?: {
      consumeNotifyOnce?: boolean;
      imagePaths?: string[];
      headerHtml?: string;
    }
  ): Promise<void> {
    if (!this.bot) return;
    const cfg = this.opts.state.getConfig();
    let mentionPrefix = '';

    if (options?.consumeNotifyOnce && this.opts.state.consumeNotifyOnce(topicId)) {
      mentionPrefix = `${buildMentionHtml(cfg.telegramUsername, cfg.telegramUserId)} 🔔\n`;
      this.opts.onStateChanged();
    }

    const header = `${mentionPrefix}${options?.headerHtml || ''}`;
    const bodyHtml = markdownToTelegramHtml(rawMarkdown);
    const fullHtml = `${header}${bodyHtml}`;

    if (fullHtml.length <= TELEGRAM_SAFE_HTML_LIMIT) {
      await this.sendHtml(topicId, fullHtml);
    } else {
      const previewMd = rawMarkdown.slice(0, 1200).trimEnd() + '\n\n…（內容過長，完整版請見下方附件）';
      await this.sendHtml(topicId, `${header}${markdownToTelegramHtml(previewMd)}`);

      const chatId = this.getConfiguredChatId();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      await this.bot.api.sendDocument(
        chatId,
        new InputFile(Buffer.from(rawMarkdown, 'utf8'), `reply-${stamp}.md`),
        {
          message_thread_id: topicId,
          caption: '📄 Agent 完整回覆 (.md)'
        }
      );
    }

    const uniqueImages = Array.from(new Set(options?.imagePaths ?? [])).slice(0, 4);
    if (uniqueImages.length > 0) {
      const chatId = this.getConfiguredChatId();
      for (const imgPath of uniqueImages) {
        try {
          await this.bot.api.sendPhoto(chatId, new InputFile(imgPath), {
            message_thread_id: topicId,
            caption: path.basename(imgPath)
          });
        } catch (err) {
          this.opts.logger.warn('Failed to send photo', {
            imgPath,
            error: err instanceof Error ? err.message : String(err)
          });
        }
      }
    }
  }

  async updateTopicTitle(topic: TopicBinding): Promise<void> {
    if (!this.bot) return;
    const chatId = this.getConfiguredChatId();
    const newName = buildTopicTitle(topic.state, topic.projectName, topic.title);
    try {
      await this.bot.api.editForumTopic(chatId, topic.topicId, { name: newName });
    } catch (err) {
      this.handleDeadTopicIfApplicable(topic.topicId, err);
    }
  }
}
