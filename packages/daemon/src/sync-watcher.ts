import { t } from '@agy-tg/shared';
import { extractLocalImagePaths } from './formatter.js';
import type { DaemonLogger } from './logger.js';
import type { StateManager } from './state.js';
import type { TelegramBotEngine } from './telegram-bot.js';
import {
  extractLatestTurnChanges,
  findRecentArtifactImages,
  readTranscriptEvents
} from './transcript.js';

export class SyncWatcher {
  private timer: NodeJS.Timeout | null = null;
  private enabled = false;
  private ticking = false;
  private readonly lastCheckMsByTopic = new Map<number, number>();

  constructor(
    private readonly opts: {
      state: StateManager;
      bot: TelegramBotEngine;
      logger: DaemonLogger;
      onStateChanged: () => void;
      pollIntervalMs?: number;
    }
  ) {}

  isPolling(): boolean {
    return this.timer !== null;
  }

  shouldPoll(): boolean {
    if (!this.enabled) return false;
    if (this.opts.state.isServicePaused()) return false;
    if (!this.opts.bot.isRunning()) return false;
    const syncMap = this.opts.state.getSyncMap();
    if (syncMap.globalNotifyOnce) return true;
    return this.opts.state.listTopics().some((t) => t.state === 'ACTIVE' || t.notifyOnce);
  }

  start(): void {
    this.enabled = true;
    this.syncSchedule();
  }

  stop(): void {
    this.enabled = false;
    this.clearTimer(false);
  }

  /**
   * Event-driven scheduler: starts the 2s polling timer ONLY while at least one Topic is ACTIVE
   * or Notify-Once is armed; clears the interval completely (zero idle wakeups) when all idle.
   */
  syncSchedule(): void {
    if (this.shouldPoll()) {
      if (!this.timer) {
        const interval = this.opts.pollIntervalMs ?? 2000;
        this.timer = setInterval(() => {
          void this.tick();
        }, interval);
        this.opts.logger.info('SyncWatcher started on-demand polling', { intervalMs: interval });
      }
    } else {
      this.clearTimer(true);
    }
  }

