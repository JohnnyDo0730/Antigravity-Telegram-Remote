import crypto from 'node:crypto';
import {
  t,
  type SupportedLocale,
  type UndoCheckpointItem,
  type UndoExecuteResult,
  type UndoListResult,
  type UndoPreviewResult
} from '@agy-tg/shared';
import { connectToChatIframe, type MiniCdpClient, sleep } from './cdp-client.js';

interface RawCheckpointRow {
  index: number;
  promptPreview: string;
  timeLabel: string;
}

interface RawUndoModal {
  text: string;
  hasCheckbox: boolean;
  checkboxChecked: boolean;
  checkboxCx?: number;
  checkboxCy?: number;
  cancelCx?: number;
  cancelCy?: number;
  confirmCx?: number;
  confirmCy?: number;
  affectedFiles: string[];
}

const READ_UNDO_CHECKPOINTS_EXPR = `(() => {
  const btns = Array.from(document.querySelectorAll('[data-testid="revert-button"]'));
  return btns.map((btn, index) => {
    const actions = btn.closest('[data-testid="user-message-actions"]') || btn.parentElement;
    const step = btn.closest('[data-testid="user-input-step"]') || actions?.parentElement;
    const actionsText = (actions?.innerText || '').replace(/\\s+/g, ' ').trim();
    let stepText = (step?.innerText || '').trim();
    if (actionsText && stepText.endsWith(actionsText)) {
      stepText = stepText.slice(0, stepText.length - actionsText.length).trim();
    }
    const promptPreview = stepText.replace(/\\s+/g, ' ').trim().slice(0, 120);
    return {
      index,
      promptPreview,
      timeLabel: actionsText
    };
  });
})()`;

const INSPECT_UNDO_MODAL_EXPR = `(() => {
  const isVisible = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && r.right > 0 && st.display !== 'none' && st.visibility !== 'hidden' && st.opacity !== '0';
  };

  const dialogs = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')).filter(isVisible);
  for (const d of dialogs) {
    if (d.querySelector('[data-testid="conversation-row-sidebar"]') || d.querySelector('[aria-label="Close Sidebar"]')) {
      continue;
    }
    const text = (d.innerText || '').trim();
    const btns = Array.from(d.querySelectorAll('button, [role="button"]')).filter(isVisible);
    const confirmBtn = btns.find((b) => /^confirm\\b/i.test((b.innerText || '').replace(/↵/g, '').trim()));
    const cancelBtn = btns.find((b) => /^cancel\\b/i.test((b.innerText || '').trim()));
    if (!confirmBtn && !/confirm undo/i.test(text)) continue;

    const cb = Array.from(d.querySelectorAll('input[type="checkbox"], [role="checkbox"]')).find(isVisible);
    const cbTarget = cb ? (cb.closest('label') || cb) : null;
    const cbRect = cbTarget ? cbTarget.getBoundingClientRect() : null;
    const cancelRect = cancelBtn ? cancelBtn.getBoundingClientRect() : null;
    const confirmRect = confirmBtn ? confirmBtn.getBoundingClientRect() : null;

    // Parse affected file rows shown between "Revert file changes" and "Cancel"
    const lines = text.split('\\n').map((l) => l.trim()).filter(Boolean);
    const startIdx = lines.findIndex((l) => /revert file changes/i.test(l));
    const endIdx = lines.findIndex((l, i) => i > Math.max(0, startIdx) && /^(cancel|confirm)/i.test(l));
    const affectedFiles = [];
    if (startIdx >= 0) {
      const slice = lines.slice(startIdx + 1, endIdx > startIdx ? endIdx : lines.length)
        .filter((l) => !/^view diff$/i.test(l) && l !== '↵');
      const actionRe = /^(delete|deleted|modify|modified|edit|edited|create|created|add|added|revert|reverted|restore|restored|rename|renamed)$/i;
      for (let i = 0; i < slice.length; i++) {
        const cur = slice[i];
        const next = slice[i + 1];
        if (next && actionRe.test(next)) {
          affectedFiles.push(cur + ' (' + next + ')');
          i++;
        } else if (!actionRe.test(cur)) {
          affectedFiles.push(cur);
        }
      }
    }

    return {
      text: text.slice(0, 600),
      hasCheckbox: Boolean(cb),
      checkboxChecked: Boolean(cb && (cb.checked || cb.getAttribute('aria-checked') === 'true')),
      checkboxCx: cbRect ? Math.round(cbRect.x + Math.min(20, cbRect.width / 2)) : undefined,
      checkboxCy: cbRect ? Math.round(cbRect.y + cbRect.height / 2) : undefined,
      cancelCx: cancelRect ? Math.round(cancelRect.x + cancelRect.width / 2) : undefined,
      cancelCy: cancelRect ? Math.round(cancelRect.y + cancelRect.height / 2) : undefined,
      confirmCx: confirmRect ? Math.round(confirmRect.x + confirmRect.width / 2) : undefined,
      confirmCy: confirmRect ? Math.round(confirmRect.y + confirmRect.height / 2) : undefined,
      affectedFiles
    };
  }
  return null;
})()`;

