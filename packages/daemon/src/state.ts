import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_DAEMON_CONFIG,
  isLocaleSetting,
  resolveLocale,
  type DaemonConfig,
  type LocaleSetting,
  type ProjectMapping,
  type SupportedLocale,
  type SyncMap,
  type TopicBinding
} from '@agy-tg/shared';
import { ensureHomeDir, writeJsonAtomic, type DaemonPaths } from './paths.js';

const DEFAULT_SYNC_MAP: SyncMap = {
  version: 1,
  globalNotifyOnce: false,
  servicePaused: false,
  projectAliases: {},
  projects: {},
  topics: {}
};

function hashPromptText(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
  return crypto.createHash('sha1').update(normalized).digest('hex').slice(0, 12);
}

export class StateManager {
  private config: DaemonConfig;
  private syncMap: SyncMap;

  constructor(private readonly paths: DaemonPaths) {
    ensureHomeDir(paths);
    this.config = this.loadConfig();
    this.syncMap = this.loadSyncMap();
  }

  private loadConfig(): DaemonConfig {
    try {
      if (fs.existsSync(this.paths.configPath)) {
        const raw = JSON.parse(fs.readFileSync(this.paths.configPath, 'utf8')) as Partial<DaemonConfig>;
        return { ...DEFAULT_DAEMON_CONFIG, ...raw };
      }
    } catch {
      // Fall back to defaults on corrupted file
    }
    return { ...DEFAULT_DAEMON_CONFIG };
  }

  private loadSyncMap(): SyncMap {
    try {
      if (fs.existsSync(this.paths.syncMapPath)) {
        const raw = JSON.parse(fs.readFileSync(this.paths.syncMapPath, 'utf8')) as Partial<SyncMap>;
        return {
          ...DEFAULT_SYNC_MAP,
          ...raw,
          version: 1,
          projectAliases: raw.projectAliases ?? {},
          projects: raw.projects ?? {},
          topics: raw.topics ?? {}
        };
      }
    } catch {
      // Fall back to defaults on corrupted file
    }
    return {
      ...DEFAULT_SYNC_MAP,
      projectAliases: {},
      projects: {},
      topics: {}
    };
  }

  getConfig(): DaemonConfig {
    return { ...this.config };
  }

  getEffectiveLocale(): SupportedLocale {
    return resolveLocale(this.config.language, this.config.ideLanguage);
  }

  setLanguage(language: LocaleSetting, ideLanguage?: string): { language: LocaleSetting; effectiveLocale: SupportedLocale } {
    const nextLang: LocaleSetting = isLocaleSetting(language) ? language : 'auto';
    const patch: Partial<DaemonConfig> = { language: nextLang };
    if (typeof ideLanguage === 'string' && ideLanguage.trim()) {
      patch.ideLanguage = ideLanguage.trim();
    }
    this.updateConfig(patch);
    return {
      language: this.config.language,
      effectiveLocale: this.getEffectiveLocale()
    };
  }

