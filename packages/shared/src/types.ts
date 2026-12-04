import type { LocaleSetting, SupportedLocale } from './i18n/index.js';

export type TopicSyncState = 'ACTIVE' | 'IDLE';

export interface DaemonConfig {
  telegramBotToken: string;
  telegramChatId: string;
  telegramUsername: string;
  telegramUserId: string;
  activeTimeoutMinutes: number;
  pullPageSize: number;
  daemonPort: number;
  idleShutdownMs: number;
  remoteModePrompt: string;
  language: LocaleSetting;
  ideLanguage: string;
}

export const DEFAULT_DAEMON_CONFIG: DaemonConfig = {
  telegramBotToken: '',
  telegramChatId: '',
  telegramUsername: '',
  telegramUserId: '',
  activeTimeoutMinutes: 30,
  pullPageSize: 8,
  daemonPort: 48921,
  idleShutdownMs: 12_000,
  remoteModePrompt: '',
  language: 'auto',
  ideLanguage: ''
};

export interface ProjectMapping {
  projectId: string;
  workspacePath: string;
  name: string;
  alias?: string;
  updatedAt: string;
}

export interface TopicBinding {
  topicId: number;
  conversationId: string;
  projectId?: string;
  projectName: string;
  originalProjectName?: string;
  workspacePath?: string;
  title: string;
  state: TopicSyncState;
  activeUntil?: string;
  notifyOnce: boolean;
  transcriptPath?: string;
  lastSyncedLine?: number;
  lastReviewedTurnLine?: number;
  lastReviewDecision?: 'accepted' | 'rejected' | 'desktop';
  tgPromptHashes?: string[];
  updatedAt: string;
}

export interface SyncMap {
  version: 1;
  globalNotifyOnce: boolean;
  servicePaused?: boolean;
  lobbyTopicId?: number;
  projectAliases?: Record<string, string>;
  projects: Record<string, ProjectMapping>;
  topics: Record<string, TopicBinding>;
}

export interface DaemonMetadata {
  pid: number;
  port: number;
  authToken: string;
  startedAt: string;
  version: string;
}

export interface ConnectedWindowInfo {
  windowId: string;
  workspacePaths: string[];
  hasLsCreds: boolean;
  connectedAt: string;
}

export interface DaemonStatusSnapshot {
  pid: number;
  port: number;
  version: string;
  startedAt: string;
  uptimeSec: number;
  connectedWindows: number;
  globalNotifyOnce: boolean;
  servicePaused: boolean;
  language: LocaleSetting;
  effectiveLocale: SupportedLocale;
  activeTopics: number;
  totalTopics: number;
  telegramConfigured: boolean;
  botTokenConfigured: boolean;
  lobbyBound: boolean;
  lobbyTopicId?: number;
  pendingBindAvailable: boolean;
  botRunning: boolean;
  botUsername?: string;
  windows: ConnectedWindowInfo[];
}

export interface PendingLobbyBindInfo {
  code: string;
  chatId: string;
  lobbyTopicId?: number;
  chatTitle?: string;
  userId: string;
  username: string;
  createdAt: string;
}

export interface ConfirmBindResult {
  ok: boolean;
  chatId?: string;
  lobbyTopicId?: number;
  chatTitle?: string;
  userId?: string;
  username?: string;
  error?: string;
}

export interface ConversationRecord {
  id: string;
  metadata?: {
    createTime?: string;
    projectId?: string;
    environmentId?: string;
    parentConversationId?: string;
    rootConversationId?: string;
    tags?: string[];
  };
  annotations?: {
    title?: string;
    tags?: string[];
    archived?: boolean;
    pinned?: boolean;
    starred?: boolean;
    conversationGroupId?: string;
  };
  state?: {
    summary?: string;
    runState?: 'RUN_STATE_IDLE' | 'RUN_STATE_RUNNING' | 'RUN_STATE_CANCELLING' | string;
    updateTime?: string;
  };
}

export interface TelegramTestResult {
  ok: boolean;
  botUsername?: string;
  botId?: number;
  chatTitle?: string;
  chatType?: string;
  isForum?: boolean;
  error?: string;
}

export interface PendingInteractionOption {
  index: number;
  badge: string;
  label: string;
  isWriteIn: boolean;
  placeholder?: string;
  checked?: boolean;
}

export interface PendingInteractionCard {
  conversationId: string;
  fingerprint: string;
  kind: 'approval' | 'question' | 'confirm';
  promptText: string;
  multiSelect: boolean;
  options: PendingInteractionOption[];
  hasSkip: boolean;
  submitLabel: string;
}

export type InteractionResponseAction =
  | { kind: 'select_and_submit'; optionIndex: number }
  | { kind: 'writein_and_submit'; optionIndex: number; text: string }
  | { kind: 'toggle_multi_and_submit'; optionIndices: number[] }
  | { kind: 'skip' }
  | { kind: 'submit' };

export interface InteractionRespondResult {
  ok: boolean;
  dismissed?: boolean;
  detail?: string;
}

export interface ModelSubOption {
  index: number;
  label: string;
  active: boolean;
}

export interface ModelMenuItem {
  index: number;
  rawText: string;
  displayName: string;
  currentSubLabel?: string;
  subHeader?: string;
  subOptions: ModelSubOption[];
}

export interface ModelListResult {
  available: boolean;
  currentModel: string;
  models: ModelMenuItem[];
  error?: string;
}

export interface ModelSelectResult {
  ok: boolean;
  currentModel?: string;
  detail?: string;
}

export interface SlashCommandItem {
  name: string;
  description: string;
}

export interface SlashCommandListResult {
  available: boolean;
  commands: SlashCommandItem[];
  error?: string;
}

export interface SidebarConversationProject {
  conversationId: string;
  title: string;
  projectName: string;
}

export interface SidebarProjectRecord {
  projectId: string;
  name: string;
  workspacePath?: string;
}

export interface SidebarProjectsResult {
  available: boolean;
  items: SidebarConversationProject[];
  projects?: SidebarProjectRecord[];
  error?: string;
}

export interface UndoCheckpointItem {
  index: number;
  promptPreview: string;
  timeLabel: string;
  fingerprint: string;
}

export interface UndoListResult {
  available: boolean;
  items: UndoCheckpointItem[];
  error?: string;
}

export interface UndoPreviewResult {
  ok: boolean;
  hasFileChanges: boolean;
  affectedFiles: string[];
  summaryText: string;
  error?: string;
}

export interface UndoExecuteResult {
  ok: boolean;
  detail?: string;
  restoredPromptText?: string;
  inputCleared?: boolean;
}