function makeFingerprint(row: RawCheckpointRow): string {
  return crypto.createHash('sha1').update(`${row.promptPreview}|${row.timeLabel}`).digest('hex').slice(0, 12);
}

async function dispatchRealClick(client: MiniCdpClient, x: number, y: number): Promise<void> {
  await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await sleep(50);
  await client.send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'left',
    clickCount: 1
  });
  await sleep(40);
  await client.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'left',
    clickCount: 1
  });
}

async function openUndoModalForTarget(
  client: MiniCdpClient,
  checkpointIndex: number,
  expectedPromptPreview: string,
  locale: SupportedLocale
): Promise<{ modal: RawUndoModal | null; error?: string }> {
  const snippetJson = JSON.stringify(expectedPromptPreview.replace(/\s+/g, ' ').trim().slice(0, 48).toLowerCase());

  const located = await client.evalValue<{
    found: boolean;
    hoverX?: number;
    hoverY?: number;
    resolvedIndex?: number;
    code?: 'NO_CHECKPOINTS' | 'NOT_FOUND' | 'DISABLED';
  }>(
    `(() => {
      const btns = Array.from(document.querySelectorAll('[data-testid="revert-button"]'));
      if (btns.length === 0) return { found: false, code: 'NO_CHECKPOINTS' };
      const getPreview = (btn) => {
        const actions = btn.closest('[data-testid="user-message-actions"]') || btn.parentElement;
        const step = btn.closest('[data-testid="user-input-step"]') || actions?.parentElement;
        const actionsText = (actions?.innerText || '').replace(/\\s+/g, ' ').trim();
        let stepText = (step?.innerText || '').trim();
        if (actionsText && stepText.endsWith(actionsText)) {
          stepText = stepText.slice(0, stepText.length - actionsText.length).trim();
        }
        return stepText.replace(/\\s+/g, ' ').trim().toLowerCase();
      };

      const want = ${snippetJson};
      let targetIdx = ${Math.floor(checkpointIndex)};
      let btn = btns[targetIdx];
      if (!btn || (want && !getPreview(btn).startsWith(want))) {
        const matchedIdx = btns.findIndex((b) => want && getPreview(b).startsWith(want));
        if (matchedIdx >= 0) {
          targetIdx = matchedIdx;
          btn = btns[matchedIdx];
        } else if (!btn) {
          return { found: false, code: 'NOT_FOUND' };
        }
      }

      if (btn.disabled) return { found: false, code: 'DISABLED' };
      const step = btn.closest('[data-testid="user-input-step"]') || btn.parentElement;
      if (step) {
        step.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
      const sr = (step || btn).getBoundingClientRect();
      return {
        found: true,
        resolvedIndex: targetIdx,
        hoverX: Math.round(sr.x + Math.min(sr.width / 2, 120)),
        hoverY: Math.round(sr.y + Math.min(sr.height / 2, 30))
      };
    })()`,
    true
  );

  if (!located?.found || located.resolvedIndex === undefined) {
    const errMsg =
      located?.code === 'NO_CHECKPOINTS'
        ? t(locale, 'cdp.undo.noCheckpoints')
        : located?.code === 'NOT_FOUND'
          ? t(locale, 'cdp.undo.notFound')
          : located?.code === 'DISABLED'
            ? t(locale, 'cdp.undo.btnDisabled')
            : t(locale, 'cdp.undo.targetMissing');
    return { modal: null, error: errMsg };
  }

  await sleep(200);
  if (typeof located.hoverX === 'number' && typeof located.hoverY === 'number') {
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: located.hoverX, y: located.hoverY });
    await sleep(140);
  }

  const btnRect = await client.evalValue<{ cx: number; cy: number; clickable: boolean } | null>(
    `(() => {
      const btns = Array.from(document.querySelectorAll('[data-testid="revert-button"]'));
      const btn = btns[${located.resolvedIndex}];
      if (!btn) return null;
      btn.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = btn.getBoundingClientRect();
      return {
        cx: Math.round(r.x + r.width / 2),
        cy: Math.round(r.y + r.height / 2),
        clickable: r.width > 0 && r.height > 0
      };
    })()`
  );

  if (btnRect?.clickable) {
    await dispatchRealClick(client, btnRect.cx, btnRect.cy);
  } else {
    await client.evalValue(
      `(() => {
        const btns = Array.from(document.querySelectorAll('[data-testid="revert-button"]'));
        btns[${located.resolvedIndex}]?.click();
      })()`,
      true
    );
  }

  const deadline = Date.now() + 2500;
  while (Date.now() < deadline) {
    await sleep(160);
    const modal = await client.evalValue<RawUndoModal | null>(INSPECT_UNDO_MODAL_EXPR);
    if (modal) {
      return { modal };
    }
  }

  return { modal: null, error: t(locale, 'cdp.undo.noModal') };
}