  private clearTimer(logSleep: boolean): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      if (logSleep) {
        this.opts.logger.info('SyncWatcher entered idle sleep (no active topics or notify-once)');
      }
    }
  }

  private async tick(): Promise<void> {
    if (this.ticking || !this.opts.bot.isRunning()) return;
    this.ticking = true;

    try {
      const now = Date.now();
      const syncMap = this.opts.state.getSyncMap();
      const topics = this.opts.state.listTopics();

      for (const topic of topics) {
        const isActive = topic.state === 'ACTIVE';
        const watchForNotifyOnce = Boolean(syncMap.globalNotifyOnce || topic.notifyOnce);

        // Handle Active timeout expiration
        if (isActive && topic.activeUntil && Date.parse(topic.activeUntil) <= now) {
          this.opts.state.deactivateTopic(topic.topicId);
          this.opts.bot.clearProgressMessage(topic.topicId);
          await this.opts.bot.updateTopicTitle(topic);
          await this.opts.bot.sendHtml(
            topic.topicId,
            t(this.opts.state.getEffectiveLocale(), 'watcher.idleTimeout')
          );
          this.opts.onStateChanged();
          continue;
        }

        // Skip completely idle topics when Notify-Once is not armed (zero spam, zero I/O!)
        if (!isActive && !watchForNotifyOnce) {
          continue;
        }

        const fromLine = topic.lastSyncedLine ?? 0;
        const read = readTranscriptEvents(topic.conversationId, fromLine, topic.transcriptPath);

        if (read.totalLines > fromLine) {
          const sinceMs = this.lastCheckMsByTopic.get(topic.topicId) ?? now - 60_000;
          this.lastCheckMsByTopic.set(topic.topicId, now);

          const userEvents = read.events.filter((e) => e.kind === 'user');
          const toolEvents = read.events.filter((e) => e.kind === 'tool_activity');
          const replyEvents = read.events.filter((e) => e.kind === 'assistant_reply');
          const finalReplies = replyEvents.filter((e) => !e.hasToolCalls);

          // If topic is ACTIVE or a final reply arrived (Notify-Once wake), process transcript BEFORE polling UI cards
          // so any interim commentary text emitted alongside tool_calls always appears ABOVE the approval/question card!
          if (isActive || finalReplies.length > 0) {
            this.opts.state.updateTopicCursor(topic.topicId, read.totalLines, read.filePath ?? undefined);

            // Forward host-sent user prompts (skip prompts sent from Telegram to avoid echo)
            for (const uev of userEvents) {
              if (!this.opts.state.isTgSentPrompt(topic.topicId, uev.text)) {
                await this.opts.bot.sendHostUserPrompt(topic.topicId, uev.text);
              }
            }

            // Forward Agent intermediate progress commentary as real formatted Markdown messages while ACTIVE
            const interimReplies = replyEvents.filter((e) => e.hasToolCalls);
            if (isActive && interimReplies.length > 0) {
              this.opts.bot.clearProgressMessage(topic.topicId);
              for (const interim of interimReplies) {
                await this.opts.bot.sendMarkdownReply(topic.topicId, interim.text, {
                  consumeNotifyOnce: false,
                  imagePaths: extractLocalImagePaths(interim.text)
                });
              }
            }

            // Show merged tool progress while ACTIVE (always placed below any new intermediate commentary)
            if (isActive && finalReplies.length === 0 && toolEvents.length > 0) {
              const latestTool = toolEvents[toolEvents.length - 1];
              const toolText = latestTool.tools
                .map((tool) => (tool.detail ? `${tool.name}(${tool.detail})` : tool.name))
                .join(', ');
              await this.opts.bot.upsertProgressMessage(
                topic.topicId,
                t(this.opts.state.getEffectiveLocale(), 'watcher.toolRunning', { tools: toolText })
              );
            }

            // Deliver final assistant reply!
            if (finalReplies.length > 0) {
              const finalReply = finalReplies[finalReplies.length - 1];

              // Promote IDLE -> ACTIVE when triggered by Notify-Once (per spec!)
              if (!isActive) {
                this.opts.state.activateTopic(topic.topicId);
                await this.opts.bot.updateTopicTitle(topic);
                this.opts.onStateChanged();
              } else {
                // Renew active timer on fresh output
                this.opts.state.activateTopic(topic.topicId);
              }

              this.opts.bot.clearProgressMessage(topic.topicId);

              const embeddedImgs = extractLocalImagePaths(finalReply.text);
              const recentArtifacts = findRecentArtifactImages(topic.conversationId, sinceMs);
              await this.opts.bot.sendMarkdownReply(topic.topicId, finalReply.text, {
                consumeNotifyOnce: true,
                imagePaths: [...embeddedImgs, ...recentArtifacts]
              });

              // Auto-push per-turn code change confirmation card whenever this turn edited workspace files
              const workspacePath = this.opts.bot.resolveTopicWorkspacePath(topic);
              const turnChanges = extractLatestTurnChanges(
                topic.conversationId,
                workspacePath,
                topic.transcriptPath
              );
              if (turnChanges.files.length > 0) {
                await this.opts.bot.sendTurnChangeReviewCard(topic, turnChanges);
              }
            }
          }
        }

        // Check for native IDE permission approval / ask_question interactive cards AFTER flushing interim text
        // (Still runs even when transcript had no new lines yet, or while IDLE with Notify-Once armed!)
        await this.opts.bot.pollTopicInteraction(topic);

        // If this topic has an unresolved diff review card, check if user already accepted/rejected on desktop
        if (isActive) {
          await this.opts.bot.pollTopicReviewStatus(topic);
        }
      }
    } catch (err) {
      this.opts.logger.error('SyncWatcher tick error', {
        error: err instanceof Error ? err.message : String(err)
      });
    } finally {
      this.ticking = false;
      this.syncSchedule();
    }
  }
}
