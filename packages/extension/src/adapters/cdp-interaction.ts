import crypto from 'node:crypto';
import WebSocket from 'ws';
import type {
  InteractionRespondResult,
  InteractionResponseAction,
  PendingInteractionCard,
  PendingInteractionOption
} from '@agy-tg/shared';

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

async function fetchRankedChatTargets(port: number, workspaceHint?: string): Promise<CdpTarget[]> {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(1200)
  });
  if (!res.ok) return [];
  const targets = (await res.json()) as CdpTarget[];
  if (!Array.isArray(targets)) return [];

  const byId = new Map<string, CdpTarget>(targets.map((t) => [t.id, t]));
  const hintLower = workspaceHint?.trim().toLowerCase();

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
      (t.type === 'iframe' || t.type === 'webview') &&
      !(t.url || '').toLowerCase().startsWith('devtools://')
  );

  // Strictly scope to the target workspace window's iframes when matched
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
    const url = (t.url || '').toLowerCase();
    const ancestor = findAncestorPageId(t, byId);
    if (matchedPageIds.size > 0 && ancestor && matchedPageIds.has(ancestor)) s += 100;
    if (url.includes('/c/')) s += 60;
    if (url.includes('vscode-webview') || url.includes('antigravity') || url.includes('jetski')) s += 30;
    return s;
  };

  return candidates.sort((a, b) => score(b) - score(a));
}

interface RawInspectedInteraction {
  promptText: string;
  multiSelect: boolean;
  options: PendingInteractionOption[];
  hasSkip: boolean;
  submitLabel: string;
}

