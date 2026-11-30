import WebSocket from 'ws';

interface CdpTarget {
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

class MiniCdpClient {
  private ws: WebSocket | null = null;
  private nextId = 1;
  private readonly pending = new Map<
    number,
    { resolve: (val: Record<string, unknown>) => void; reject: (err: Error) => void; timer: NodeJS.Timeout }
  >();

  async connect(wsUrl: string, timeoutMs = 3000): Promise<void> {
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

const FOCUS_LEXICAL_EXPR = `(() => {
  const selectors = [
    '[data-lexical-editor="true"][contenteditable="true"]',
    'div[contenteditable="true"][role="textbox"]',
    '[contenteditable="true"]'
  ];
  for (const sel of selectors) {
    const els = Array.from(document.querySelectorAll(sel));
    const visible = els.filter((el) => {
      const r = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      return r.width > 80 && r.height > 16 && style.visibility !== 'hidden' && style.display !== 'none';
    });
    if (visible.length > 0) {
      const target = visible[visible.length - 1];
      target.focus();
      const selObj = window.getSelection();
      if (selObj) {
        const range = document.createRange();
        range.selectNodeContents(target);
        range.collapse(false);
        selObj.removeAllRanges();
        selObj.addRange(range);
      }
      return { found: true, selector: sel, count: visible.length };
    }
  }
  return { found: false };
})()`;

async function fetchTargets(port: number): Promise<CdpTarget[]> {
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

function rankTargets(targets: CdpTarget[], workspaceHint?: string, conversationId?: string): CdpTarget[] {
  const byId = new Map<string, CdpTarget>(targets.map((t) => [t.id, t]));
  const hintLower = workspaceHint?.trim().toLowerCase();
  const convNeedle = conversationId ? `/c/${conversationId}`.toLowerCase() : '';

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

  let withWs = targets.filter(
    (t) =>
      typeof t.webSocketDebuggerUrl === 'string' &&
      (t.type === 'iframe' || t.type === 'webview' || t.type === 'page') &&
      !(t.url || '').toLowerCase().startsWith('devtools://')
  );

  // When multiple IDE windows are open and we matched the exact target workspace's page,
  // exclude targets explicitly parented to OTHER IDE windows so we never inject into the wrong window.
  if (matchedPageIds.size > 0) {
    const ownedOrUnknown = withWs.filter((t) => {
      const ancestor = findAncestorPageId(t, byId);
      if (!ancestor) return true;
      return matchedPageIds.has(ancestor) || !allPageIds.has(ancestor);
    });
    if (ownedOrUnknown.length > 0) {
      withWs = ownedOrUnknown;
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
    if (url.startsWith('devtools://')) s -= 200;
    return s;
  };

  return withWs.sort((a, b) => score(b) - score(a));
}

export const name = 'cdp_input_insert_text';

export async function isAvailable(port: number): Promise<boolean> {
  if (!port || port <= 0) return false;
  try {
    const targets = await fetchTargets(port);
    return targets.length > 0;
  } catch {
    return false;
  }
}

export async function injectText(
  port: number,
  prompt: string,
  options?: { workspaceHint?: string; conversationId?: string; pressEnter?: boolean }
): Promise<{ ok: boolean; detail?: string }> {
  const targets = rankTargets(await fetchTargets(port), options?.workspaceHint, options?.conversationId);
  if (targets.length === 0) {
    return { ok: false, detail: `no CDP targets on 127.0.0.1:${port}` };
  }

  for (const target of targets) {
    if (!target.webSocketDebuggerUrl) continue;
    const client = new MiniCdpClient();
    try {
      await client.connect(target.webSocketDebuggerUrl, 2500);
      const evalRes = await client.send('Runtime.evaluate', {
        expression: FOCUS_LEXICAL_EXPR,
        returnByValue: true,
        userGesture: true
      });
      const val = (evalRes.result as { value?: { found?: boolean; selector?: string } } | undefined)?.value;
      if (!val?.found) {
        continue;
      }

      if (prompt) {
        await client.send('Input.insertText', { text: prompt });
      }

      if (options?.pressEnter) {
        await new Promise((r) => setTimeout(r, 120));
        await client.send('Input.dispatchKeyEvent', {
          type: 'rawKeyDown',
          key: 'Enter',
          code: 'Enter',
          windowsVirtualKeyCode: 13,
          nativeVirtualKeyCode: 13
        });
        await client.send('Input.dispatchKeyEvent', {
          type: 'keyUp',
          key: 'Enter',
          code: 'Enter',
          windowsVirtualKeyCode: 13,
          nativeVirtualKeyCode: 13
        });
      }

      return {
        ok: true,
        detail: `target=${target.type}(${(target.title || target.url || '').slice(0, 40)}), parent=${target.parentId ? target.parentId.slice(0, 8) : 'none'}, sel=${val.selector}`
      };
    } catch {
      // Try next target
    } finally {
      client.close();
    }
  }

  return { ok: false, detail: `lexical editor not found across ${targets.length} CDP targets` };
}