async function dismissUndoModal(client: MiniCdpClient, modal: RawUndoModal): Promise<void> {
  if (typeof modal.cancelCx === 'number' && typeof modal.cancelCy === 'number') {
    await dispatchRealClick(client, modal.cancelCx, modal.cancelCy).catch(() => undefined);
    await sleep(200);
  }
  const stillOpen = await client.evalValue<RawUndoModal | null>(INSPECT_UNDO_MODAL_EXPR).catch(() => null);
  if (stillOpen) {
    await client.dispatchKey('Escape', 'Escape', 27).catch(() => undefined);
    await sleep(160);
  }
}

export const name = 'cdp_conversation_undo';

export async function listUndoCheckpoints(
  port: number,
  workspaceHint?: string,
  limit = 6,
  locale: SupportedLocale = 'en'
): Promise<UndoListResult> {
  if (!port || port <= 0) {
    return { available: false, items: [], error: t(locale, 'cdp.disabled') };
  }
  const client = await connectToChatIframe(port, workspaceHint);
  if (!client) {
    return { available: false, items: [], error: t(locale, 'cdp.noChatWindow') };
  }

  try {
    const rawRows = (await client.evalValue<RawCheckpointRow[]>(READ_UNDO_CHECKPOINTS_EXPR)) || [];
    const safeLimit = Math.max(1, Math.min(12, limit));
    // Return most-recent first for mobile convenience
    const items: UndoCheckpointItem[] = rawRows
      .slice(-safeLimit)
      .reverse()
      .map((row) => ({
        index: row.index,
        promptPreview: row.promptPreview || t(locale, 'cdp.undo.emptyPrompt'),
        timeLabel: row.timeLabel || '',
        fingerprint: makeFingerprint(row)
      }));
    return { available: true, items };
  } catch (err) {
    return {
      available: false,
      items: [],
      error: err instanceof Error ? err.message : String(err)
    };
  } finally {
    client.close();
  }
}

export async function previewUndoCheckpoint(
  port: number,
  checkpointIndex: number,
  expectedPromptPreview: string,
  workspaceHint?: string,
  locale: SupportedLocale = 'en'
): Promise<UndoPreviewResult> {
  if (!port || port <= 0) {
    return { ok: false, hasFileChanges: false, affectedFiles: [], summaryText: '', error: t(locale, 'cdp.disabled') };
  }
  const client = await connectToChatIframe(port, workspaceHint);
  if (!client) {
    return { ok: false, hasFileChanges: false, affectedFiles: [], summaryText: '', error: t(locale, 'cdp.noChatWindow') };
  }

  let modal: RawUndoModal | null = null;
  try {
    const opened = await openUndoModalForTarget(client, checkpointIndex, expectedPromptPreview, locale);
    if (!opened.modal) {
      return {
        ok: false,
        hasFileChanges: false,
        affectedFiles: [],
        summaryText: '',
        error: opened.error || t(locale, 'cdp.undo.previewModalFail')
      };
    }
    modal = opened.modal;
    return {
      ok: true,
      hasFileChanges: modal.hasCheckbox,
      affectedFiles: modal.affectedFiles,
      summaryText: modal.text
    };
  } catch (err) {
    return {
      ok: false,
      hasFileChanges: false,
      affectedFiles: [],
      summaryText: '',
      error: err instanceof Error ? err.message : String(err)
    };
  } finally {
    if (modal) {
      await dismissUndoModal(client, modal);
    }
    client.close();
  }
}