const INSPECT_INTERACTION_EXPR = `(() => {
  const isVisible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0';
  };

  const submitBtn = Array.from(document.querySelectorAll('[data-testid="interaction-continue-button"]')).find(isVisible);
  if (!submitBtn) return null;

  const skipBtn = Array.from(document.querySelectorAll('[data-testid="interaction-skip-button"]')).find(isVisible);

  // Locate the ENTIRE option group first (never stop inside option 4's write-in row!)
  const optionGroup = submitBtn.closest('[role="radiogroup"], [role="group"]');
  const isInsideOptions = (el) => {
    if (!el) return false;
    if (optionGroup && optionGroup.contains(el)) return true;
    return Boolean(
      el.closest('[role="radiogroup"], [role="group"], [data-testid="ask-question-option"], [data-testid="ask-question-writein"]')
    );
  };

  const options = [];
  let multiSelect = false;

  const optionLabels = Array.from(document.querySelectorAll('label[data-testid="ask-question-option"]')).filter(isVisible);
  for (const lbl of optionLabels) {
    const input = lbl.querySelector('input[type="radio"], input[type="checkbox"]');
    if (input && input.type === 'checkbox') multiSelect = true;
    const badgeEl = lbl.querySelector('[data-testid="ask-question-shortcut-badge"]');
    const textEl = lbl.querySelector('[data-testid="ask-question-option-text"]');
    const label = ((textEl ? textEl.innerText : lbl.innerText) || '').replace(/\\s+/g, ' ').trim();
    if (!label) continue;
    options.push({
      index: options.length,
      badge: (badgeEl ? badgeEl.innerText : String(options.length + 1)).trim(),
      label,
      isWriteIn: false,
      checked: Boolean(input && input.checked)
    });
  }

  const writeinArea = Array.from(document.querySelectorAll('textarea[data-testid="ask-question-writein"]')).find(isVisible);
  if (writeinArea) {
    const lbl = writeinArea.closest('label') || writeinArea.parentElement;
    const input = lbl ? lbl.querySelector('input[type="radio"], input[type="checkbox"]') : null;
    if (input && input.type === 'checkbox') multiSelect = true;
    const badgeEl = lbl ? lbl.querySelector('[data-testid="ask-question-writein-shortcut-badge"], [data-testid="ask-question-shortcut-badge"]') : null;
    let writeinLabel = '';
    if (lbl) {
      const spans = Array.from(lbl.querySelectorAll('span')).filter((s) => !s.closest('[data-testid*="shortcut-badge"]'));
      writeinLabel = spans.map((s) => (s.innerText || '').trim()).filter(Boolean).join(' ');
    }
    options.push({
      index: options.length,
      badge: (badgeEl ? badgeEl.innerText : String(options.length + 1)).trim(),
      label: writeinLabel || 'Other',
      isWriteIn: true,
      placeholder: writeinArea.getAttribute('placeholder') || '',
      checked: Boolean(input && input.checked)
    });
  }

  const optionTextSet = new Set(options.map((o) => o.label.toLowerCase()));
  const looksLikeOptionText = (txt) => {
    const norm = txt.replace(/^\\d+\\s+/, '').trim().toLowerCase();
    return optionTextSet.has(norm) || optionTextSet.has(txt.toLowerCase());
  };

  // Extract question header or command preview strictly ABOVE the option group
  let promptText = '';
  const collapseBtn = Array.from(document.querySelectorAll('[data-testid="ask-question-collapse-button"]')).find(isVisible);
  if (collapseBtn && !isInsideOptions(collapseBtn)) {
    let headerRow = collapseBtn.parentElement;
    for (let i = 0; i < 3 && headerRow; i++) {
      if (optionGroup && headerRow.contains(optionGroup)) break;
      const txt = (headerRow.innerText || '').replace(/\\s+/g, ' ').trim();
      if (txt.length > 2 && txt.length < 500 && !looksLikeOptionText(txt)) {
        promptText = txt;
        break;
      }
      headerRow = headerRow.parentElement;
    }
  }

  if (!promptText) {
    // Walk up from optionGroup (or submitBtn) and inspect preceding siblings strictly outside the option group
    let cursor = optionGroup || submitBtn;
    for (let depth = 0; depth < 6 && cursor && cursor.parentElement; depth++) {
      let prev = cursor.previousElementSibling;
      while (prev) {
        if (isVisible(prev) && !isInsideOptions(prev)) {
          const prevText = (prev.innerText || '').replace(/\\s+/g, ' ').trim();
          if (
            prevText.length > 2 &&
            prevText.length < 600 &&
            !looksLikeOptionText(prevText) &&
            !/^(Skip|Submit)$/i.test(prevText)
          ) {
            promptText = prevText;
            break;
          }
        }
        prev = prev.previousElementSibling;
      }
      if (promptText) break;
      cursor = cursor.parentElement;
      if (cursor.getBoundingClientRect().height > 750) break;
    }
  }

  // Also check if there is a visible <pre>/<code> command block directly above the option group
  const anchorEl = optionGroup || submitBtn;
  const anchorTop = anchorEl.getBoundingClientRect().top;
  const nearbyCodeEls = Array.from(document.querySelectorAll('pre, code')).filter((el) => {
    if (!isVisible(el) || isInsideOptions(el)) return false;
    const r = el.getBoundingClientRect();
    return r.bottom <= anchorTop + 12 && anchorTop - r.bottom < 320 && r.height > 10;
  });
  if (nearbyCodeEls.length > 0) {
    const lastCode = nearbyCodeEls[nearbyCodeEls.length - 1];
    const codeTxt = (lastCode.innerText || '').trim().slice(0, 320);
    if (codeTxt && !looksLikeOptionText(codeTxt)) {
      if (!promptText) {
        promptText = codeTxt;
      } else if (!promptText.includes(codeTxt)) {
        promptText = (promptText + '\\n' + codeTxt).slice(0, 450);
      }
    }
  }

  const submitLabel = (submitBtn.innerText || 'Submit').replace(/↵/g, '').replace(/\\s+/g, ' ').trim() || 'Submit';

  return {
    promptText: promptText.slice(0, 450),
    multiSelect,
    options,
    hasSkip: Boolean(skipBtn),
    submitLabel
  };
})()`;

