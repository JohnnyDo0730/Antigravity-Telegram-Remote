import fs from 'node:fs';
import path from 'node:path';
import * as vscode from 'vscode';
import type {
  ConversationRecord,
  IdeRpcMethod,
  InteractionRespondResult,
  InteractionResponseAction,
  PendingInteractionCard
} from '@agy-tg/shared';

interface AntigravityExtensionExports {
  port?: number | (() => number | Promise<number>);
  csrfToken?: string | (() => string | Promise<string>);
}

interface OptionalCdpInjector {
  name: string;
  isAvailable: (port: number) => Promise<boolean>;
  injectText: (
    port: number,
    prompt: string,
    options?: { workspaceHint?: string; conversationId?: string; pressEnter?: boolean }
  ) => Promise<{ ok: boolean; detail?: string }>;
}

interface OptionalCdpInteraction {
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
    workspaceHint?: string
  ) => Promise<InteractionRespondResult>;
  inspectPendingReview?: (port: number, workspaceHint?: string) => Promise<boolean>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class IdeBridge {
  private sendQueue: Promise<unknown> = Promise.resolve();
  private cachedCdpAdapter: OptionalCdpInjector | null | undefined = undefined;
  private cachedInteractionAdapter: OptionalCdpInteraction | null | undefined = undefined;

  constructor(
    private readonly options: {
      extensionPath: string;
      getCdpPort: () => number;
    }
  ) {}

  getWorkspacePaths(): string[] {
    return (vscode.workspace.workspaceFolders ?? []).map((f) => f.uri.fsPath);
  }

  /**
   * Dynamically loads optional `dist/cdp-injector.js` at runtime.
   * Removing the CDP source/bundle file produces zero compile or runtime errors.
   */
  private getOptionalCdpAdapter(): OptionalCdpInjector | null {
    if (this.cachedCdpAdapter !== undefined) {
      return this.cachedCdpAdapter;
    }
    const candidate = path.join(this.options.extensionPath, 'dist', 'cdp-injector.js');
    if (!fs.existsSync(candidate)) {
      this.cachedCdpAdapter = null;
      return null;
    }
    try {
      // Dynamic path keeps esbuild from statically requiring this optional module
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require(candidate) as Partial<OptionalCdpInjector>;
      if (typeof mod.isAvailable === 'function' && typeof mod.injectText === 'function') {
        this.cachedCdpAdapter = mod as OptionalCdpInjector;
        return this.cachedCdpAdapter;
      }
    } catch {
      // Gracefully ignore missing/corrupted optional adapter
    }
    this.cachedCdpAdapter = null;
    return null;
  }

  /**
   * Dynamically loads optional `dist/cdp-interaction.js` at runtime.
   * Removing the file or disabling CDP produces zero compile or runtime errors.
   */
  private getOptionalInteractionAdapter(): OptionalCdpInteraction | null {
    if (this.cachedInteractionAdapter !== undefined) {
      return this.cachedInteractionAdapter;
    }
    const candidate = path.join(this.options.extensionPath, 'dist', 'cdp-interaction.js');
    if (!fs.existsSync(candidate)) {
      this.cachedInteractionAdapter = null;
      return null;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require(candidate) as Partial<OptionalCdpInteraction>;
      if (typeof mod.inspectInteraction === 'function' && typeof mod.respondInteraction === 'function') {
        this.cachedInteractionAdapter = mod as OptionalCdpInteraction;
        return this.cachedInteractionAdapter;
      }
    } catch {
      // Gracefully ignore missing/corrupted optional adapter
    }
    this.cachedInteractionAdapter = null;
    return null;
  }

  async checkCdpStatus(): Promise<{ loaded: boolean; port: number; reachable: boolean }> {
    const port = this.options.getCdpPort();
    const adapter = this.getOptionalCdpAdapter();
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
    const task = this.sendQueue.then(async () => {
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
      await vscode.commands.executeCommand('antigravity.openConversation', conversationId);
      await sleep(850);

      // Path A (Optional CDP Injector): bypasses cold-start userActivation, clipboard, and focus issues
      const cdpPort = this.options.getCdpPort();
      const cdp = cdpPort > 0 ? this.getOptionalCdpAdapter() : null;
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

    this.sendQueue = task.catch(() => undefined);
    return task;
  }

  async handleRpc(method: IdeRpcMethod, params: Record<string, unknown> = {}): Promise<unknown> {
    switch (method) {
      case 'ide:openConversation': {
        const conversationId = String(params.conversationId || '');
        if (!conversationId) throw new Error('conversationId is required');
        await vscode.commands.executeCommand('antigravity.openConversation', conversationId);
        return { opened: true, conversationId };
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
        if (typeof params.conversationId === 'string' && params.conversationId) {
          await vscode.commands.executeCommand('antigravity.openConversation', params.conversationId);
          await sleep(250);
        }
        await vscode.commands.executeCommand('antigravity.dynamic.interruptAgent');
        return { interrupted: true };
      }
      case 'ide:acceptAllChanges':
        await vscode.commands.executeCommand('antigravity.acceptAllChanges');
        return { accepted: true };
      case 'ide:rejectAllChanges':
        await vscode.commands.executeCommand('antigravity.rejectAllChanges');
        return { rejected: true };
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
        return { deleted: true, conversationId };
      }
      case 'ide:archiveConversation': {
        const conversationId = String(params.conversationId || '');
        if (!conversationId) throw new Error('conversationId is required');
        await this.callConversationService('UpdateConversation', {
          conversationId,
          annotations: { archived: true }
        });
        return { archived: true, conversationId };
      }
      case 'ide:inspectInteraction': {
        const conversationId = String(params.conversationId || '');
        const cdpPort = this.options.getCdpPort();
        const adapter = cdpPort > 0 ? this.getOptionalInteractionAdapter() : null;
        if (!adapter || !conversationId) {
          return { available: false, card: null };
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
        const adapter = cdpPort > 0 ? this.getOptionalInteractionAdapter() : null;
        if (!adapter || !conversationId || !action) {
          return { ok: false, detail: 'CDP 互動模組未啟用或參數不完整' };
        }
        const workspaceHint = this.getWorkspacePaths()[0]
          ? path.basename(this.getWorkspacePaths()[0])
          : undefined;
        return adapter.respondInteraction(cdpPort, conversationId, action, workspaceHint);
      }
      case 'ide:inspectPendingReview': {
        const cdpPort = this.options.getCdpPort();
        const adapter = cdpPort > 0 ? this.getOptionalInteractionAdapter() : null;
        if (!adapter || typeof adapter.inspectPendingReview !== 'function') {
          return { available: false, hasPending: false };
        }
        const workspaceHint = this.getWorkspacePaths()[0]
          ? path.basename(this.getWorkspacePaths()[0])
          : undefined;
        const hasPending = await adapter.inspectPendingReview(cdpPort, workspaceHint);
        return { available: true, hasPending };
      }
      default:
        throw new Error(`Unsupported IDE RPC method: ${String(method)}`);
    }
  }
}
