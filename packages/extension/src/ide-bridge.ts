import fs from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import {
  t,
  type ConversationRecord,
  type IdeRpcMethod,
  type InteractionRespondResult,
  type InteractionResponseAction,
  type ModelListResult,
  type ModelSelectResult,
  type PendingInteractionCard,
  type SidebarProjectsResult,
  type SlashCommandListResult,
  type SupportedLocale,
  type UndoExecuteResult,
  type UndoListResult,
  type UndoPreviewResult
} from '@agy-tg/shared';

interface AntigravityExtensionExports {
  port?: number | (() => number | Promise<number>);
  csrfToken?: string | (() => string | Promise<string>);
}

interface OptionalCdpPromptInput {
  name: string;
  isAvailable: (port: number) => Promise<boolean>;
  injectText: (
    port: number,
    prompt: string,
    options?: { workspaceHint?: string; conversationId?: string; pressEnter?: boolean }
  ) => Promise<{ ok: boolean; detail?: string }>;
}

interface OptionalCdpApprovalUi {
  name: string;
  inspectInteraction: (
    port: number,
    conversationId: string,
    workspaceHint?: string
  ) => Promise<PendingInteractionCard | null>;
  respondInteraction: (
    port: number,
    conversationId: string,
    action: InteractionResponseAction,
    workspaceHint?: string,
    locale?: SupportedLocale
  ) => Promise<InteractionRespondResult>;
  inspectPendingReview?: (port: number, workspaceHint?: string) => Promise<boolean>;
}

interface OptionalCdpModelSelector {
  name: string;
  listModels: (port: number, workspaceHint?: string, locale?: SupportedLocale) => Promise<ModelListResult>;
  selectModel: (
    port: number,
    modelIndex: number,
    subOptionLabel: string | undefined,
    workspaceHint?: string,
    locale?: SupportedLocale
  ) => Promise<ModelSelectResult>;
}

interface OptionalCdpSlashCommands {
  name: string;
  listSlashCommands: (port: number, workspaceHint?: string, locale?: SupportedLocale) => Promise<SlashCommandListResult>;
  injectSlashCommand: (
    port: number,
    commandName: string,
    promptText: string,
    options?: { workspaceHint?: string; pressSend?: boolean; locale?: SupportedLocale }
  ) => Promise<{ ok: boolean; chipSelected?: boolean; detail?: string }>;
}

interface OptionalCdpSidebarProjects {
  name: string;
  listSidebarProjects: (port: number, workspaceHint?: string, locale?: SupportedLocale) => Promise<SidebarProjectsResult>;
}