function classifyCardKind(options: PendingInteractionOption[]): 'approval' | 'question' | 'confirm' {
  if (options.length === 0) return 'confirm';
  const hasAllow = options.some((o) => /\ballow\b|\bapprove\b|\brun\b|^yes\b/i.test(o.label));
  const hasDeny = options.some((o) => /^no\b|\bdeny\b|\breject\b/i.test(o.label));
  if (hasAllow && hasDeny) return 'approval';
  return 'question';
}

function buildFingerprint(conversationId: string, raw: RawInspectedInteraction): string {
  const payload = `${conversationId}|${raw.promptText}|${raw.multiSelect}|${raw.options.map((o) => `${o.badge}:${o.label}`).join('|')}|${raw.submitLabel}`;
  return crypto.createHash('sha1').update(payload).digest('hex').slice(0, 14);
}

export const name = 'cdp_interaction_bridge';

const INSPECT_PENDING_REVIEW_EXPR = `(() => {
  const isVisible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0';
  };
  const btns = Array.from(document.querySelectorAll('button, [role="button"]')).filter(isVisible);
  for (const el of btns) {
    const txt = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
    const aria = (el.getAttribute('aria-label') || '').trim();
    const tid = (el.getAttribute('data-testid') || '').trim();
    if (
      /^(Accept all|Reject all|Accept All|Reject All|Keep all|Undo all)$/i.test(txt) ||
      /accept\s*all|reject\s*all/i.test(aria) ||
      /accept[-_]?all|reject[-_]?all/i.test(tid)
    ) {
      return true;
    }
  }
  return false;
})()`;

export async function inspectPendingReview(port: number, workspaceHint?: string): Promise<boolean> {
  if (!port || port <= 0) return false;
  const targets = await fetchRankedChatTargets(port, workspaceHint).catch(() => []);
  if (targets.length === 0) return false;

  for (const target of targets) {
    if (!target.webSocketDebuggerUrl) continue;
    const client = new MiniCdpClient();
    try {
      await client.connect(target.webSocketDebuggerUrl, 1800);
      const res = await client.send('Runtime.evaluate', {
        expression: INSPECT_PENDING_REVIEW_EXPR,
        returnByValue: true
      });
      if ((res.result as { value?: boolean } | undefined)?.value === true) {
        return true;
      }
    } catch {
      // Try next target
    } finally {
      client.close();
    }
  }
  return false;
}

export async function inspectInteraction(
  port: number,
  conversationId: string,
  workspaceHint?: string
): Promise<PendingInteractionCard | null> {
  if (!port || port <= 0 || !conversationId) return null;
  const targets = await fetchRankedChatTargets(port, workspaceHint).catch(() => []);
  if (targets.length === 0) return null;

  for (const target of targets) {
    if (!target.webSocketDebuggerUrl) continue;
    const client = new MiniCdpClient();
    try {
      await client.connect(target.webSocketDebuggerUrl, 2000);
      const evalRes = await client.send('Runtime.evaluate', {
        expression: INSPECT_INTERACTION_EXPR,
        returnByValue: true
      });
      const raw = (evalRes.result as { value?: RawInspectedInteraction | null } | undefined)?.value;
      if (!raw) continue;

      return {
        conversationId,
        fingerprint: buildFingerprint(conversationId, raw),
        kind: classifyCardKind(raw.options),
        promptText: raw.promptText,
        multiSelect: raw.multiSelect,
        options: raw.options,
        hasSkip: raw.hasSkip,
        submitLabel: raw.submitLabel
      };
    } catch {
      // Try next candidate target
    } finally {
      client.close();
    }
  }
  return null;
}