export async function executeUndoCheckpoint(
  port: number,
  checkpointIndex: number,
  expectedPromptPreview: string,
  revertFiles: boolean,
  workspaceHint?: string,
  locale: SupportedLocale = 'en'
): Promise<UndoExecuteResult> {
  if (!port || port <= 0) {
    return { ok: false, detail: t(locale, 'cdp.disabled') };
  }
  const client = await connectToChatIframe(port, workspaceHint);
  if (!client) {
    return { ok: false, detail: t(locale, 'cdp.noChatWindow') };
  }

  let modal: RawUndoModal | null = null;
  let confirmed = false;
  try {
    const opened = await openUndoModalForTarget(client, checkpointIndex, expectedPromptPreview, locale);
    if (!opened.modal) {
      return { ok: false, detail: opened.error || t(locale, 'cdp.undo.confirmModalFail') };
    }
    modal = opened.modal;

    // Align "Revert file changes" checkbox strictly with user's choice before confirming
    if (modal.hasCheckbox && modal.checkboxChecked !== revertFiles) {
      if (typeof modal.checkboxCx === 'number' && typeof modal.checkboxCy === 'number') {
        await dispatchRealClick(client, modal.checkboxCx, modal.checkboxCy);
        await sleep(160);
      }
      const afterToggle = await client.evalValue<RawUndoModal | null>(INSPECT_UNDO_MODAL_EXPR);
      if (!afterToggle || afterToggle.checkboxChecked !== revertFiles) {
        return {
          ok: false,
          detail: t(locale, 'cdp.undo.checkboxFail')
        };
      }
      modal = afterToggle;
    }

    if (typeof modal.confirmCx !== 'number' || typeof modal.confirmCy !== 'number') {
      return { ok: false, detail: t(locale, 'cdp.undo.noConfirmBtn') };
    }

    await dispatchRealClick(client, modal.confirmCx, modal.confirmCy);
    confirmed = true;

    // Wait up to 3s for Confirm Undo modal to close
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      await sleep(200);
      const stillOpen = await client.evalValue<RawUndoModal | null>(INSPECT_UNDO_MODAL_EXPR);
      if (!stillOpen) {
        // Antigravity natively restores the undone prompt back into the chat input box.
        // Capture the full restored text (untruncated) so Telegram can display it for easy copy,
        // then clear the IDE input box so the next Telegram prompt never concatenates onto it.
        let restoredPromptText = '';
        const captureDeadline = Date.now() + 900;
        while (Date.now() < captureDeadline) {
          await sleep(180);
          const txt =
            (await client.evalValue<string>(
              `(document.querySelector('[data-lexical-editor="true"][contenteditable="true"]')?.innerText || '').trim()`
            )) || '';
          if (txt.length > 0) {
            restoredPromptText = txt;
            break;
          }
        }

        let inputCleared = true;
        if (restoredPromptText.length > 0) {
          const mod = process.platform === 'darwin' ? 4 : 2; // Meta on macOS, Ctrl on Linux/Windows
          for (let attempt = 0; attempt < 2; attempt++) {
            await client.evalValue(
              `(() => {
                const el = document.querySelector('[data-lexical-editor="true"][contenteditable="true"]');
                if (!el) return;
                el.focus();
                const sel = window.getSelection();
                if (sel) {
                  const range = document.createRange();
                  range.selectNodeContents(el);
                  sel.removeAllRanges();
                  sel.addRange(range);
                }
              })()`,
              true
            );
            await sleep(50);
            await client.send('Input.dispatchKeyEvent', {
              type: 'rawKeyDown',
              key: 'a',
              code: 'KeyA',
              modifiers: mod,
              windowsVirtualKeyCode: 65,
              nativeVirtualKeyCode: 65
            });
            await client.send('Input.dispatchKeyEvent', {
              type: 'keyUp',
              key: 'a',
              code: 'KeyA',
              modifiers: mod,
              windowsVirtualKeyCode: 65,
              nativeVirtualKeyCode: 65
            });
            await sleep(50);
            await client.dispatchKey('Backspace', 'Backspace', 8);
            await sleep(120);

            const remaining =
              (await client.evalValue<string>(
                `(document.querySelector('[data-lexical-editor="true"][contenteditable="true"]')?.innerText || '').trim()`
              )) || '';
            if (remaining.length === 0) {
              inputCleared = true;
              break;
            }
            inputCleared = false;
          }
        }

        return {
          ok: true,
          detail: modal.hasCheckbox
            ? revertFiles
              ? 'reverted_chat_and_files'
              : 'reverted_chat_only'
            : 'reverted_chat',
          restoredPromptText: restoredPromptText || undefined,
          inputCleared
        };
      }
    }

    return { ok: false, detail: t(locale, 'cdp.undo.confirmTimeout') };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  } finally {
    if (modal && !confirmed) {
      await dismissUndoModal(client, modal);
    }
    client.close();
  }
}
