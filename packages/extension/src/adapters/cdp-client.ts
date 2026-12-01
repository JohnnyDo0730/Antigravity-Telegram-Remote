import WebSocket from 'ws';

export interface CdpTarget {
  id: string;
  parentId?: string;
  type: string;
  title?: string;
  url?: string;
  webSocketDebuggerUrl?: string;
}

interface CdpResponse {
  id?: number;
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string };
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class MiniCdpClient {
  private ws: WebSocket | null = null;
  private nextId = 1;
  private readonly pending = new Map<
    number,
    { resolve: (val: Record<string, unknown>) => void; reject: (err: Error) => void; timer: NodeJS.Timeout }
  >();

  async connect(wsUrl: string, timeoutMs = 2500): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => {
        ws.terminate();
        reject(new Error('CDP WebSocket connect timeout'));
      }, timeoutMs);

      ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      ws.on('message', (raw) => {
        let msg: CdpResponse;
        try {
          msg = JSON.parse(raw.toString('utf8')) as CdpResponse;
        } catch {
          return;
        }
        if (typeof msg.id === 'number') {
          const entry = this.pending.get(msg.id);
          if (!entry) return;
          clearTimeout(entry.timer);
          this.pending.delete(msg.id);
          if (msg.error) {
            entry.reject(new Error(msg.error.message || 'CDP command error'));
          } else {
            entry.resolve(msg.result ?? {});
          }
        }
      });
      ws.on('close', () => {
        for (const [, entry] of this.pending.entries()) {
          clearTimeout(entry.timer);
          entry.reject(new Error('CDP WebSocket closed'));
        }
        this.pending.clear();
      });
    });
  }

  send(method: string, params: Record<string, unknown> = {}, timeoutMs = 4000): Promise<Record<string, unknown>> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('CDP WebSocket not open'));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP ${method} timeout`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws!.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalValue<T = unknown>(expression: string, userGesture = false): Promise<T | undefined> {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, userGesture });
    return (res.result as { value?: T } | undefined)?.value;
  }

  async dispatchKey(key: string, code: string, vk: number): Promise<void> {
    await this.send('Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk
    });
    await this.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk
    });
  }

  close(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
  }
}

export async function fetchAllTargets(port: number): Promise<CdpTarget[]> {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(1200)
  });
  if (!res.ok) return [];
  const data = (await res.json()) as unknown;
  return Array.isArray(data) ? (data as CdpTarget[]) : [];
}

function findAncestorPageId(target: CdpTarget, byId: Map<string, CdpTarget>): string | undefined {
  if (target.type === 'page') return target.id;
  let cur: CdpTarget | undefined = target;
  const visited = new Set<string>([target.id]);
  for (let hop = 0; hop < 6 && cur?.parentId; hop++) {
    if (visited.has(cur.parentId)) break;
    visited.add(cur.parentId);
    const parent = byId.get(cur.parentId);
    if (!parent) return cur.parentId;
    if (parent.type === 'page') return parent.id;
    cur = parent;
  }
  return cur?.parentId;
}

export async function fetchRankedChatTargets(
  port: number,
  options?: { workspaceHint?: string; conversationId?: string; includePages?: boolean }
): Promise<CdpTarget[]> {
  const targets = await fetchAllTargets(port);
  if (targets.length === 0) return [];

  const byId = new Map<string, CdpTarget>(targets.map((t) => [t.id, t]));
  const hintLower = options?.workspaceHint?.trim().toLowerCase();
  const convNeedle = options?.conversationId ? `/c/${options.conversationId}`.toLowerCase() : '';

  const nonDevtoolsPages = targets.filter(
    (t) => t.type === 'page' && !(t.url || '').toLowerCase().startsWith('devtools://')
  );
  const allPageIds = new Set(nonDevtoolsPages.map((t) => t.id));
  const matchedPageIds = new Set<string>();
  if (hintLower) {
    for (const page of nonDevtoolsPages) {
      const title = (page.title || '').toLowerCase();
      const url = (page.url || '').toLowerCase();
      if (title.includes(hintLower) || url.includes(hintLower)) {
        matchedPageIds.add(page.id);
      }
    }
  }

  let candidates = targets.filter(
    (t) =>
      typeof t.webSocketDebuggerUrl === 'string' &&
      (t.type === 'iframe' || t.type === 'webview' || (Boolean(options?.includePages) && t.type === 'page')) &&
      !(t.url || '').toLowerCase().startsWith('devtools://')
  );

  // Strictly scope to the target workspace window's targets when multiple IDE windows are open
  if (matchedPageIds.size > 0) {
    const owned = candidates.filter((t) => {
      const ancestor = findAncestorPageId(t, byId);
      return Boolean(ancestor && matchedPageIds.has(ancestor));
    });
    if (owned.length > 0) {
      candidates = owned;
    } else {
      const notOtherWindow = candidates.filter((t) => {
        const ancestor = findAncestorPageId(t, byId);
        return !ancestor || !allPageIds.has(ancestor);
      });
      if (notOtherWindow.length > 0) {
        candidates = notOtherWindow;
      }
    }
  }

  const score = (t: CdpTarget): number => {
    let s = 0;
    const title = (t.title || '').toLowerCase();
    const url = (t.url || '').toLowerCase();
    const ancestor = findAncestorPageId(t, byId);
    if (matchedPageIds.size > 0 && ancestor) {
      if (matchedPageIds.has(ancestor)) s += 100;
      else if (allPageIds.has(ancestor)) s -= 100;
    }
    if (t.type === 'webview' || t.type === 'iframe') s += 20;
    if (url.includes('/c/')) s += 40;
    if (convNeedle && url.includes(convNeedle)) s += 10;
    if (url.includes('vscode-webview') || url.includes('antigravity') || url.includes('jetski')) s += 30;
    if (hintLower && title.includes(hintLower)) s += 25;
    return s;
  };

  return candidates.sort((a, b) => score(b) - score(a));
}

export async function connectToChatIframe(
  port: number,
  workspaceHint?: string
): Promise<MiniCdpClient | null> {
  const targets = await fetchRankedChatTargets(port, { workspaceHint }).catch(() => []);
  for (const target of targets) {
    if (!target.webSocketDebuggerUrl) continue;
    const client = new MiniCdpClient();
    try {
      await client.connect(target.webSocketDebuggerUrl, 2200);
      const hasChat = await client.evalValue<boolean>(
        `Boolean(document.querySelector('[data-testid="model-selector-trigger"], [data-lexical-editor="true"]'))`
      );
      if (hasChat) {
        return client;
      }
    } catch {
      // Try next target
    }
    client.close();
  }
  return null;
}