export async function respondInteraction(
  port: number,
  conversationId: string,
  action: InteractionResponseAction,
  workspaceHint?: string
): Promise<InteractionRespondResult> {
  if (!port || port <= 0 || !conversationId) {
    return { ok: false, detail: 'CDP port or conversationId missing' };
  }

  const targets = await fetchRankedChatTargets(port, workspaceHint).catch(() => []);
  if (targets.length === 0) {
    return { ok: false, detail: '找不到對應視窗的 Antigravity 聊天介面' };
  }

  // Locate the specific target currently hosting the visible interaction card
  let activeTarget: CdpTarget | null = null;
  for (const t of targets) {
    if (!t.webSocketDebuggerUrl) continue;
    const probe = new MiniCdpClient();
    try {
      await probe.connect(t.webSocketDebuggerUrl, 2000);
      const res = await probe.send('Runtime.evaluate', {
        expression: INSPECT_INTERACTION_EXPR,
        returnByValue: true
      });
      if ((res.result as { value?: unknown } | undefined)?.value) {
        activeTarget = t;
        break;
      }
    } catch {
      // ignore
    } finally {
      probe.close();
    }
  }

  if (!activeTarget?.webSocketDebuggerUrl) {
    return { ok: false, detail: '確認卡片已關閉或不在目前視窗畫面中' };
  }

  const client = new MiniCdpClient();
  try {
    await client.connect(activeTarget.webSocketDebuggerUrl, 2500);

    // Helper script that collects visible option elements in the exact same order as INSPECT_INTERACTION_EXPR
    const collectOptionsJs = `
      const isVisible = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0';
      };
      const items = [];
      for (const lbl of Array.from(document.querySelectorAll('label[data-testid="ask-question-option"]')).filter(isVisible)) {
        const textEl = lbl.querySelector('[data-testid="ask-question-option-text"]');
        const label = ((textEl ? textEl.innerText : lbl.innerText) || '').replace(/\\s+/g, ' ').trim();
        if (!label) continue;
        items.push({ lbl, input: lbl.querySelector('input[type="radio"], input[type="checkbox"]'), isWriteIn: false, textarea: null });
      }
      const writeinArea = Array.from(document.querySelectorAll('textarea[data-testid="ask-question-writein"]')).find(isVisible);
      if (writeinArea) {
        const lbl = writeinArea.closest('label') || writeinArea.parentElement;
        items.push({ lbl, input: lbl ? lbl.querySelector('input[type="radio"], input[type="checkbox"]') : null, isWriteIn: true, textarea: writeinArea });
      }
      const submitBtn = Array.from(document.querySelectorAll('[data-testid="interaction-continue-button"]')).find(isVisible);
      const skipBtn = Array.from(document.querySelectorAll('[data-testid="interaction-skip-button"]')).find(isVisible);
    `;

    if (action.kind === 'skip') {
      const res = await client.send('Runtime.evaluate', {
        expression: `(() => { ${collectOptionsJs} if (!skipBtn) return { ok: false, detail: 'skip button not found' }; skipBtn.click(); return { ok: true }; })()`,
        returnByValue: true,
        userGesture: true
      });
      const val = (res.result as { value?: { ok?: boolean; detail?: string } } | undefined)?.value;
      if (!val?.ok) return { ok: false, detail: val?.detail || 'skip failed' };
    } else if (action.kind === 'submit') {
      const res = await client.send('Runtime.evaluate', {
        expression: `(() => { ${collectOptionsJs} if (!submitBtn) return { ok: false, detail: 'submit button not found' }; submitBtn.click(); return { ok: true }; })()`,
        returnByValue: true,
        userGesture: true
      });
      const val = (res.result as { value?: { ok?: boolean; detail?: string } } | undefined)?.value;
      if (!val?.ok) return { ok: false, detail: val?.detail || 'submit failed' };
    } else if (action.kind === 'select_and_submit') {
      const idx = action.optionIndex;
      const selRes = await client.send('Runtime.evaluate', {
        expression: `(() => {
          ${collectOptionsJs}
          const item = items[${idx}];
          if (!item) return { ok: false, detail: 'option index out of range' };
          if (item.lbl) item.lbl.click();
          if (item.input && !item.input.checked) item.input.click();
          return { ok: true };
        })()`,
        returnByValue: true,
        userGesture: true
      });
      const selVal = (selRes.result as { value?: { ok?: boolean; detail?: string } } | undefined)?.value;
      if (!selVal?.ok) return { ok: false, detail: selVal?.detail || 'option click failed' };

      await sleep(120);
      const subRes = await client.send('Runtime.evaluate', {
        expression: `(() => { ${collectOptionsJs} if (!submitBtn) return { ok: false, detail: 'submit button not found' }; submitBtn.click(); return { ok: true }; })()`,
        returnByValue: true,
        userGesture: true
      });
      const subVal = (subRes.result as { value?: { ok?: boolean; detail?: string } } | undefined)?.value;
      if (!subVal?.ok) return { ok: false, detail: subVal?.detail || 'submit click failed' };
    } else if (action.kind === 'writein_and_submit') {
      const idx = action.optionIndex;
      const focusRes = await client.send('Runtime.evaluate', {
        expression: `(() => {
          ${collectOptionsJs}
          const item = items[${idx}] || items.find((x) => x.isWriteIn);
          if (!item || !item.textarea) return { ok: false, detail: 'writein textarea not found' };
          if (item.lbl) item.lbl.click();
          if (item.input && !item.input.checked) item.input.click();
          item.textarea.focus();
          item.textarea.select();
          return { ok: true };
        })()`,
        returnByValue: true,
        userGesture: true
      });
      const focusVal = (focusRes.result as { value?: { ok?: boolean; detail?: string } } | undefined)?.value;
      if (!focusVal?.ok) return { ok: false, detail: focusVal?.detail || 'writein focus failed' };

      await sleep(80);
      if (action.text.trim()) {
        await client.send('Input.insertText', { text: action.text.trim() });
      }
      await sleep(150);
      const subRes = await client.send('Runtime.evaluate', {
        expression: `(() => { ${collectOptionsJs} if (!submitBtn) return { ok: false, detail: 'submit button not found' }; submitBtn.click(); return { ok: true }; })()`,
        returnByValue: true,
        userGesture: true
      });
      const subVal = (subRes.result as { value?: { ok?: boolean; detail?: string } } | undefined)?.value;
      if (!subVal?.ok) return { ok: false, detail: subVal?.detail || 'submit click failed' };
    } else if (action.kind === 'toggle_multi_and_submit') {
      const indicesJson = JSON.stringify(action.optionIndices);
      const togRes = await client.send('Runtime.evaluate', {
        expression: `(() => {
          ${collectOptionsJs}
          const want = new Set(${indicesJson});
          items.forEach((item, i) => {
            if (!item.input) return;
            const shouldCheck = want.has(i);
            if (Boolean(item.input.checked) !== shouldCheck) {
              if (item.lbl) item.lbl.click();
              if (Boolean(item.input.checked) !== shouldCheck) item.input.click();
            }
          });
          return { ok: true };
        })()`,
        returnByValue: true,
        userGesture: true
      });
      const togVal = (togRes.result as { value?: { ok?: boolean; detail?: string } } | undefined)?.value;
      if (!togVal?.ok) return { ok: false, detail: togVal?.detail || 'multi toggle failed' };

      await sleep(140);
      const subRes = await client.send('Runtime.evaluate', {
        expression: `(() => { ${collectOptionsJs} if (!submitBtn) return { ok: false, detail: 'submit button not found' }; submitBtn.click(); return { ok: true }; })()`,
        returnByValue: true,
        userGesture: true
      });
      const subVal = (subRes.result as { value?: { ok?: boolean; detail?: string } } | undefined)?.value;
      if (!subVal?.ok) return { ok: false, detail: subVal?.detail || 'submit click failed' };
    }

    await sleep(250);
    const afterRes = await client.send('Runtime.evaluate', {
      expression: INSPECT_INTERACTION_EXPR,
      returnByValue: true
    });
    const stillVisible = Boolean((afterRes.result as { value?: unknown } | undefined)?.value);
    return { ok: true, dismissed: !stillVisible };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  } finally {
    client.close();
  }
}
