import crypto from 'node:crypto';
import {
  t,
  type InteractionRespondResult,
  type InteractionResponseAction,
  type PendingInteractionCard,
  type PendingInteractionOption,
  type SupportedLocale
} from '@agy-tg/shared';
import { type CdpTarget, fetchRankedChatTargets, MiniCdpClient, sleep } from './cdp-client.js';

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
      /accept\\s*all|reject\\s*all/i.test(aria) ||
      /accept[-_]?all|reject[-_]?all/i.test(tid)
    ) {
      return true;
    }
  }
  return false;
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

export const name = 'cdp_approval_ui';

export async function inspectPendingReview(port: number, workspaceHint?: string): Promise<boolean> {
  if (!port || port <= 0) return false;
  const targets = await fetchRankedChatTargets(port, { workspaceHint }).catch(() => []);
  for (const target of targets) {
    if (!target.webSocketDebuggerUrl) continue;
    const client = new MiniCdpClient();
    try {
      await client.connect(target.webSocketDebuggerUrl, 1800);
      if ((await client.evalValue<boolean>(INSPECT_PENDING_REVIEW_EXPR)) === true) {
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
  const targets = await fetchRankedChatTargets(port, { workspaceHint }).catch(() => []);
  for (const target of targets) {
    if (!target.webSocketDebuggerUrl) continue;
    const client = new MiniCdpClient();
    try {
      await client.connect(target.webSocketDebuggerUrl, 2000);
      const raw = await client.evalValue<RawInspectedInteraction | null>(INSPECT_INTERACTION_EXPR);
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
      // Try next target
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
  workspaceHint?: string,
  locale: SupportedLocale = 'en'
): Promise<InteractionRespondResult> {
  if (!port || port <= 0 || !conversationId) {
    return { ok: false, detail: 'CDP port or conversationId missing' };
  }

  const targets = await fetchRankedChatTargets(port, { workspaceHint }).catch(() => []);
  if (targets.length === 0) {
    return { ok: false, detail: t(locale, 'cdp.approval.noChatUi') };
  }

  let activeTarget: CdpTarget | null = null;
  for (const target of targets) {
    if (!target.webSocketDebuggerUrl) continue;
    const probe = new MiniCdpClient();
    try {
      await probe.connect(target.webSocketDebuggerUrl, 2000);
      if (await probe.evalValue<unknown>(INSPECT_INTERACTION_EXPR)) {
        activeTarget = target;
        break;
      }
    } catch {
      // ignore
    } finally {
      probe.close();
    }
  }

  if (!activeTarget?.webSocketDebuggerUrl) {
    return { ok: false, detail: t(locale, 'cdp.approval.cardClosed') };
  }

  const client = new MiniCdpClient();
  try {
    await client.connect(activeTarget.webSocketDebuggerUrl, 2500);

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
      const val = await client.evalValue<{ ok?: boolean; detail?: string }>(
        `(() => { ${collectOptionsJs} if (!skipBtn) return { ok: false, detail: 'skip button not found' }; skipBtn.click(); return { ok: true }; })()`,
        true
      );
      if (!val?.ok) return { ok: false, detail: val?.detail || 'skip failed' };
    } else if (action.kind === 'submit') {
      const val = await client.evalValue<{ ok?: boolean; detail?: string }>(
        `(() => { ${collectOptionsJs} if (!submitBtn) return { ok: false, detail: 'submit button not found' }; submitBtn.click(); return { ok: true }; })()`,
        true
      );
      if (!val?.ok) return { ok: false, detail: val?.detail || 'submit failed' };
    } else if (action.kind === 'select_and_submit') {
      const idx = action.optionIndex;
      const selVal = await client.evalValue<{ ok?: boolean; detail?: string }>(
        `(() => {
          ${collectOptionsJs}
          const item = items[${idx}];
          if (!item) return { ok: false, detail: 'option index out of range' };
          if (item.lbl) item.lbl.click();
          if (item.input && !item.input.checked) item.input.click();
          return { ok: true };
        })()`,
        true
      );
      if (!selVal?.ok) return { ok: false, detail: selVal?.detail || 'option click failed' };

      await sleep(120);
      const subVal = await client.evalValue<{ ok?: boolean; detail?: string }>(
        `(() => { ${collectOptionsJs} if (!submitBtn) return { ok: false, detail: 'submit button not found' }; submitBtn.click(); return { ok: true }; })()`,
        true
      );
      if (!subVal?.ok) return { ok: false, detail: subVal?.detail || 'submit click failed' };
    } else if (action.kind === 'writein_and_submit') {
      const idx = action.optionIndex;
      const focusVal = await client.evalValue<{ ok?: boolean; detail?: string }>(
        `(() => {
          ${collectOptionsJs}
          const item = items[${idx}] || items.find((x) => x.isWriteIn);
          if (!item || !item.textarea) return { ok: false, detail: 'writein textarea not found' };
          if (item.lbl) item.lbl.click();
          if (item.input && !item.input.checked) item.input.click();
          item.textarea.focus();
          item.textarea.select();
          return { ok: true };
        })()`,
        true
      );
      if (!focusVal?.ok) return { ok: false, detail: focusVal?.detail || 'writein focus failed' };

      await sleep(80);
      if (action.text.trim()) {
        await client.send('Input.insertText', { text: action.text.trim() });
      }
      await sleep(150);
      const subVal = await client.evalValue<{ ok?: boolean; detail?: string }>(
        `(() => { ${collectOptionsJs} if (!submitBtn) return { ok: false, detail: 'submit button not found' }; submitBtn.click(); return { ok: true }; })()`,
        true
      );
      if (!subVal?.ok) return { ok: false, detail: subVal?.detail || 'submit click failed' };
    } else if (action.kind === 'toggle_multi_and_submit') {
      const indicesJson = JSON.stringify(action.optionIndices);
      const togVal = await client.evalValue<{ ok?: boolean; detail?: string }>(
        `(() => {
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
        true
      );
      if (!togVal?.ok) return { ok: false, detail: togVal?.detail || 'multi toggle failed' };

      await sleep(140);
      const subVal = await client.evalValue<{ ok?: boolean; detail?: string }>(
        `(() => { ${collectOptionsJs} if (!submitBtn) return { ok: false, detail: 'submit button not found' }; submitBtn.click(); return { ok: true }; })()`,
        true
      );
      if (!subVal?.ok) return { ok: false, detail: subVal?.detail || 'submit click failed' };
    }

    await sleep(250);
    const stillVisible = Boolean(await client.evalValue<unknown>(INSPECT_INTERACTION_EXPR));
    return { ok: true, dismissed: !stillVisible };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  } finally {
    client.close();
  }
}