interface OptionalCdpConversationUndo {
  name: string;
  listUndoCheckpoints: (
    port: number,
    workspaceHint?: string,
    limit?: number,
    locale?: SupportedLocale
  ) => Promise<UndoListResult>;
  previewUndoCheckpoint: (
    port: number,
    checkpointIndex: number,
    expectedPromptPreview: string,
    workspaceHint?: string,
    locale?: SupportedLocale
  ) => Promise<UndoPreviewResult>;
  executeUndoCheckpoint: (
    port: number,
    checkpointIndex: number,
    expectedPromptPreview: string,
    revertFiles: boolean,
    workspaceHint?: string,
    locale?: SupportedLocale
  ) => Promise<UndoExecuteResult>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class IdeBridge {
  private uiQueue: Promise<unknown> = Promise.resolve();
  private uiBusyCount = 0;
  private lastOpenedConversationId: string | null = null;
  private cachedPromptInputAdapter: OptionalCdpPromptInput | null | undefined = undefined;
  private cachedApprovalUiAdapter: OptionalCdpApprovalUi | null | undefined = undefined;
  private cachedModelSelectorAdapter: OptionalCdpModelSelector | null | undefined = undefined;
  private cachedSlashCommandsAdapter: OptionalCdpSlashCommands | null | undefined = undefined;
  private cachedSidebarProjectsAdapter: OptionalCdpSidebarProjects | null | undefined = undefined;
  private cachedConversationUndoAdapter: OptionalCdpConversationUndo | null | undefined = undefined;

  constructor(
    private readonly options: {
      extensionPath: string;
      getCdpPort: () => number;
      getLocale: () => SupportedLocale;
    }
  ) {}

  /**
   * Serializes all IDE chat-UI mutating/switching operations so concurrent Telegram Topics
   * never fight over the active conversation tab or read half-switched DOM state.
   */
  private enqueueUiTask<T>(fn: () => Promise<T>): Promise<T> {
    this.uiBusyCount++;
    const task = this.uiQueue.then(async () => {
      try {
        return await fn();
      } finally {
        this.uiBusyCount = Math.max(0, this.uiBusyCount - 1);
      }
    });
    this.uiQueue = task.catch(() => undefined);
    return task;
  }

  private async switchToConversation(conversationId: string, settleMs = 450): Promise<void> {
    const alreadyFocused = this.lastOpenedConversationId === conversationId;
    await vscode.commands.executeCommand('antigravity.openConversation', conversationId);
    this.lastOpenedConversationId = conversationId;
    await sleep(alreadyFocused ? Math.min(settleMs, 250) : settleMs);
  }

  getWorkspacePaths(): string[] {
    return (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath);
  }

  private loadOptionalAdapter<T>(fileName: string, validate: (mod: Record<string, unknown>) => boolean): T | null {
    const candidate = path.join(this.options.extensionPath, 'dist', fileName);
    if (!fs.existsSync(candidate)) {
      return null;
    }
    try {
      // Dynamic path keeps esbuild from statically requiring optional CDP adapters
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require(candidate) as Record<string, unknown>;
      if (mod && validate(mod)) {
        return mod as unknown as T;
      }
    } catch {
      // Gracefully ignore missing/corrupted optional adapter
    }
    return null;
  }

  /** Optional `dist/cdp-prompt-input.js`: remote text insertion & send. */
  private getOptionalPromptInputAdapter(): OptionalCdpPromptInput | null {
    if (this.cachedPromptInputAdapter === undefined) {
      this.cachedPromptInputAdapter = this.loadOptionalAdapter<OptionalCdpPromptInput>(
        'cdp-prompt-input.js',
        (m) => typeof m.isAvailable === 'function' && typeof m.injectText === 'function'
      );
    }
    return this.cachedPromptInputAdapter;
  }

  /** Optional `dist/cdp-approval-ui.js`: permission/question cards & Accept/Reject review bar sync. */
  private getOptionalApprovalUiAdapter(): OptionalCdpApprovalUi | null {
    if (this.cachedApprovalUiAdapter === undefined) {
      this.cachedApprovalUiAdapter = this.loadOptionalAdapter<OptionalCdpApprovalUi>(
        'cdp-approval-ui.js',
        (m) => typeof m.inspectInteraction === 'function' && typeof m.respondInteraction === 'function'
      );
    }
    return this.cachedApprovalUiAdapter;
  }

  /** Optional `dist/cdp-model-selector.js`: dynamic model & thinking effort switcher. */
  private getOptionalModelSelectorAdapter(): OptionalCdpModelSelector | null {
    if (this.cachedModelSelectorAdapter === undefined) {
      this.cachedModelSelectorAdapter = this.loadOptionalAdapter<OptionalCdpModelSelector>(
        'cdp-model-selector.js',
        (m) => typeof m.listModels === 'function' && typeof m.selectModel === 'function'
      );
    }
    return this.cachedModelSelectorAdapter;
  }

  /** Optional `dist/cdp-slash-commands.js`: dynamic native `/` command list & chip injection. */
  private getOptionalSlashCommandsAdapter(): OptionalCdpSlashCommands | null {
    if (this.cachedSlashCommandsAdapter === undefined) {
      this.cachedSlashCommandsAdapter = this.loadOptionalAdapter<OptionalCdpSlashCommands>(
        'cdp-slash-commands.js',
        (m) => typeof m.listSlashCommands === 'function' && typeof m.injectSlashCommand === 'function'
      );
    }
    return this.cachedSlashCommandsAdapter;
  }

  /** Optional `dist/cdp-sidebar-projects.js`: authoritative conversation -> project name mapping from sidebar DOM. */
  private getOptionalSidebarProjectsAdapter(): OptionalCdpSidebarProjects | null {
    if (this.cachedSidebarProjectsAdapter === undefined) {
      this.cachedSidebarProjectsAdapter = this.loadOptionalAdapter<OptionalCdpSidebarProjects>(
        'cdp-sidebar-projects.js',
        (m) => typeof m.listSidebarProjects === 'function'
      );
    }
    return this.cachedSidebarProjectsAdapter;
  }

  /** Optional `dist/cdp-conversation-undo.js`: native "Undo to this point" checkpoint preview & revert. */
  private getOptionalConversationUndoAdapter(): OptionalCdpConversationUndo | null {
    if (this.cachedConversationUndoAdapter === undefined) {
      this.cachedConversationUndoAdapter = this.loadOptionalAdapter<OptionalCdpConversationUndo>(
        'cdp-conversation-undo.js',
        (m) =>
          typeof m.listUndoCheckpoints === 'function' &&
          typeof m.previewUndoCheckpoint === 'function' &&
          typeof m.executeUndoCheckpoint === 'function'
      );
    }
    return this.cachedConversationUndoAdapter;
  }

  async checkCdpStatus(): Promise<{ loaded: boolean; port: number; reachable: boolean }> {
    const port = this.options.getCdpPort();
    const adapter = this.getOptionalPromptInputAdapter();
    if (!adapter || port <= 0) {
      return { loaded: Boolean(adapter), port, reachable: false };
    }
    const reachable = await adapter.isAvailable(port);
    return { loaded: true, port, reachable };
  }

  async getLsCredentials(): Promise<{ port: number; csrfToken: string } | null> {
    const ext = vscode.extensions.getExtension<AntigravityExtensionExports>('google.google-antigravity');
    if (!ext) return null;
    if (!ext.isActive) {
      try {
        await ext.activate();
      } catch {
        return null;
      }
    }
    const exp = ext.exports;
    if (!exp) return null;
    const port = typeof exp.port === 'function' ? await exp.port() : exp.port;
    const csrfToken = typeof exp.csrfToken === 'function' ? await exp.csrfToken() : exp.csrfToken;
    if (typeof port === 'number' && port > 0 && typeof csrfToken === 'string' && csrfToken.length > 0) {
      return { port, csrfToken };
    }
    return null;
  }

  async callConversationService<T = unknown>(method: string, body: Record<string, unknown> = {}): Promise<T> {
    const creds = await this.getLsCredentials();
    if (!creds) {
      throw new Error('Antigravity Language Server credentials unavailable from google.google-antigravity extension');
    }
    const res = await fetch(`http://127.0.0.1:${creds.port}/product.v1.ConversationService/${method}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': creds.csrfToken
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000)
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`ConversationService.${method} failed (${res.status}): ${errText.slice(0, 300)}`);
    }
    return (await res.json()) as T;
  }

  private async waitForTurnStarted(
    conversationId: string,
    beforeUpdateTime: string | undefined,
    timeoutMs = 2000
  ): Promise<{ started: boolean; runState: string }> {
    const deadline = Date.now() + timeoutMs;
    let lastState = 'UNKNOWN';
    while (Date.now() < deadline) {
      try {
        const conv = await this.callConversationService<ConversationRecord>('GetConversation', {
          conversationId
        });
        lastState = conv.state?.runState || 'UNKNOWN';
        const afterUpdateTime = conv.state?.updateTime;
        if (lastState === 'RUN_STATE_RUNNING' || (afterUpdateTime && afterUpdateTime !== beforeUpdateTime)) {
          return { started: true, runState: lastState };
        }
      } catch {
        // Ignore transient poll error
      }
      await sleep(400);
    }
    return { started: false, runState: lastState };
  }

  sendToConversation(
    conversationId: string,
    prompt: string
  ): Promise<{ sent: boolean; verified: boolean; conversationId: string; method: string; detail?: string }> {
    return this.enqueueUiTask(async () => {
      let beforeUpdateTime: string | undefined;
      try {
        const before = await this.callConversationService<ConversationRecord>('GetConversation', {
          conversationId
        });
        beforeUpdateTime = before.state?.updateTime;
      } catch {
        // Continue even if initial state check fails
      }

      // Step 1: Switch to target conversation (always clean & exact)
      await this.switchToConversation(conversationId, 850);

      // Path A (Optional CDP Prompt Input): bypasses cold-start userActivation, clipboard, and focus issues
      const cdpPort = this.options.getCdpPort();
      const cdp = cdpPort > 0 ? this.getOptionalPromptInputAdapter() : null;
      let cdpNote = '';
      if (cdp && (await cdp.isAvailable(cdpPort))) {
        const workspaceHint = this.getWorkspacePaths()[0]
          ? path.basename(this.getWorkspacePaths()[0])
          : undefined;
        const injected = await cdp.injectText(cdpPort, prompt, {
          workspaceHint,
          conversationId,
          pressEnter: false
        });
        if (injected.ok) {
          await sleep(150);
          await vscode.commands.executeCommand('antigravity.triggerSend');
          const check1 = await this.waitForTurnStarted(conversationId, beforeUpdateTime, 1200);
          if (check1.started) {
            return {
              sent: true,
              verified: true,
              conversationId,
              method: 'cdp_insert_triggerSend',
              detail: injected.detail
            };
          }
          // If triggerSend did not submit (e.g. background/locked window), dispatch Enter via CDP
          await cdp.injectText(cdpPort, '', { workspaceHint, conversationId, pressEnter: true });
          const check2 = await this.waitForTurnStarted(conversationId, beforeUpdateTime, 1600);
          if (check2.started) {
            return {
              sent: true,
              verified: true,
              conversationId,
              method: 'cdp_insert_enter',
              detail: injected.detail
            };
          }
          cdpNote = `cdp_not_started(${injected.detail || ''}); `;
        } else {
          cdpNote = `cdp_skip(${injected.detail || ''}); `;
        }
      }

      // Path B (Clean minimal built-in fallback — no extra focus juggling)
      const activeDocBefore = vscode.window.activeTextEditor?.document;
      const previousClipboard = await vscode.env.clipboard.readText();
      let pastedIntoCodeEditor = false;

      try {
        await vscode.env.clipboard.writeText(prompt);
        await vscode.commands.executeCommand('antigravity.panel.focus');
        await sleep(350);

        const pasteWatcher = vscode.workspace.onDidChangeTextDocument((e) => {
          if (
            activeDocBefore &&
            e.document === activeDocBefore &&
            e.document.isDirty &&
            e.contentChanges.some((c) => c.text.length > 0 && prompt.includes(c.text.trim()))
          ) {
            pastedIntoCodeEditor = true;
          }
        });
        try {
          await vscode.commands.executeCommand('editor.action.clipboardPasteAction');
          await sleep(300);
        } finally {
          pasteWatcher.dispose();
        }

        if (pastedIntoCodeEditor) {
          await vscode.commands.executeCommand('undo');
        }
      } finally {
        await vscode.env.clipboard.writeText(previousClipboard);
      }

      if (pastedIntoCodeEditor) {
        return {
          sent: false,
          verified: false,
          conversationId,
          method: 'clipboard_fallback',
          detail: `${cdpNote}reverted_editor_paste, ideFocused=${vscode.window.state.focused}`
        };
      }

      await vscode.commands.executeCommand('antigravity.triggerSend');
      const check = await this.waitForTurnStarted(conversationId, beforeUpdateTime, 2500);
      if (check.started) {
        return { sent: true, verified: true, conversationId, method: 'clipboard_fallback' };
      }

      return {
        sent: true,
        verified: false,
        conversationId,
        method: 'clipboard_fallback',
        detail: `${cdpNote}runState=${check.runState}, ideFocused=${vscode.window.state.focused}`
      };
    });
  }

  sendSlashCommandToConversation(
    conversationId: string,
    commandName: string,
    promptText: string
  ): Promise<{ sent: boolean; verified: boolean; conversationId: string; method: string; detail?: string }> {
    return this.enqueueUiTask(async () => {
      const cdpPort = this.options.getCdpPort();
      const slashAdapter = cdpPort > 0 ? this.getOptionalSlashCommandsAdapter() : null;
      if (!slashAdapter) {
        throw new Error(t(this.options.getLocale(), 'cdp.slashRequiresCdp'));
      }

      let beforeUpdateTime: string | undefined;
      try {
        const before = await this.callConversationService<ConversationRecord>('GetConversation', {
          conversationId
        });
        beforeUpdateTime = before.state?.updateTime;
      } catch {
        // Ignore
      }

      await this.switchToConversation(conversationId, 750);

      const workspaceHint = this.getWorkspacePaths()[0]
        ? path.basename(this.getWorkspacePaths()[0])
        : undefined;

      const injected = await slashAdapter.injectSlashCommand(cdpPort, commandName, promptText, {
        workspaceHint,
        pressSend: true,
        locale: this.options.getLocale()
      });
      if (!injected.ok) {
        throw new Error(injected.detail || t(this.options.getLocale(), 'cdp.slashInjectFailed'));
      }

      const check1 = await this.waitForTurnStarted(conversationId, beforeUpdateTime, 1400);
      if (check1.started) {
        return {
          sent: true,
          verified: true,
          conversationId,
          method: 'cdp_slash_send',
          detail: injected.detail
        };
      }

      // Fallback triggerSend in case send-button did not fire
      await vscode.commands.executeCommand('antigravity.triggerSend');
      const check2 = await this.waitForTurnStarted(conversationId, beforeUpdateTime, 1500);
      return {
        sent: true,
        verified: check2.started || commandName.toLowerCase() === 'btw',
        conversationId,
        method: 'cdp_slash_triggerSend',
        detail: `${injected.detail || ''}, runState=${check2.runState}`
      };
    });
  }

  async handleRpc(method: IdeRpcMethod, params: Record<string, unknown> = {}): Promise<unknown> {
    switch (method) {
      case 'ide:openConversation': {
        const conversationId = String(params.conversationId || '');
        if (!conversationId) throw new Error('conversationId is required');
        return this.enqueueUiTask(async () => {
          await this.switchToConversation(conversationId, 350);
          return { opened: true, conversationId };
        });
      }
      case 'ide:openWorkspace': {
        const workspacePath = String(params.workspacePath || '');
        if (!workspacePath) throw new Error('workspacePath is required');
        await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(workspacePath), {
          forceNewWindow: true
        });
        return { opened: true, workspacePath };
      }
      case 'ide:sendToConversation': {
        const conversationId = String(params.conversationId || '');
        const prompt = String(params.prompt || '');
        if (!conversationId || !prompt) throw new Error('conversationId and prompt are required');
        return this.sendToConversation(conversationId, prompt);
      }
      case 'ide:interruptAgent': {
        return this.enqueueUiTask(async () => {
          if (typeof params.conversationId === 'string' && params.conversationId) {
            await this.switchToConversation(params.conversationId, 250);
          }
          await vscode.commands.executeCommand('antigravity.dynamic.interruptAgent');
          return { interrupted: true };
        });
      }
      case 'ide:acceptAllChanges': {
        return this.enqueueUiTask(async () => {
          if (typeof params.conversationId === 'string' && params.conversationId) {
            await this.switchToConversation(params.conversationId, 400);
          }
          await vscode.commands.executeCommand('antigravity.acceptAllChanges');
          return { accepted: true };
        });
      }
      case 'ide:rejectAllChanges': {
        return this.enqueueUiTask(async () => {
          if (typeof params.conversationId === 'string' && params.conversationId) {
            await this.switchToConversation(params.conversationId, 400);
          }
          await vscode.commands.executeCommand('antigravity.rejectAllChanges');
          return { rejected: true };
        });
      }
      case 'ide:addFileToChat': {
        const filePath = String(params.filePath || '');
        if (!filePath) throw new Error('filePath is required');
        await vscode.commands.executeCommand('antigravity.addFileToChat', vscode.Uri.file(filePath));
        return { added: true, filePath };
      }
      case 'ide:listConversations': {
        const pageSize = typeof params.pageSize === 'number' ? params.pageSize : 20;
        const includeArchived = Boolean(params.includeArchived);
        return this.callConversationService<{ conversations: ConversationRecord[]; nextPageToken?: string }>(
          'ListConversations',
          {
            pageSize,
            includeArchived,
            ...(typeof params.projectId === 'string' ? { projectId: params.projectId } : {})
          }
        );
      }
      case 'ide:getConversation': {
        const conversationId = String(params.conversationId || '');
        if (!conversationId) throw new Error('conversationId is required');
        return this.callConversationService<ConversationRecord>('GetConversation', { conversationId });
      }
      case 'ide:createConversation': {
        return this.callConversationService<{ conversation: ConversationRecord }>('CreateConversation', params);
      }
      case 'ide:deleteConversation': {
        const conversationId = String(params.conversationId || '');
        if (!conversationId) throw new Error('conversationId is required');
        await this.callConversationService('DeleteConversation', { conversationId });
        if (this.lastOpenedConversationId === conversationId) {
          this.lastOpenedConversationId = null;
        }
        return { deleted: true, conversationId };
      }
      case 'ide:archiveConversation': {
        const conversationId = String(params.conversationId || '');
        if (!conversationId) throw new Error('conversationId is required');
        await this.callConversationService('UpdateConversation', {
          conversationId,
          annotations: { archived: true }
        });
        if (this.lastOpenedConversationId === conversationId) {
          this.lastOpenedConversationId = null;
        }
        return { archived: true, conversationId };
      }
      case 'ide:inspectInteraction': {
        const conversationId = String(params.conversationId || '');
        const cdpPort = this.options.getCdpPort();
        const adapter = cdpPort > 0 ? this.getOptionalApprovalUiAdapter() : null;
        if (!adapter || !conversationId) {
          return { available: false, card: null };
        }
        if (this.uiBusyCount > 0) {
          return { available: true, card: null, skippedBusy: true };
        }
        if (this.lastOpenedConversationId && this.lastOpenedConversationId !== conversationId) {
          return { available: true, card: null, skippedMismatch: true };
        }
        const workspaceHint = this.getWorkspacePaths()[0]
          ? path.basename(this.getWorkspacePaths()[0])
          : undefined;
        const card = await adapter.inspectInteraction(cdpPort, conversationId, workspaceHint);
        return { available: true, card };
      }
      case 'ide:respondInteraction': {
        const conversationId = String(params.conversationId || '');
        const action = params.action as InteractionResponseAction | undefined;
        const cdpPort = this.options.getCdpPort();
        const adapter = cdpPort > 0 ? this.getOptionalApprovalUiAdapter() : null;
        if (!adapter || !conversationId || !action) {
          return { ok: false, detail: t(this.options.getLocale(), 'cdp.interactionMissing') };
        }
        return this.enqueueUiTask(async () => {
          await this.switchToConversation(conversationId, 450);
          const workspaceHint = this.getWorkspacePaths()[0]
            ? path.basename(this.getWorkspacePaths()[0])
            : undefined;
          return adapter.respondInteraction(cdpPort, conversationId, action, workspaceHint, this.options.getLocale());
        });
      }
      case 'ide:inspectPendingReview': {
        const conversationId = typeof params.conversationId === 'string' ? params.conversationId : '';
        const cdpPort = this.options.getCdpPort();
        const adapter = cdpPort > 0 ? this.getOptionalApprovalUiAdapter() : null;
        if (!adapter || typeof adapter.inspectPendingReview !== 'function') {
          return { available: false, hasPending: false };
        }
        if (this.uiBusyCount > 0) {
          return { available: true, hasPending: false, skippedBusy: true };
        }
        if (conversationId && this.lastOpenedConversationId && this.lastOpenedConversationId !== conversationId) {
          return { available: true, hasPending: false, skippedMismatch: true };
        }
        const workspaceHint = this.getWorkspacePaths()[0]
          ? path.basename(this.getWorkspacePaths()[0])
          : undefined;
        const hasPending = await adapter.inspectPendingReview(cdpPort, workspaceHint);
        return { available: true, hasPending };
      }
      case 'ide:listModels': {
        const cdpPort = this.options.getCdpPort();
        const modelAdapter = cdpPort > 0 ? this.getOptionalModelSelectorAdapter() : null;
        if (!modelAdapter) {
          return { available: false, currentModel: '', models: [], error: t(this.options.getLocale(), 'cdp.modelRequiresCdp') };
        }
        return this.enqueueUiTask(async () => {
          if (typeof params.conversationId === 'string' && params.conversationId) {
            await this.switchToConversation(params.conversationId, 450);
          }
          const workspaceHint = this.getWorkspacePaths()[0]
            ? path.basename(this.getWorkspacePaths()[0])
            : undefined;
          return modelAdapter.listModels(cdpPort, workspaceHint, this.options.getLocale());
        });
      }
      case 'ide:selectModel': {
        const cdpPort = this.options.getCdpPort();
        const modelAdapter = cdpPort > 0 ? this.getOptionalModelSelectorAdapter() : null;
        if (!modelAdapter) {
          return { ok: false, detail: t(this.options.getLocale(), 'cdp.modelRequiresCdp') };
        }
        return this.enqueueUiTask(async () => {
          if (typeof params.conversationId === 'string' && params.conversationId) {
            await this.switchToConversation(params.conversationId, 450);
          }
          const modelIndex = Number(params.modelIndex);
          const subOptionLabel = typeof params.subOptionLabel === 'string' ? params.subOptionLabel : undefined;
          const workspaceHint = this.getWorkspacePaths()[0]
            ? path.basename(this.getWorkspacePaths()[0])
            : undefined;
          return modelAdapter.selectModel(cdpPort, modelIndex, subOptionLabel, workspaceHint, this.options.getLocale());
        });
      }
      case 'ide:listSlashCommands': {
        const cdpPort = this.options.getCdpPort();
        const slashAdapter = cdpPort > 0 ? this.getOptionalSlashCommandsAdapter() : null;
        if (!slashAdapter) {
          return { available: false, commands: [], error: t(this.options.getLocale(), 'cdp.slashListRequiresCdp') };
        }
        return this.enqueueUiTask(async () => {
          if (typeof params.conversationId === 'string' && params.conversationId) {
            await this.switchToConversation(params.conversationId, 450);
          }
          const workspaceHint = this.getWorkspacePaths()[0]
            ? path.basename(this.getWorkspacePaths()[0])
            : undefined;
          return slashAdapter.listSlashCommands(cdpPort, workspaceHint, this.options.getLocale());
        });
      }
      case 'ide:sendSlashCommand': {
        const conversationId = String(params.conversationId || '');
        const commandName = String(params.commandName || '');
        const prompt = String(params.prompt || '');
        if (!conversationId || !commandName) {
          throw new Error('conversationId and commandName are required');
        }
        return this.sendSlashCommandToConversation(conversationId, commandName, prompt);
      }
      case 'ide:listSidebarProjects': {
        const cdpPort = this.options.getCdpPort();
        const sidebarAdapter = cdpPort > 0 ? this.getOptionalSidebarProjectsAdapter() : null;
        if (!sidebarAdapter) {
          return { available: false, items: [] };
        }
        return this.enqueueUiTask(async () => {
          const workspaceHint = this.getWorkspacePaths()[0]
            ? path.basename(this.getWorkspacePaths()[0])
            : undefined;
          return sidebarAdapter.listSidebarProjects(cdpPort, workspaceHint, this.options.getLocale());
        });
      }
      case 'ide:listUndoCheckpoints': {
        const cdpPort = this.options.getCdpPort();
        const undoAdapter = cdpPort > 0 ? this.getOptionalConversationUndoAdapter() : null;
        if (!undoAdapter) {
          return { available: false, items: [], error: t(this.options.getLocale(), 'cdp.undoRequiresCdp') };
        }
        return this.enqueueUiTask(async () => {
          if (typeof params.conversationId === 'string' && params.conversationId) {
            await this.switchToConversation(params.conversationId, 550);
          }
          const workspaceHint = this.getWorkspacePaths()[0]
            ? path.basename(this.getWorkspacePaths()[0])
            : undefined;
          const limit = typeof params.limit === 'number' ? params.limit : 6;
          return undoAdapter.listUndoCheckpoints(cdpPort, workspaceHint, limit, this.options.getLocale());
        });
      }
      case 'ide:previewUndoCheckpoint': {
        const cdpPort = this.options.getCdpPort();
        const undoAdapter = cdpPort > 0 ? this.getOptionalConversationUndoAdapter() : null;
        if (!undoAdapter) {
          return {
            ok: false,
            hasFileChanges: false,
            affectedFiles: [],
            summaryText: '',
            error: t(this.options.getLocale(), 'cdp.undoRequiresCdp')
          };
        }
        return this.enqueueUiTask(async () => {
          if (typeof params.conversationId === 'string' && params.conversationId) {
            await this.switchToConversation(params.conversationId, 550);
          }
          const workspaceHint = this.getWorkspacePaths()[0]
            ? path.basename(this.getWorkspacePaths()[0])
            : undefined;
          const checkpointIndex = Number(params.checkpointIndex);
          const expectedPromptPreview = String(params.expectedPromptPreview || '');
          return undoAdapter.previewUndoCheckpoint(
            cdpPort,
            checkpointIndex,
            expectedPromptPreview,
            workspaceHint,
            this.options.getLocale()
          );
        });
      }
      case 'ide:executeUndoCheckpoint': {
        const cdpPort = this.options.getCdpPort();
        const undoAdapter = cdpPort > 0 ? this.getOptionalConversationUndoAdapter() : null;
        if (!undoAdapter) {
          return { ok: false, detail: t(this.options.getLocale(), 'cdp.undoRequiresCdp') };
        }
        return this.enqueueUiTask(async () => {
          if (typeof params.conversationId === 'string' && params.conversationId) {
            await this.switchToConversation(params.conversationId, 550);
          }
          const workspaceHint = this.getWorkspacePaths()[0]
            ? path.basename(this.getWorkspacePaths()[0])
            : undefined;
          const checkpointIndex = Number(params.checkpointIndex);
          const expectedPromptPreview = String(params.expectedPromptPreview || '');
          const revertFiles = Boolean(params.revertFiles);
          return undoAdapter.executeUndoCheckpoint(
            cdpPort,
            checkpointIndex,
            expectedPromptPreview,
            revertFiles,
            workspaceHint,
            this.options.getLocale()
          );
        });
      }
      default:
        throw new Error(`Unsupported IDE RPC method: ${String(method)}`);
    }
  }
}