  updateConfig(patch: Partial<DaemonConfig>): DaemonConfig {
    const cleanPatch: Partial<DaemonConfig> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (value !== undefined) {
        if (key === 'language' && !isLocaleSetting(value)) {
          continue;
        }
        (cleanPatch as Record<string, unknown>)[key] = value;
      }
    }
    this.config = { ...this.config, ...cleanPatch };
    writeJsonAtomic(this.paths.configPath, this.config, 0o600);
    return this.getConfig();
  }

  getSyncMap(): SyncMap {
    return this.syncMap;
  }

  isTelegramConfigured(): boolean {
    return Boolean(this.config.telegramBotToken.trim() && this.config.telegramChatId.trim());
  }

  toggleGlobalNotifyOnce(value?: boolean): boolean {
    const next = typeof value === 'boolean' ? value : !this.syncMap.globalNotifyOnce;
    this.syncMap.globalNotifyOnce = next;
    this.saveSyncMap();
    return next;
  }

  isServicePaused(): boolean {
    return Boolean(this.syncMap.servicePaused);
  }

  toggleServicePaused(value?: boolean): boolean {
    const next = typeof value === 'boolean' ? value : !this.syncMap.servicePaused;
    this.syncMap.servicePaused = next;
    this.saveSyncMap();
    return next;
  }

  setLobbyTopicId(topicId?: number): void {
    this.syncMap.lobbyTopicId = topicId;
    this.saveSyncMap();
  }

  upsertProject(projectId: string, workspacePath: string, name?: string): ProjectMapping {
    const existing = this.syncMap.projects[projectId];
    const cleanName = name || path.basename(workspacePath) || projectId.slice(0, 8);
    const mapping: ProjectMapping = {
      projectId,
      workspacePath,
      name: cleanName,
      alias: existing?.alias,
      updatedAt: new Date().toISOString()
    };
    this.syncMap.projects[projectId] = mapping;
    this.saveSyncMap();
    return mapping;
  }

  getProjectAlias(originalName: string, workspacePath?: string, projectId?: string): string | undefined {
    const aliases = this.syncMap.projectAliases ?? {};
    if (workspacePath && aliases[workspacePath]) return aliases[workspacePath];
    if (projectId && this.syncMap.projects[projectId]?.alias) return this.syncMap.projects[projectId].alias;
    if (originalName && aliases[originalName]) return aliases[originalName];
    return undefined;
  }

  getProjectDisplayName(originalName: string, workspacePath?: string, projectId?: string): string {
    return this.getProjectAlias(originalName, workspacePath, projectId) || originalName;
  }

  setProjectAlias(
    target: { projectId?: string; workspacePath?: string; originalName: string },
    rawAlias: string | null
  ): { displayName: string; updatedTopics: TopicBinding[] } {
    const cleanAlias = rawAlias?.trim() || '';
    const isReset = !cleanAlias || cleanAlias === '-' || cleanAlias.toLowerCase() === 'reset';

    if (!this.syncMap.projectAliases) {
      this.syncMap.projectAliases = {};
    }

    const keys = [target.workspacePath, target.originalName].filter((k): k is string => Boolean(k));
    for (const k of keys) {
      if (isReset) {
        delete this.syncMap.projectAliases[k];
      } else {
        this.syncMap.projectAliases[k] = cleanAlias;
      }
    }

    for (const proj of Object.values(this.syncMap.projects)) {
      const matches =
        (target.projectId && proj.projectId === target.projectId) ||
        (target.workspacePath && proj.workspacePath === target.workspacePath) ||
        proj.name === target.originalName;
      if (matches) {
        proj.alias = isReset ? undefined : cleanAlias;
        proj.updatedAt = new Date().toISOString();
      }
    }

    const displayName = isReset ? target.originalName : cleanAlias;
    const updatedTopics: TopicBinding[] = [];
    for (const topic of Object.values(this.syncMap.topics)) {
      const orig = topic.originalProjectName || topic.projectName;
      const matches =
        (target.projectId && topic.projectId === target.projectId) ||
        (target.workspacePath && topic.workspacePath === target.workspacePath) ||
        orig === target.originalName ||
        topic.projectName === target.originalName;
      if (matches) {
        if (!topic.originalProjectName) {
          topic.originalProjectName = target.originalName;
        }
        if (target.workspacePath && !topic.workspacePath) {
          topic.workspacePath = target.workspacePath;
        }
        topic.projectName = displayName;
        topic.updatedAt = new Date().toISOString();
        updatedTopics.push(topic);
      }
    }

    this.saveSyncMap();
    return { displayName, updatedTopics };
  }

  recordTgPrompt(topicId: number, prompt: string): void {
    const topic = this.getTopicById(topicId);
    if (!topic) return;
    const h = hashPromptText(prompt);
    const list = topic.tgPromptHashes ? [...topic.tgPromptHashes] : [];
    list.push(h);
    topic.tgPromptHashes = list.slice(-30);
    this.saveSyncMap();
  }

  isTgSentPrompt(topicId: number, prompt: string): boolean {
    const topic = this.getTopicById(topicId);
    if (!topic?.tgPromptHashes?.length) return false;
    return topic.tgPromptHashes.includes(hashPromptText(prompt));
  }

  getProject(projectId?: string): ProjectMapping | undefined {
    if (!projectId) return undefined;
    return this.syncMap.projects[projectId];
  }

  listProjects(): ProjectMapping[] {
    return Object.values(this.syncMap.projects);
  }

  upsertTopic(binding: TopicBinding): TopicBinding {
    binding.updatedAt = new Date().toISOString();
    this.syncMap.topics[String(binding.topicId)] = binding;
    this.saveSyncMap();
    return binding;
  }

  getTopicById(topicId: number): TopicBinding | undefined {
    return this.syncMap.topics[String(topicId)];
  }

  getTopicByConversationId(conversationId: string): TopicBinding | undefined {
    return Object.values(this.syncMap.topics).find((t) => t.conversationId === conversationId);
  }

  listTopics(): TopicBinding[] {
    return Object.values(this.syncMap.topics).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  removeTopic(topicId: number): boolean {
    const key = String(topicId);
    if (!this.syncMap.topics[key]) return false;
    delete this.syncMap.topics[key];
    this.saveSyncMap();
    return true;
  }

  activateTopic(topicId: number, durationMinutes?: number): TopicBinding | undefined {
    const topic = this.getTopicById(topicId);
    if (!topic) return undefined;
    const mins = durationMinutes ?? this.config.activeTimeoutMinutes;
    topic.state = 'ACTIVE';
    topic.activeUntil = new Date(Date.now() + mins * 60_000).toISOString();
    topic.updatedAt = new Date().toISOString();
    this.saveSyncMap();
    return topic;
  }

  deactivateTopic(topicId: number): TopicBinding | undefined {
    const topic = this.getTopicById(topicId);
    if (!topic) return undefined;
    topic.state = 'IDLE';
    topic.activeUntil = undefined;
    topic.updatedAt = new Date().toISOString();
    this.saveSyncMap();
    return topic;
  }

  setTopicNotifyOnce(topicId: number, value: boolean): TopicBinding | undefined {
    const topic = this.getTopicById(topicId);
    if (!topic) return undefined;
    topic.notifyOnce = value;
    topic.updatedAt = new Date().toISOString();
    this.saveSyncMap();
    return topic;
  }

  isNotifyOnceArmed(topicId: number): boolean {
    const topic = this.getTopicById(topicId);
    return Boolean(this.syncMap.globalNotifyOnce || topic?.notifyOnce);
  }

  consumeNotifyOnce(topicId: number): boolean {
    const topic = this.getTopicById(topicId);
    const shouldNotify = Boolean(this.syncMap.globalNotifyOnce || topic?.notifyOnce);
    if (!shouldNotify) return false;
    this.syncMap.globalNotifyOnce = false;
    if (topic) {
      topic.notifyOnce = false;
      topic.updatedAt = new Date().toISOString();
    }
    this.saveSyncMap();
    return true;
  }

  updateTopicCursor(topicId: number, lastSyncedLine: number, transcriptPath?: string): void {
    const topic = this.getTopicById(topicId);
    if (!topic) return;
    topic.lastSyncedLine = lastSyncedLine;
    if (transcriptPath) topic.transcriptPath = transcriptPath;
    topic.updatedAt = new Date().toISOString();
    this.saveSyncMap();
  }

  markTurnReviewed(topicId: number, turnLine: number, decision: 'accepted' | 'rejected' | 'desktop'): void {
    const topic = this.getTopicById(topicId);
    if (!topic) return;
    topic.lastReviewedTurnLine = turnLine;
    topic.lastReviewDecision = decision;
    topic.updatedAt = new Date().toISOString();
    this.saveSyncMap();
  }

  getActiveTopicCount(): number {
    const now = Date.now();
    let count = 0;
    for (const topic of Object.values(this.syncMap.topics)) {
      if (topic.state === 'ACTIVE') {
        if (!topic.activeUntil || Date.parse(topic.activeUntil) > now) {
          count++;
        }
      }
    }
    return count;
  }

  getTotalTopicCount(): number {
    return Object.keys(this.syncMap.topics).length;
  }

  saveSyncMap(): void {
    writeJsonAtomic(this.paths.syncMapPath, this.syncMap, 0o600);
  }
}
