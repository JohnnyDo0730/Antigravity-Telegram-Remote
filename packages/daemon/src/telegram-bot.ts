import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Bot, InlineKeyboard, InputFile, type ApiClientOptions, type Context } from 'grammy';
import {
  SUPPORTED_LOCALES,
  formatLocaleSettingLabel,
  getLocaleMeta,
  isLocaleSetting,
  t,
  type ConfirmBindResult,
  type ConversationRecord,
  type DaemonStatusSnapshot,
  type I18nKey,
  type InteractionRespondResult,
  type InteractionResponseAction,
  type LocaleSetting,
  type ModelListResult,
  type ModelMenuItem,
  type ModelSelectResult,
  type PendingInteractionCard,
  type PendingLobbyBindInfo,
  type SidebarProjectsResult,
  type SlashCommandItem,
  type SlashCommandListResult,
  type SupportedLocale,
  type TopicBinding,
  type UndoCheckpointItem,
  type UndoExecuteResult,
  type UndoListResult,
  type UndoPreviewResult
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
import { isPathEqualOrInside } from './paths.js';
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

function formatRelativeTime(ms: number, locale: SupportedLocale): string {
  if (!ms) return t(locale, 'bot.time.unknown');
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return t(locale, 'bot.time.justNow');
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return t(locale, 'bot.time.minsAgo', { n: diffMin });
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return t(locale, 'bot.time.hoursAgo', { n: diffHr });
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 14) return t(locale, 'bot.time.daysAgo', { n: diffDay });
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

  private getLocale(): SupportedLocale {
    return this.opts.state.getEffectiveLocale();
  }

  private tr(key: I18nKey, params?: Record<string, string | number | undefined | null>): string {
    return t(this.getLocale(), key, params);
  }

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
      return { ok: false, error: this.tr('bot.bind.noPending') };
    }
    if (code.trim() !== this.pendingLobbyBind.code) {
      return { ok: false, error: this.tr('bot.bind.badCode') };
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
      this.tr('bot.bind.complete', {
        group: escapeHtml(bind.chatTitle || bind.chatId),
        lobby: bind.lobbyTopicId ?? this.tr('common.general'),
        user: bind.username ? `@${escapeHtml(bind.username)}` : '',
        userId: bind.userId
      })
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

  async syncBotCommandMenu(): Promise<void> {
    if (!this.bot) return;
    const isBound = Boolean(this.opts.state.getConfig().telegramChatId.trim());
    const commands = isBound
      ? [
          { command: 'link_topic', description: this.tr('bot.cmd.link_topic') },
          { command: 'new_topic', description: this.tr('bot.cmd.new_topic') },
          { command: 'alias', description: this.tr('bot.cmd.alias') },
          { command: 'list', description: this.tr('bot.cmd.list') },
          { command: 'status', description: this.tr('bot.cmd.status') },
          { command: 'sync', description: this.tr('bot.cmd.sync') },
          { command: 'model', description: this.tr('bot.cmd.model') },
          { command: 'agent_cmd', description: this.tr('bot.cmd.agent_cmd') },
          { command: 'remote_mode', description: this.tr('bot.cmd.remote_mode') },
          { command: 'notify', description: this.tr('bot.cmd.notify') },
          { command: 'diff', description: this.tr('bot.cmd.diff') },
          { command: 'undo', description: this.tr('bot.cmd.undo') },
          { command: 'stop', description: this.tr('bot.cmd.stop') },
          { command: 'idle', description: this.tr('bot.cmd.idle') },
          { command: 'unlink_topic', description: this.tr('bot.cmd.unlink_topic') },
          { command: 'delete_topic', description: this.tr('bot.cmd.delete_topic') },
          { command: 'lang', description: this.tr('bot.cmd.lang') },
          { command: 'bind_lobby', description: this.tr('bot.cmd.bind_lobby') },
          { command: 'whoami', description: this.tr('bot.cmd.whoami') },
          { command: 'help', description: this.tr('bot.cmd.help') }
        ]
      : [
          { command: 'whoami', description: this.tr('bot.cmd.unboundWhoami') },
          { command: 'bind_lobby', description: this.tr('bot.cmd.unboundBind') }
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
    await this.sendHtml(threadId, this.tr('bot.guard.lobbyOnly'));
    return false;
  }

  private async ensureTopicOnly(threadId: number | undefined): Promise<TopicBinding | null> {
    if (!threadId || this.isLobbyThread(threadId)) {
      await this.sendHtml(threadId, this.tr('bot.guard.topicOnly'));
      return null;
    }
    const topic = this.opts.state.getTopicById(threadId);
    if (!topic) {
      await this.sendHtml(threadId, this.tr('bot.guard.topicUnbound'));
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
      const username = ctx.from?.username ? `@${ctx.from.username}` : this.tr('common.notSet');
      await ctx.reply(
        this.tr('bot.whoami.body', {
          chatId: String(chatId ?? ''),
          topicId: threadId ?? `${this.tr('common.general')} (none)`,
          userId: String(userId ?? ''),
          username: escapeHtml(username)
        }),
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
        await ctx.reply(this.tr('bot.bind.needForum'), { parse_mode: 'HTML', message_thread_id: threadId });
        return;
      }

      // Check whether the Bot has Admin + Manage Topics permission in this Supergroup
      let permWarning = '';
      try {
        const meMember = await ctx.api.getChatMember(chat.id, ctx.me.id);
        if (meMember.status !== 'administrator') {
          permWarning = this.tr('bot.bind.warnNotAdmin');
        } else if (!meMember.can_manage_topics) {
          permWarning = this.tr('bot.bind.warnNoManageTopics');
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
        this.tr('bot.bind.codeReply', {
          code,
          chatId: String(chat.id),
          lobby: threadId ?? this.tr('common.general'),
          userId,
          username: username ? `@${escapeHtml(username)}` : escapeHtml(this.tr('common.notSet')),
          permWarning
        }),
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
      await this.sendHtml(threadId, this.tr('bot.help.body'));
    });

    bot.command('lang', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      await this.handleLangCommand(threadId);
    });

    bot.command('status', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      if (!(await this.ensureLobbyOnly(threadId))) return;
      const st = this.opts.getStatusSnapshot();
      const windowLines =
        st.windows.length > 0
          ? st.windows
              .map((w, i) => {
                const wsNames = w.workspacePaths.map((p) => path.basename(p)).join(', ') || this.tr('bot.status.noWorkspace');
                return `  ${i + 1}. <code>${escapeHtml(wsNames)}</code> ${w.hasLsCreds ? '✅' : this.tr('bot.status.noLsCreds')}`;
              })
              .join('\n')
          : this.tr('bot.status.noWindows');

      await this.sendHtml(
        threadId,
        this.tr('bot.status.body', {
          pid: st.pid,
          port: st.port,
          uptime: st.uptimeSec,
          bot: escapeHtml(st.botUsername || this.tr('common.unknown')),
          botState: st.botRunning ? '🟢 Polling' : '🔴 Stopped',
          notify: st.globalNotifyOnce ? '🔔 <b>ON</b>' : '🔕 OFF',
          active: st.activeTopics,
          total: st.totalTopics,
          count: st.connectedWindows,
          windows: windowLines
        })
      );
    });

    bot.command('list', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      if (!(await this.ensureLobbyOnly(threadId))) return;
      await this.pruneDeletedTopics();
      const topics = this.opts.state.listTopics();
      if (topics.length === 0) {
        await this.sendHtml(threadId, this.tr('bot.list.empty'));
        return;
      }

      const now = Date.now();
      const lines = topics.map((topicItem) => {
        const isActive = topicItem.state === 'ACTIVE' && (!topicItem.activeUntil || Date.parse(topicItem.activeUntil) > now);
        const icon = isActive ? '💬' : '💤';
        const remain =
          isActive && topicItem.activeUntil
            ? this.tr('bot.list.remainMin', {
                mins: Math.max(1, Math.ceil((Date.parse(topicItem.activeUntil) - now) / 60_000))
              })
            : '';
        const notify = topicItem.notifyOnce ? ' 🔔' : '';
        return `${icon} <b>[${escapeHtml(topicItem.projectName)}] ${escapeHtml(topicItem.title)}</b>${notify}\n   Topic <code>${topicItem.topicId}</code> · <code>${topicItem.conversationId.slice(0, 8)}</code>${remain}`;
      });

      await this.sendHtml(
        threadId,
        this.tr('bot.list.header', { count: topics.length, lines: lines.join('\n\n') })
      );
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
          await this.sendHtml(topic.topicId, this.tr('bot.sync.badCount'));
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
      await this.sendHtml(topic.topicId, this.tr(nextGlobal ? 'bot.notify.on' : 'bot.notify.off'));
    });

    bot.command('idle', async (ctx) => {
      const threadId = ctx.message?.message_thread_id;
      const topic = await this.ensureTopicOnly(threadId);
      if (!topic) return;
      this.opts.state.deactivateTopic(topic.topicId);
      this.clearProgressMessage(topic.topicId);
      await this.updateTopicTitle(topic);
      this.opts.onStateChanged();
      await this.sendHtml(topic.topicId, this.tr('bot.idle.done'));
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
        await this.sendHtml(topic.topicId, this.tr('bot.stop.done'));
      } catch (err) {
        await this.sendHtml(
          topic.topicId,
          this.tr('bot.stop.fail', { err: escapeHtml(err instanceof Error ? err.message : String(err)) })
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
        if (data.startsWith('lang:')) {
          await this.handleLangCallback(ctx, data);
          return;
        }
      } catch (err) {
        await ctx.answerCallbackQuery({
          text: this.tr('common.opFailed', {
            err: err instanceof Error ? err.message.slice(0, 120) : this.tr('common.unknown')
          }),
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
        await this.sendHtml(threadId, this.tr('bot.new.creating', { project: escapeHtml(pending.projectName) }));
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
        outboundText = `${pendingRemoteNote.text}\n\n---\n${this.tr('bot.rmode.userInputHeader')}\n${text}`;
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
        let prompt = caption
          ? this.tr('bot.photo.withCaption', { path: savedPath, caption })
          : this.tr('bot.photo.noCaption', { path: savedPath });

        const pendingRemoteNote = this.pendingRemoteNoteByTopic.get(threadId);
        if (pendingRemoteNote && Date.now() - pendingRemoteNote.createdAt < 5 * 60_000) {
          this.pendingRemoteNoteByTopic.delete(threadId);
          prompt = `${pendingRemoteNote.text}\n\n${prompt}`;
        }

        await this.forwardUserPromptToIde(topic, prompt, this.tr('bot.photo.ack'));
      } catch (err) {
        await this.sendHtml(
          threadId,
          this.tr('bot.photo.fail', { err: escapeHtml(err instanceof Error ? err.message : String(err)) })
        );
      }
    });
  }

  private async handleLangCommand(threadId: number | undefined): Promise<void> {
    const cfg = this.opts.state.getConfig();
    const currentSetting: LocaleSetting = isLocaleSetting(cfg.language) ? cfg.language : 'auto';
    const effective = this.getLocale();
    const activeMeta = getLocaleMeta(effective);

    const kb = new InlineKeyboard();
    const autoMark = currentSetting === 'auto' ? '✅ ' : '';
    kb.text(`${autoMark}🌐 ${this.tr('locale.auto')}`, 'lang:set:auto').row();

    for (const meta of SUPPORTED_LOCALES) {
      const mark = currentSetting === meta.code ? '✅ ' : '';
      const label =
        meta.englishName === meta.nativeName ? meta.nativeName : `${meta.nativeName} (${meta.englishName})`;
      kb.text(`${mark}${label}`, `lang:set:${meta.code}`).row();
    }

    await this.sendHtml(
      threadId,
      this.tr('bot.lang.body', {
        setting: escapeHtml(formatLocaleSettingLabel(currentSetting, effective)),
        active: escapeHtml(activeMeta.nativeName)
      }),
      kb
    );
  }

  private async handleLangCallback(ctx: Context, data: string): Promise<void> {
    const parts = data.split(':');
    if (parts[1] !== 'set') return;
    const rawLang = parts[2];
    if (!isLocaleSetting(rawLang)) return;

    const updated = this.opts.state.setLanguage(rawLang);
    await this.syncBotCommandMenu();
    this.opts.onStateChanged();

    const nextLabel = formatLocaleSettingLabel(updated.language, updated.effectiveLocale);
    await ctx.answerCallbackQuery({
      text: t(updated.effectiveLocale, 'bot.lang.updatedToast', { label: nextLabel })
    });
    try {
      await ctx.editMessageText(
        t(updated.effectiveLocale, 'bot.lang.updatedMsg', { label: escapeHtml(nextLabel) }),
        { parse_mode: 'HTML', reply_markup: undefined }
      );
    } catch {
      // ignore if unchanged
    }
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
      if (win.workspacePaths.some((p) => isPathEqualOrInside(workspacePath, p))) {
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

    const kb = new InlineKeyboard().text(this.tr('bot.ws.btnOpen'), `openws:${key}`);
    const noteText = options?.note || this.tr('bot.ws.defaultNote');
    await this.sendHtml(
      threadId,
      this.tr('bot.ws.warnCard', {
        path: escapeHtml(workspacePath),
        note: escapeHtml(noteText)
      }),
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
      await ctx.answerCallbackQuery({ text: this.tr('bot.ws.btnExpired'), show_alert: true });
      return;
    }

    try {
      await this.opts.registry.callWindowRpc('ide:openWorkspace', { workspacePath: cached.workspacePath });
      for (const k of Array.from(this.workspaceWarnCooldownByKey.keys())) {
        if (k.endsWith(`:${cached.workspacePath}`)) {
          this.workspaceWarnCooldownByKey.delete(k);
        }
      }
      await ctx.answerCallbackQuery({ text: this.tr('bot.ws.openingToast', { project: cached.projectName }) });
      try {
        await ctx.editMessageReplyMarkup({ reply_markup: undefined });
      } catch {
        // Ignore markup edit error
      }
      await this.sendHtml(
        ctx.callbackQuery?.message?.message_thread_id,
        this.tr('bot.ws.openedMsg', {
          project: escapeHtml(cached.projectName),
          path: escapeHtml(cached.workspacePath)
        })
      );
    } catch (err) {
      await ctx.answerCallbackQuery({
        text: this.tr('bot.ws.openFailToast', {
          err: err instanceof Error ? err.message.slice(0, 100) : this.tr('common.unknown')
        }),
        show_alert: true
      });
    }
  }

  private async fetchSidebarProjectMap(): Promise<{
    byConvId: Map<string, string>;
    byProjectId: Map<string, { name: string; workspacePath?: string }>;
  }> {
    const byConvId = new Map<string, string>();
    const byProjectId = new Map<string, { name: string; workspacePath?: string }>();
    if (this.opts.registry.getCount() === 0) return { byConvId, byProjectId };
    try {
      const res = (await this.opts.registry.callWindowRpc(
        'ide:listSidebarProjects',
        {},
        { timeoutMs: 4000 }
      )) as SidebarProjectsResult | undefined;
      if (res?.available) {
        if (Array.isArray(res.items)) {
          for (const item of res.items) {
            if (item.conversationId && item.projectName) {
              byConvId.set(item.conversationId, item.projectName.trim());
            }
          }
        }
        if (Array.isArray(res.projects)) {
          for (const proj of res.projects) {
            const pid = proj?.projectId?.trim();
            const name = proj?.name?.trim();
            if (pid && name) {
              byProjectId.set(pid, {
                name,
                workspacePath: proj.workspacePath?.trim() || undefined
              });
            }
          }
        }
      }
    } catch {
      // Optional CDP sidebar adapter unavailable — gracefully fall back to heuristic consensus
    }
    return { byConvId, byProjectId };
  }

  /**
   * Resolves `projectId -> { originalProjectName, workspacePath }` across all listed conversations.
   * Priority 0: Authoritative `projectId -> { name, workspacePath }` from IDE's `sidebarProjects` store via CDP.
   * Priority 1: Authoritative project names read from legacy sidebar DOM rows via CDP, matched
   * against real editor workspaces (`storage.json` + open IDE windows).
   * Priority 2: Majority-vote transcript consensus fallback (when CDP is disabled or conversation
   * is not currently present in the sidebar).
   */
  private buildProjectConsensus(
    conversations: ConversationRecord[],
    allWorkspaces: string[],
    sidebarData?: {
      byConvId: Map<string, string>;
      byProjectId: Map<string, { name: string; workspacePath?: string }>;
    }
  ): Map<string, { workspacePath?: string; originalProjectName: string }> {
    const consensus = new Map<string, { workspacePath?: string; originalProjectName: string }>();
    const authoritativeNameByPid = new Map<string, string>();
    const convsByPid = new Map<string, ConversationRecord[]>();
    const sidebarByConvId = sidebarData?.byConvId;
    const sidebarByProjectId = sidebarData?.byProjectId;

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

    // 0. Authoritative CDP store project catalog (exact projectId -> name & workspacePath)
    if (sidebarByProjectId && sidebarByProjectId.size > 0) {
      for (const [pid, proj] of sidebarByProjectId.entries()) {
        let workspacePath = proj.workspacePath;
        if (!workspacePath) {
          const exactMatches = allWorkspaces.filter((wp) => path.basename(wp) === proj.name);
          if (exactMatches.length === 1) {
            workspacePath = exactMatches[0];
          } else {
            const votes = collectVotesForProject(convsByPid.get(pid) ?? []);
            workspacePath = resolveWorkspaceForProjectName(proj.name, allWorkspaces, votes);
          }
        }
        consensus.set(pid, { workspacePath, originalProjectName: proj.name });
        this.opts.state.upsertProject(pid, workspacePath || '', proj.name);
      }
    }

    // 1. Authoritative CDP legacy sidebar DOM project names
    for (const [pid, exactName] of authoritativeNameByPid.entries()) {
      if (consensus.has(pid)) continue;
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
      const [listRes, sidebarData] = await Promise.all([
        this.opts.registry.callWindowRpc(
          'ide:listConversations',
          { pageSize: 100, includeArchived: false },
          { timeoutMs: 5000 }
        ) as Promise<{ conversations?: ConversationRecord[] }>,
        this.fetchSidebarProjectMap()
      ]);
      const conversations = listRes?.conversations ?? [];
      if (conversations.length > 0 || sidebarData.byProjectId.size > 0) {
        const sidebarWorkspaces = Array.from(sidebarData.byProjectId.values())
          .map((p) => p.workspacePath)
          .filter((wp): wp is string => Boolean(wp));
        const allWorkspaces = Array.from(new Set([...this.getAllKnownWorkspacePaths(), ...sidebarWorkspaces]));
        this.buildProjectConsensus(conversations, allWorkspaces, sidebarData);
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

    const locale = this.getLocale();
    for (let i = 0; i < slice.length; i++) {
      const globalIdx = start + i;
      const num = globalIdx + 1;
      const item = slice[i];
      const runBadge = item.conv.state?.runState === 'RUN_STATE_RUNNING' ? '🟢' : '⚪';
      const relTime = formatRelativeTime(item.updatedMs, locale);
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
        kb.text(this.tr('common.prevPage'), `pullpage:${sessionId}:${safePage - 1}`);
      }
      if (safePage + 1 < totalPages) {
        kb.text(
          this.tr('common.nextPage', { next: safePage + 2, total: totalPages }),
          `pullpage:${sessionId}:${safePage + 1}`
        );
      }
    }

    const filterNote = session.filter
      ? this.tr('bot.link.filterNote', { filter: escapeHtml(session.filter) })
      : '';
    const html = this.tr('bot.link.header', {
      page: safePage + 1,
      totalPages,
      total,
      filterNote,
      lines: lines.join('\n\n')
    });

    return { html, kb };
  }

  private async handlePullCommand(threadId: number | undefined, filter: string): Promise<void> {
    await this.pruneDeletedTopics();
    let listRes: { conversations?: ConversationRecord[] };
    let sidebarData: {
      byConvId: Map<string, string>;
      byProjectId: Map<string, { name: string; workspacePath?: string }>;
    };
    try {
      [listRes, sidebarData] = await Promise.all([
        this.opts.registry.callWindowRpc('ide:listConversations', {
          pageSize: 100,
          includeArchived: false
        }) as Promise<{ conversations?: ConversationRecord[] }>,
        this.fetchSidebarProjectMap()
      ]);
    } catch (err) {
      await this.sendHtml(
        threadId,
        this.tr('bot.link.fetchFail', { err: escapeHtml(err instanceof Error ? err.message : String(err)) })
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
          ? this.tr('bot.link.emptyFilter', { filter: escapeHtml(filter) })
          : this.tr('bot.link.emptyAll')
      );
      return;
    }

    const sidebarWorkspaces = Array.from(sidebarData.byProjectId.values())
      .map((p) => p.workspacePath)
      .filter((wp): wp is string => Boolean(wp));
    const allWorkspaces = Array.from(new Set([...this.getAllKnownWorkspacePaths(), ...sidebarWorkspaces]));
    const projectConsensus = this.buildProjectConsensus(conversations, allWorkspaces, sidebarData);

    const items: PullItem[] = filtered
      .map((conv) => {
        const { projectName, originalProjectName, workspacePath } = this.resolveProjectInfo(
          conv,
          projectConsensus,
          sidebarData.byConvId,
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
      await ctx.answerCallbackQuery({ text: this.tr('bot.link.expired'), show_alert: true });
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
      await ctx.answerCallbackQuery({ text: this.tr('bot.link.expired'), show_alert: true });
      return;
    }

    const { conv, projectName, originalProjectName, workspacePath } = cached;
    const existing = this.opts.state.getTopicByConversationId(conv.id);
    if (existing) {
      await ctx.answerCallbackQuery({ text: this.tr('bot.link.alreadyBound', { topicId: existing.topicId }) });
      return;
    }

    const title = (conv.annotations?.title || conv.state?.summary || conv.id.slice(0, 8))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 48);
    const topicName = buildTopicTitle('IDLE', projectName, title);

    await ctx.answerCallbackQuery({ text: this.tr('bot.link.creatingToast', { name: topicName }) });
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
      this.tr('bot.link.welcome', {
        project: escapeHtml(projectName),
        title: escapeHtml(title),
        convId: conv.id
      })
    );

    // Auto-sync the latest 1 turn snapshot while keeping the Topic IDLE
    const latestTurn = readTurns.turns[readTurns.turns.length - 1];
    if (latestTurn) {
      await this.sendTurnToTopic(binding, latestTurn, {
        headerLabel: this.tr('bot.link.latestSnapshot'),
        showTgPrompts: false
      });
    }

    // Proactively warn right after linking if the target workspace is not currently open in IDE
    await this.maybeWarnWorkspaceNotOpen(binding, this.resolveWorkspacePath(binding), { skipCooldown: true });

    await this.sendHtml(
      lobbyThreadId,
      this.tr('bot.link.lobbyCreated', {
        name: escapeHtml(topicName),
        topicId: created.message_thread_id
      })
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
      await this.sendHtml(threadId, this.tr('bot.new.noProjects'));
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
      return `<b>${idx + 1}.</b> <b>${escapeHtml(p.projectName)}</b>${aliasHint} ${p.projectId ? '✅' : this.tr('bot.new.defaultProjWarn')}`;
    });

    await this.sendHtml(threadId, this.tr('bot.new.header', { lines: lines.join('\n') }), kb);
    // Clear stale pending states
    this.pendingAddByUser.delete(userId);
    this.pendingAliasByUser.delete(userId);
  }

  private async handleAddProjectSelection(ctx: Context, idx: number, threadId?: number): Promise<void> {
    const projects = this.getKnownProjects();
    const picked = projects[idx];
    if (!picked) {
      await ctx.answerCallbackQuery({ text: this.tr('bot.new.expired'), show_alert: true });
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
    await ctx.answerCallbackQuery({ text: this.tr('bot.new.pickedToast', { project: picked.projectName }) });
    await this.sendHtml(threadId, this.tr('bot.new.enterPrompt', { project: escapeHtml(picked.projectName) }));

    // Proactively warn before the user even sends the first prompt if this project's IDE window is not open
    await this.maybeWarnWorkspacePathNotOpen(threadId, picked.projectName, picked.workspacePath, {
      skipCooldown: true,
      note: this.tr('bot.ws.newTopicNote')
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
          await this.sendHtml(threadId, this.tr('bot.alias.notFound', { query: escapeHtml(projQuery) }));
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
      await this.sendHtml(threadId, this.tr('bot.alias.noProjects'));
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
        ? `<b>${idx + 1}.</b> <b>${escapeHtml(p.alias)}</b><i>${this.tr('bot.alias.origLabel', { name: escapeHtml(p.originalName) })}</i>`
        : `<b>${idx + 1}.</b> <b>${escapeHtml(p.originalName)}</b>`;
    });

    await this.sendHtml(threadId, this.tr('bot.alias.header', { lines: lines.join('\n') }), kb);
    this.pendingAliasByUser.delete(userId);
    this.pendingAddByUser.delete(userId);
  }

  private async handleAliasProjectSelection(ctx: Context, idx: number, threadId?: number): Promise<void> {
    const projects = this.getKnownProjects();
    const picked = projects[idx];
    if (!picked) {
      await ctx.answerCallbackQuery({ text: this.tr('bot.alias.expired'), show_alert: true });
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
    await ctx.answerCallbackQuery({ text: this.tr('bot.new.pickedToast', { project: picked.projectName }) });
    await this.sendHtml(
      threadId,
      this.tr('bot.alias.enterAlias', {
        original: escapeHtml(picked.originalName),
        current: picked.alias ? this.tr('bot.alias.currentAlias', { alias: escapeHtml(picked.alias) }) : ''
      })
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
    const note =
      updatedTopics.length > 0 ? this.tr('bot.alias.renamedTopics', { count: updatedTopics.length }) : '';

    await this.sendHtml(
      threadId,
      isReset
        ? this.tr('bot.alias.restored', { original: escapeHtml(target.originalName), note })
        : this.tr('bot.alias.updated', {
            original: escapeHtml(target.originalName),
            alias: escapeHtml(displayName),
            note
          })
    );
  }

  private async handleUnlinkCommand(targetTopicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(targetTopicId);
    if (!topic) {
      await this.sendHtml(targetTopicId, this.tr('bot.unlink.notBound', { topicId: targetTopicId }));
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
        this.tr('bot.unlink.keptTopic', {
          project: escapeHtml(topic.projectName),
          title: escapeHtml(topic.title)
        })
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
      await this.sendHtml(targetTopicId, this.tr('bot.unlink.notBound', { topicId: targetTopicId }));
      return;
    }

    const workspacePath = this.resolveWorkspacePath(topic);
    if (await this.isConversationRunning(topic.conversationId, workspacePath)) {
      await this.sendHtml(targetTopicId, this.tr('bot.del.runningGuard'));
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
      .text(this.tr('bot.del.btnPerm'), `del:perm:${key}`)
      .row()
      .text(this.tr('bot.del.btnArch'), `del:arch:${key}`)
      .row()
      .text(this.tr('common.cancel'), `del:cancel:${key}`);

    await this.sendHtml(
      targetTopicId,
      this.tr('bot.del.confirmCard', {
        project: escapeHtml(topic.projectName),
        title: escapeHtml(topic.title),
        convId: topic.conversationId
      }),
      kb
    );
  }

  private async handleDeleteTopicCallback(ctx: Context, data: string): Promise<void> {
    const [, action, key] = data.split(':');
    const entry = key ? this.deleteConfirmCache.get(key) : undefined;
    if (!entry) {
      await ctx.answerCallbackQuery({ text: this.tr('bot.del.expired'), show_alert: true });
      return;
    }

    if (action === 'cancel') {
      this.deleteConfirmCache.delete(key);
      await ctx.answerCallbackQuery({ text: this.tr('bot.del.cancelledToast') });
      try {
        await ctx.editMessageText(this.tr('bot.del.cancelledMsg'), {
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
      await ctx.answerCallbackQuery({ text: this.tr('bot.del.timeoutToast'), show_alert: true });
      try {
        await ctx.editMessageText(this.tr('bot.del.timeoutMsg'), {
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
        text: this.tr('bot.del.runningToast'),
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
        text: this.tr('common.opFailed', {
          err: err instanceof Error ? err.message.slice(0, 100) : this.tr('common.unknown')
        }),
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
      text: this.tr(action === 'perm' ? 'bot.del.permToast' : 'bot.del.archToast')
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
          this.tr(action === 'perm' ? 'bot.del.permKeptTopic' : 'bot.del.archKeptTopic', {
            project: escapeHtml(entry.projectName),
            title: escapeHtml(entry.title)
          }),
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
      this.tr(action === 'perm' ? 'bot.del.lobbyPerm' : 'bot.del.lobbyArch', { label, shortId })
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
        throw new Error(this.tr('bot.new.noConvId'));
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
        this.tr('bot.new.topicWelcome', {
          mins,
          project: escapeHtml(proj.projectName),
          convId: conv.id,
          prompt: escapeHtml(initialPrompt.slice(0, 400))
        })
      );

      await this.maybeWarnWorkspaceNotOpen(createdTopic, this.resolveWorkspacePath(createdTopic));

      await this.sendHtml(
        lobbyThreadId,
        this.tr('bot.new.lobbyCreated', {
          project: escapeHtml(proj.projectName),
          name: escapeHtml(topicName)
        })
      );
    } catch (err) {
      await this.sendHtml(
        lobbyThreadId,
        this.tr('bot.new.createFail', { err: escapeHtml(err instanceof Error ? err.message : String(err)) })
      );
    }
  }

  async sendHostUserPrompt(topicId: number, promptText: string, label?: string): Promise<void> {
    const clean = promptText.trim();
    if (!clean) return;
    const effectiveLabel = label ?? this.tr('bot.sync.hostLabel');
    const clipped = clean.length > 500 ? clean.slice(0, 497) + '...' : clean;
    await this.sendHtml(topicId, `${effectiveLabel}\n<blockquote>${escapeHtml(clipped)}</blockquote>`);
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
        const hostLabel = this.tr('bot.sync.hostLabel');
        const label = options?.headerLabel ? `${options.headerLabel}\n${hostLabel}` : hostLabel;
        await this.sendHostUserPrompt(topic.topicId, turn.userText, label);
      } else if (options?.showTgPrompts) {
        const tgLabel = this.tr('bot.sync.tgLabel');
        const label = options?.headerLabel ? `${options.headerLabel}\n${tgLabel}` : tgLabel;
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
      await this.sendHtml(topicId, this.tr('bot.guard.topicUnbound'));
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
        this.tr('bot.sync.empty', { mins: this.opts.state.getConfig().activeTimeoutMinutes })
      );
      await this.maybeWarnWorkspaceNotOpen(topic, workspacePath, { skipCooldown: true });
      return;
    }

    const safeCount = Math.max(1, Math.min(10, count));
    const slice = fullRead.turns.slice(-safeCount);
    const total = slice.length;

    for (let i = 0; i < total; i++) {
      const turn = slice[i];
      const headerLabel = total > 1 ? this.tr('bot.sync.turnHeader', { idx: i + 1, total }) : undefined;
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
      await this.sendHtml(topic.topicId, this.tr('bot.prompt.missedTurns', { count: missedTurns }));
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
          this.tr('bot.prompt.unverified', { detail: escapeHtml(result.detail || 'unverified') })
        );
      } else {
        await this.upsertProgressMessage(topic.topicId, customAck || this.tr('bot.prompt.ack'));
      }
    } catch (err) {
      this.opts.logger.error('Failed to forward prompt to IDE', {
        topicId: topic.topicId,
        conversationId: topic.conversationId,
        error: err instanceof Error ? err.message : String(err)
      });
      await this.sendHtml(
        topic.topicId,
        this.tr('bot.prompt.sendFail', { err: escapeHtml(err instanceof Error ? err.message : String(err)) })
      );
    }
  }

  private async handleTopicDiff(topicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(topicId);
    if (!topic) {
      await this.sendHtml(topicId, this.tr('bot.guard.topicUnbound'));
      return;
    }

    const workspacePath = this.resolveWorkspacePath(topic);
    const changes = extractLatestTurnChanges(topic.conversationId, workspacePath, topic.transcriptPath);
    if (changes.files.length === 0) {
      await this.sendHtml(topicId, this.tr('bot.diff.noChanges'));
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
    const header = this.tr('bot.diff.header', {
      count: changes.files.length,
      delta: totalParts.join(' ') || '+0'
    });
    const summaryBlock = `<pre><code>${escapeHtml(fileLines.join('\n'))}</code></pre>`;

    const reviewedBadge = alreadyReviewed
      ? topic.lastReviewDecision === 'accepted'
        ? this.tr('bot.diff.acceptedBadge')
        : topic.lastReviewDecision === 'rejected'
          ? this.tr('bot.diff.rejectedBadge')
          : this.tr('bot.diff.desktopBadge')
      : '';

    const kb = new InlineKeyboard();
    const hasDiffFile = Boolean(changes.cleanDiff.trim() || changes.unifiedDiff.trim());
    if (hasDiffFile) {
      kb.text(this.tr('bot.diff.btnDownload'), `diff:file:${cardKey}`);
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
      await ctx.answerCallbackQuery({ text: this.tr('bot.diff.cacheExpired'), show_alert: true });
      return;
    }

    const content = cached.changes.cleanDiff.trim() || cached.changes.unifiedDiff.trim();
    if (!content) {
      await ctx.answerCallbackQuery({ text: this.tr('bot.diff.noDiffContent'), show_alert: true });
      return;
    }

    await ctx.answerCallbackQuery({ text: this.tr('bot.diff.sendingToast') });
    const chatId = this.getConfiguredChatId();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    await this.bot!.api.sendDocument(
      chatId,
      new InputFile(Buffer.from(content + '\n', 'utf8'), `${cached.projectName}-${stamp}.diff`),
      {
        message_thread_id: cached.topicId,
        caption: this.tr('bot.diff.docCaption', { count: cached.changes.files.length })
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
      await ctx.answerCallbackQuery({ text: this.tr('bot.diff.noTopic'), show_alert: true });
      return;
    }

    const topic = this.opts.state.getTopicById(targetTopicId);
    if (!topic) {
      await ctx.answerCallbackQuery({ text: this.tr('bot.ia.noBinding'), show_alert: true });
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
      const label = this.tr(
        topic.lastReviewDecision === 'accepted' ? 'bot.diff.alreadyAccepted' : 'bot.diff.alreadyRejected'
      );
      await ctx.answerCallbackQuery({ text: this.tr('bot.diff.alreadyHandled', { label }) });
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
      text: this.tr(action === 'accept' ? 'bot.diff.acceptToast' : 'bot.diff.rejectToast')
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
        activeEntry.resolvedLabel = this.tr('bot.ia.desktopDone');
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
        activeEntry.resolvedLabel = this.tr('bot.ia.desktopDone');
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
      activeEntry.resolvedLabel = this.tr('bot.ia.nextStep');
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
      mentionPrefix = `${buildMentionHtml(cfg.telegramUsername, cfg.telegramUserId, this.tr('mention.fallback'))} 🔔\n`;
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
        ? this.tr('bot.ia.titleApproval')
        : card.kind === 'question'
          ? this.tr('bot.ia.titleQuestion', { multi: card.multiSelect ? this.tr('bot.ia.multiSuffix') : '' })
          : this.tr('bot.ia.titleConfirm');

    const promptBlock = card.promptText
      ? `\n<blockquote>${escapeHtml(card.promptText)}</blockquote>`
      : '';

    const optionLines = card.options.map((opt) => {
      const checkedMark = card.multiSelect ? (entry.selectedIndices.includes(opt.index) ? '☑ ' : '⬜ ') : '';
      const wiNote = opt.isWriteIn ? this.tr('bot.ia.writeInNote') : '';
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
            kb.text(
              this.tr('bot.ia.btnWriteIn', { badge: writeinOpt.badge }),
              `ia:wi:${entry.cardKey}:${writeinOpt.index}`
            );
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
      kb.text(`✅ ${card.submitLabel || this.tr('bot.ia.btnConfirmDefault')}`, `ia:sub:${entry.cardKey}`);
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
      await ctx.answerCallbackQuery({ text: this.tr('bot.ia.expired'), show_alert: true });
      return;
    }

    if (subAction === 'cancelwi') {
      this.pendingWriteInByTopic.delete(entry.topicId);
      await ctx.answerCallbackQuery({ text: this.tr('bot.ia.cancelWiToast') });
      try {
        await ctx.editMessageText(this.tr('bot.ia.cancelWiMsg'));
      } catch {
        // ignore
      }
      return;
    }

    if (entry.resolved) {
      await ctx.answerCallbackQuery({ text: this.tr('bot.ia.alreadyResolved') });
      return;
    }

    const topic = this.opts.state.getTopicById(entry.topicId);
    if (!topic) {
      await ctx.answerCallbackQuery({ text: this.tr('bot.ia.noBinding'), show_alert: true });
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
        await ctx.answerCallbackQuery({ text: this.tr('bot.ia.noWriteInOpt'), show_alert: true });
        return;
      }
      this.pendingWriteInByTopic.set(entry.topicId, {
        cardKey: entry.cardKey,
        optionIndex: opt.index,
        badge: opt.badge,
        label: opt.label,
        createdAt: Date.now()
      });
      await ctx.answerCallbackQuery({ text: this.tr('bot.ia.writeInToast') });
      const cancelKb = new InlineKeyboard().text(this.tr('bot.ia.btnCancelInput'), `ia:cancelwi:${entry.cardKey}`);
      await this.sendHtml(
        entry.topicId,
        this.tr('bot.ia.writeInPrompt', {
          badge: escapeHtml(opt.badge),
          label: escapeHtml(opt.label)
        }),
        cancelKb
      );
      return;
    }

    let rpcAction: InteractionResponseAction;
    let resolvedLabel: string;
    let toastText: string;

    if (subAction === 'skip') {
      rpcAction = { kind: 'skip' };
      resolvedLabel = this.tr('bot.ia.skippedLabel');
      toastText = this.tr('bot.ia.skippedToast');
    } else if (subAction === 'sel') {
      const idx = Number(argStr);
      const opt = entry.card.options.find((o) => o.index === idx);
      if (!opt) {
        await ctx.answerCallbackQuery({ text: this.tr('bot.ia.badOption'), show_alert: true });
        return;
      }
      rpcAction = { kind: 'select_and_submit', optionIndex: opt.index };
      resolvedLabel = this.tr('bot.ia.selectedLabel', {
        badge: escapeHtml(opt.badge),
        label: escapeHtml(opt.label)
      });
      toastText = this.tr('bot.ia.selectedToast', { badge: opt.badge });
    } else if (subAction === 'sub') {
      if (entry.card.multiSelect && entry.card.options.length > 0) {
        const chosenLabels = entry.card.options
          .filter((o) => entry.selectedIndices.includes(o.index))
          .map((o) => `${o.badge}. ${o.label}`);
        rpcAction = { kind: 'toggle_multi_and_submit', optionIndices: [...entry.selectedIndices] };
        resolvedLabel =
          chosenLabels.length > 0
            ? this.tr('bot.ia.multiLabel', { labels: escapeHtml(chosenLabels.join(', ')) })
            : this.tr('bot.ia.subLabel', { label: escapeHtml(entry.card.submitLabel || 'Submit') });
        toastText = this.tr('bot.ia.multiToast');
      } else {
        rpcAction = { kind: 'submit' };
        resolvedLabel = this.tr('bot.ia.confirmLabel', { label: escapeHtml(entry.card.submitLabel || 'Submit') });
        toastText = this.tr('bot.ia.confirmToast');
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
        text: this.tr('bot.ia.respondFail', {
          detail: (res?.detail || this.tr('bot.ia.closedFallback')).slice(0, 120)
        }),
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
      await this.sendHtml(topic.topicId, this.tr('bot.ia.cardClosed'));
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
          this.tr('bot.ia.writeInFail', { err: escapeHtml(res?.detail || this.tr('common.unknownError')) })
        );
        return;
      }

      entry.resolved = true;
      const preview = text.length > 120 ? text.slice(0, 117) + '...' : text;
      entry.resolvedLabel = this.tr('bot.ia.writeInDoneLabel', {
        badge: escapeHtml(pending.badge),
        label: escapeHtml(pending.label),
        preview: escapeHtml(preview)
      });
      this.activeInteractionByTopic.delete(entry.topicId);
      await this.updateInteractionCardMessage(entry);
      await this.upsertProgressMessage(topic.topicId, this.tr('bot.ia.writeInAck'));
    } catch (err) {
      await this.sendHtml(
        topic.topicId,
        this.tr('bot.ia.writeInFail', { err: escapeHtml(err instanceof Error ? err.message : String(err)) })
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

    const html = this.tr('bot.model.step1', {
      current: escapeHtml(session.currentModel || this.tr('common.unknown')),
      lines: lines.join('\n')
    });

    return { html, kb };
  }

  private async handleModelCommand(topicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(topicId);
    if (!topic) {
      await this.sendHtml(topicId, this.tr('bot.guard.topicUnbound'));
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
        this.tr('bot.model.fetchFail', { err: escapeHtml(err instanceof Error ? err.message : String(err)) })
      );
      return;
    }

    if (!res?.available || res.models.length === 0) {
      await this.sendHtml(
        topicId,
        this.tr('bot.model.unavailable', {
          err: escapeHtml(res?.error || this.tr('bot.model.unavailableDefault'))
        })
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
      await ctx.answerCallbackQuery({ text: this.tr('bot.model.expired'), show_alert: true });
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
        await ctx.answerCallbackQuery({ text: this.tr('bot.model.invalidOpt'), show_alert: true });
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
        kb.row().text(this.tr('bot.model.btnBack'), `mdl:back:${session.sessionId}`);

        const subTitle = model.subHeader ? escapeHtml(model.subHeader) : this.tr('bot.model.effortDefault');
        const html = this.tr('bot.model.step2', {
          subTitle,
          model: escapeHtml(model.displayName),
          current: escapeHtml(session.currentModel || this.tr('common.unknown'))
        });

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
        await ctx.answerCallbackQuery({
          text: this.tr('bot.model.switchFail', { err: selRes?.detail || this.tr('common.unknownError') }),
          show_alert: true
        });
        return;
      }
      this.modelSessions.delete(session.sessionId);
      const finalName = selRes.currentModel || model.displayName;
      await ctx.answerCallbackQuery({ text: this.tr('bot.model.switchedToast', { name: finalName }) });
      await ctx.editMessageText(this.tr('bot.model.switchedMsg', { name: escapeHtml(finalName) }), {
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
        await ctx.answerCallbackQuery({ text: this.tr('bot.model.expired'), show_alert: true });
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
        await ctx.answerCallbackQuery({
          text: this.tr('bot.model.switchFail', { err: selRes?.detail || this.tr('common.unknownError') }),
          show_alert: true
        });
        return;
      }

      this.modelSessions.delete(session.sessionId);
      const finalName = selRes.currentModel || `${model.displayName} ${subOpt.label}`;
      await ctx.answerCallbackQuery({ text: this.tr('bot.model.switchedToast', { name: finalName }) });
      await ctx.editMessageText(this.tr('bot.model.switchedMsg', { name: escapeHtml(finalName) }), {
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
        kb.text(this.tr('common.prevPage'), `acmd:page:${session.sessionId}:${safePage - 1}`);
      }
      if (safePage + 1 < totalPages) {
        kb.text(
          this.tr('common.nextPage', { next: safePage + 2, total: totalPages }),
          `acmd:page:${session.sessionId}:${safePage + 1}`
        );
      }
    }

    const html = this.tr('bot.acmd.pageHeader', {
      page: safePage + 1,
      totalPages,
      total,
      lines: lines.join('\n\n')
    });

    return { html, kb };
  }

  private async handleAgentCmdCommand(topicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(topicId);
    if (!topic) {
      await this.sendHtml(topicId, this.tr('bot.guard.topicUnbound'));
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
        this.tr('bot.acmd.fetchFail', { err: escapeHtml(err instanceof Error ? err.message : String(err)) })
      );
      return;
    }

    if (!res?.available || res.commands.length === 0) {
      await this.sendHtml(
        topicId,
        this.tr('bot.model.unavailable', {
          err: escapeHtml(res?.error || this.tr('bot.acmd.unavailableDefault'))
        })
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
      await ctx.answerCallbackQuery({ text: this.tr('bot.acmd.cancelToast') });
      try {
        await ctx.editMessageText(this.tr('bot.acmd.cancelMsg'), {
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
        await ctx.answerCallbackQuery({ text: this.tr('bot.acmd.runExpired'), show_alert: true });
        return;
      }
      this.pendingAgentCmdByTopic.delete(topicId);
      await ctx.answerCallbackQuery({ text: this.tr('bot.acmd.runningToast', { cmd: pending.commandName }) });
      try {
        await ctx.editMessageText(this.tr('bot.acmd.sentNow', { cmd: escapeHtml(pending.commandName) }), {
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
      await ctx.answerCallbackQuery({ text: this.tr('bot.acmd.listExpired'), show_alert: true });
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
        await ctx.answerCallbackQuery({ text: this.tr('bot.acmd.invalidCmd'), show_alert: true });
        return;
      }

      this.pendingAgentCmdByTopic.set(session.topicId, {
        commandName: cmd.name,
        description: cmd.description,
        createdAt: Date.now()
      });

      const kb = new InlineKeyboard()
        .text(this.tr('bot.acmd.btnRunNow', { cmd: cmd.name }), `acmd:runnow:${session.topicId}`)
        .row()
        .text(this.tr('common.cancel'), `acmd:cancel:${session.topicId}`);

      const descLine = cmd.description ? `\n<i>${escapeHtml(cmd.description)}</i>` : '';
      const html = this.tr('bot.acmd.armedMsg', {
        cmd: escapeHtml(cmd.name),
        desc: descLine
      });

      await ctx.answerCallbackQuery({ text: this.tr('bot.acmd.pickedToast', { cmd: cmd.name }) });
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
      await this.sendHtml(topic.topicId, this.tr('bot.prompt.missedTurns', { count: missedTurns }));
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
          this.tr('bot.acmd.unverified', {
            cmd: escapeHtml(commandName),
            detail: escapeHtml(result.detail || 'unverified')
          })
        );
      } else {
        await this.upsertProgressMessage(topic.topicId, this.tr('bot.acmd.ack', { cmd: commandName }));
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
        this.tr('bot.acmd.sendFail', {
          cmd: escapeHtml(commandName),
          err: escapeHtml(err instanceof Error ? err.message : String(err))
        })
      );
    }
  }

  private getRemoteModePromptText(mode: 'remote' | 'desktop'): string {
    if (mode === 'desktop') {
      return this.tr('bot.rmode.defaultDesktop');
    }
    const custom = (this.opts.state.getConfig().remoteModePrompt || '').trim();
    return custom || this.tr('bot.rmode.defaultRemote');
  }

  private async handleRemoteModeCommand(topicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(topicId);
    if (!topic) return;

    const hasCustom = Boolean((this.opts.state.getConfig().remoteModePrompt || '').trim());
    const kb = new InlineKeyboard()
      .text(this.tr('bot.rmode.btnRemote'), `rmode:arm:remote:${topicId}`)
      .row()
      .text(this.tr('bot.rmode.btnDesktop'), `rmode:arm:desktop:${topicId}`)
      .row()
      .text(this.tr('bot.rmode.btnPreview'), `rmode:preview:${topicId}`)
      .text(this.tr('common.cancel'), `rmode:cancel:${topicId}`);

    await this.sendHtml(
      topicId,
      this.tr('bot.rmode.menu', {
        source: this.tr(hasCustom ? 'bot.rmode.sourceCustom' : 'bot.rmode.sourceDefault')
      }),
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
      await ctx.answerCallbackQuery({ text: this.tr('common.cancelled') });
      try {
        await ctx.editMessageText(this.tr('bot.rmode.cancelledMsg'), {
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
        .text(this.tr('bot.rmode.btnApplyRemote'), `rmode:arm:remote:${topicId}`)
        .row()
        .text(this.tr('bot.rmode.btnSwitchDesktop'), `rmode:arm:desktop:${topicId}`)
        .row()
        .text(this.tr('common.cancel'), `rmode:cancel:${topicId}`);

      await ctx.answerCallbackQuery();
      await ctx.editMessageText(this.tr('bot.rmode.previewMsg', { text: escapeHtml(remoteText) }), {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: kb
      });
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

      const title = this.tr(mode === 'remote' ? 'bot.rmode.armedRemoteTitle' : 'bot.rmode.armedDesktopTitle');
      const kb = new InlineKeyboard()
        .text(this.tr('bot.rmode.btnSendNow'), `rmode:sendnow:${topicId}`)
        .row()
        .text(this.tr('common.cancel'), `rmode:cancel:${topicId}`);

      await ctx.answerCallbackQuery({
        text: this.tr(mode === 'remote' ? 'bot.rmode.armedRemoteToast' : 'bot.rmode.armedDesktopToast')
      });
      await ctx.editMessageText(this.tr('bot.rmode.armedBody', { title }), {
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: kb
      });
      return;
    }

    if (subAction === 'sendnow') {
      const topicId = Number(parts[2]);
      const pending = this.pendingRemoteNoteByTopic.get(topicId);
      const topic = this.opts.state.getTopicById(topicId);
      if (!pending || !topic) {
        await ctx.answerCallbackQuery({ text: this.tr('bot.rmode.sendExpired'), show_alert: true });
        return;
      }
      this.pendingRemoteNoteByTopic.delete(topicId);
      const label = this.tr(pending.mode === 'remote' ? 'bot.rmode.labelRemote' : 'bot.rmode.labelDesktop');
      await ctx.answerCallbackQuery({ text: this.tr('bot.rmode.sendingToast', { label }) });
      try {
        await ctx.editMessageText(this.tr('bot.rmode.sentNow', { label }), {
          parse_mode: 'HTML',
          reply_markup: undefined
        });
      } catch {
        // ignore
      }
      await this.forwardUserPromptToIde(topic, pending.text, this.tr('bot.rmode.sendAck', { label }));
    }
  }

  private async handleUndoCommand(topicId: number): Promise<void> {
    const topic = this.opts.state.getTopicById(topicId);
    if (!topic) return;

    const workspacePath = this.resolveWorkspacePath(topic);
    if (await this.isConversationRunning(topic.conversationId, workspacePath)) {
      await this.sendHtml(topicId, this.tr('bot.undo.runningGuard'));
      return;
    }

    const waitMsgId = await this.sendHtml(topicId, this.tr('bot.undo.loading'));

    let res: UndoListResult | undefined;
    try {
      res = (await this.opts.registry.callWindowRpc(
        'ide:listUndoCheckpoints',
        { conversationId: topic.conversationId, limit: 6 },
        { workspacePath, timeoutMs: 12_000 }
      )) as UndoListResult | undefined;
    } catch (err) {
      const msg = this.tr('bot.undo.fetchFail', { err: escapeHtml(err instanceof Error ? err.message : String(err)) });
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
      const msg = this.tr('bot.model.unavailable', {
        err: escapeHtml(res?.error || this.tr('bot.undo.unavailableDefault'))
      });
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
      const msg = this.tr('bot.undo.empty');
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
    kb.row().text(this.tr('common.cancel'), `undo:dismiss:${sessionId}`);

    const html = this.tr('bot.undo.listHeader', { lines: lines.join('\n\n') });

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
      await ctx.answerCallbackQuery({ text: this.tr('common.cancelled') });
      try {
        await ctx.editMessageText(this.tr('bot.undo.cancelledList'), { parse_mode: 'HTML', reply_markup: undefined });
      } catch {
        // ignore
      }
      return;
    }

    if (subAction === 'cancel') {
      const key = parts[2];
      if (key) this.undoConfirmCache.delete(key);
      await ctx.answerCallbackQuery({ text: this.tr('common.cancelled') });
      try {
        await ctx.editMessageText(this.tr('bot.undo.cancelledConfirm'), {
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
        await ctx.answerCallbackQuery({ text: this.tr('bot.undo.listExpired'), show_alert: true });
        return;
      }

      const topic = this.opts.state.getTopicById(session.topicId);
      if (!topic) {
        await ctx.answerCallbackQuery({ text: this.tr('bot.ia.noBinding'), show_alert: true });
        return;
      }
      const workspacePath = this.resolveWorkspacePath(topic);
      if (await this.isConversationRunning(topic.conversationId, workspacePath)) {
        await ctx.answerCallbackQuery({ text: this.tr('bot.undo.runningToast'), show_alert: true });
        return;
      }

      await ctx.answerCallbackQuery({ text: this.tr('bot.undo.previewToast') });
      try {
        await ctx.editMessageText(this.tr('bot.undo.previewLoading'), {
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
            this.tr('bot.undo.previewFail', { err: escapeHtml(err instanceof Error ? err.message : String(err)) }),
            { parse_mode: 'HTML', reply_markup: undefined }
          )
          .catch(() => undefined);
        return;
      }

      if (!preview?.ok) {
        await ctx
          .editMessageText(
            this.tr('bot.model.unavailable', {
              err: escapeHtml(preview?.error || this.tr('bot.undo.previewFailDefault'))
            }),
            { parse_mode: 'HTML', reply_markup: undefined }
          )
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
          ? this.tr('bot.undo.affectedFiles', {
              count: preview.affectedFiles.length,
              files: escapeHtml(
                preview.affectedFiles.slice(0, 15).join('\n') +
                  (preview.affectedFiles.length > 15 ? `\n... (+${preview.affectedFiles.length - 15} more)` : '')
              )
            })
          : this.tr('bot.undo.noFileChanges');

      const kb = new InlineKeyboard();
      if (preview.hasFileChanges) {
        kb.text(this.tr('bot.undo.btnExecFiles'), `undo:exec:${key}:files`)
          .row()
          .text(this.tr('bot.undo.btnExecChatOnly'), `undo:exec:${key}:chatonly`)
          .row();
      } else {
        kb.text(this.tr('bot.undo.btnExecSimple'), `undo:exec:${key}:chatonly`).row();
      }
      kb.text(this.tr('common.cancel'), `undo:cancel:${key}`);

      const timePart = item.timeLabel ? ` (${escapeHtml(item.timeLabel)})` : '';
      const html = this.tr('bot.undo.confirmCard', {
        time: timePart,
        preview: escapeHtml(item.promptPreview),
        fileBlock
      });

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
        await ctx.answerCallbackQuery({ text: this.tr('bot.undo.confirmExpired'), show_alert: true });
        return;
      }

      if (Date.now() - entry.createdAt > 60_000) {
        this.undoConfirmCache.delete(key);
        await ctx.answerCallbackQuery({ text: this.tr('bot.undo.timeoutToast'), show_alert: true });
        await ctx
          .editMessageText(this.tr('bot.undo.timeoutMsg'), {
            parse_mode: 'HTML',
            reply_markup: undefined
          })
          .catch(() => undefined);
        return;
      }

      const topic = this.opts.state.getTopicById(entry.topicId);
      if (!topic) {
        this.undoConfirmCache.delete(key);
        await ctx.answerCallbackQuery({ text: this.tr('bot.diff.noTopic'), show_alert: true });
        return;
      }

      const workspacePath = this.resolveWorkspacePath(topic);
      if (await this.isConversationRunning(topic.conversationId, workspacePath)) {
        await ctx.answerCallbackQuery({ text: this.tr('bot.undo.runningToast'), show_alert: true });
        return;
      }

      this.undoConfirmCache.delete(key);
      const revertFiles = mode === 'files';
      await ctx.answerCallbackQuery({ text: this.tr('bot.undo.execToast') });
      await ctx
        .editMessageText(this.tr('bot.undo.execLoading'), {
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
            this.tr('bot.undo.execFail', { err: escapeHtml(err instanceof Error ? err.message : String(err)) }),
            { parse_mode: 'HTML', reply_markup: undefined }
          )
          .catch(() => undefined);
        return;
      }

      if (!execRes?.ok) {
        await ctx
          .editMessageText(
            this.tr('bot.undo.execFail', { err: escapeHtml(execRes?.detail || this.tr('common.unknownError')) }),
            { parse_mode: 'HTML', reply_markup: undefined }
          )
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
          ? this.tr('bot.undo.modeFiles')
          : this.tr('bot.undo.modeChatOnly')
        : this.tr('bot.undo.modeSimple');

      const fullRestoredPrompt = (execRes.restoredPromptText || entry.item.promptPreview || '').trim();
      const clearNote =
        execRes.inputCleared === false ? this.tr('bot.undo.clearedWarn') : this.tr('bot.undo.clearedOk');

      const statusHeader = this.tr('bot.undo.doneHeader', { mode: modeLabel, clearNote });

      if (!fullRestoredPrompt) {
        await ctx
          .editMessageText(statusHeader, { parse_mode: 'HTML', reply_markup: undefined })
          .catch(() => undefined);
        return;
      }

      const inlineBlock =
        `${statusHeader}\n\n` +
        `${this.tr('bot.undo.restoredCopyHint')}\n` +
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
          .editMessageText(`${statusHeader}\n\n${this.tr('bot.undo.restoredLongHint')}`, {
            parse_mode: 'HTML',
            reply_markup: undefined
          })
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
          const partLabel =
            chunks.length > 1 ? this.tr('bot.undo.restoredPart', { idx: i + 1, total: chunks.length }) : '';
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
      mentionPrefix = `${buildMentionHtml(cfg.telegramUsername, cfg.telegramUserId, this.tr('mention.fallback'))} 🔔\n`;
      this.opts.onStateChanged();
    }

    const header = `${mentionPrefix}${options?.headerHtml || ''}`;
    const bodyHtml = markdownToTelegramHtml(rawMarkdown);
    const fullHtml = `${header}${bodyHtml}`;

    if (fullHtml.length <= TELEGRAM_SAFE_HTML_LIMIT) {
      await this.sendHtml(topicId, fullHtml);
    } else {
      const previewMd = rawMarkdown.slice(0, 1200).trimEnd() + this.tr('bot.reply.truncated');
      await this.sendHtml(topicId, `${header}${markdownToTelegramHtml(previewMd)}`);

      const chatId = this.getConfiguredChatId();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      await this.bot.api.sendDocument(
        chatId,
        new InputFile(Buffer.from(rawMarkdown, 'utf8'), `reply-${stamp}.md`),
        {
          message_thread_id: topicId,
          caption: this.tr('bot.reply.docCaption')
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
