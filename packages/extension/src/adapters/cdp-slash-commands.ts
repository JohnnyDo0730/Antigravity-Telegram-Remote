import type { SlashCommandItem, SlashCommandListResult } from '@agy-tg/shared';
import { connectToChatIframe, sleep } from './cdp-client.js';

export const name = 'cdp_slash_commands';

export async function listSlashCommands(port: number, workspaceHint?: string): Promise<SlashCommandListResult> {
  if (!port || port <= 0) {
    return { available: false, commands: [], error: 'CDP 未啟用' };
  }
  const client = await connectToChatIframe(port, workspaceHint);
  if (!client) {
    return { available: false, commands: [], error: '找不到 Antigravity 聊天視窗（請確認已用 CDP 啟動）' };
  }

  let insertedSlash = false;
  try {
    const prep = await client.evalValue<{ ok: boolean; reason?: string }>(
      `(() => {
        const el = document.querySelector('[data-lexical-editor="true"][contenteditable="true"]');
        if (!el) return { ok: false, reason: '找不到聊天輸入框' };
        const existing = (el.innerText || '').trim();
        if (existing.length > 0) return { ok: false, reason: '電腦端輸入框目前有未送出的草稿，為免覆蓋暫停讀取' };
        el.focus();
        return { ok: true };
      })()`,
      true
    );
    if (!prep?.ok) {
      return { available: false, commands: [], error: prep?.reason || '無法聚焦輸入框' };
    }

    await client.send('Input.insertText', { text: '/' });
    insertedSlash = true;
    await sleep(420);

    const commands =
      (await client.evalValue<SlashCommandItem[]>(`(() => {
        const box = document.querySelector('[role="listbox"][aria-label="Mentions"]') || document.querySelector('[role="listbox"]');
        if (!box) return [];
        const opts = Array.from(box.querySelectorAll('[role="option"]'));
        const out = [];
        for (const el of opts) {
          const lines = (el.innerText || '').split('\\n').map((s) => s.trim()).filter(Boolean);
          if (lines.length === 0) continue;
          const cmdName = lines[0].replace(/^\\//, '').trim();
          if (!cmdName) continue;
          const desc = lines.slice(1).join(' ').replace(/\\s+/g, ' ').trim();
          out.push({ name: cmdName, description: desc.slice(0, 140) });
        }
        return out;
      })()`)) || [];

    return { available: true, commands };
  } catch (err) {
    return {
      available: false,
      commands: [],
      error: err instanceof Error ? err.message : String(err)
    };
  } finally {
    if (insertedSlash) {
      await client.dispatchKey('Escape', 'Escape', 27).catch(() => undefined);
      await sleep(120);
      await client.dispatchKey('Backspace', 'Backspace', 8).catch(() => undefined);
      await sleep(100);
    }
    client.close();
  }
}

export async function injectSlashCommand(
  port: number,
  commandName: string,
  promptText: string,
  options?: { workspaceHint?: string; pressSend?: boolean }
): Promise<{ ok: boolean; chipSelected?: boolean; detail?: string }> {
  if (!port || port <= 0) return { ok: false, detail: 'CDP 未啟用' };
  const client = await connectToChatIframe(port, options?.workspaceHint);
  if (!client) return { ok: false, detail: '找不到 Antigravity 聊天視窗' };

  try {
    const focused = await client.evalValue<boolean>(
      `(() => {
        const el = document.querySelector('[data-lexical-editor="true"][contenteditable="true"]');
        if (!el) return false;
        el.focus();
        const sel = window.getSelection();
        if (sel) {
          const range = document.createRange();
          range.selectNodeContents(el);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        }
        return true;
      })()`,
      true
    );
    if (!focused) return { ok: false, detail: '找不到聊天輸入框' };

    const cleanCmd = commandName.replace(/^\//, '').trim();
    await client.send('Input.insertText', { text: `/${cleanCmd}` });
    await sleep(400);

    const cmdLowerJson = JSON.stringify(cleanCmd.toLowerCase());
    const targetOpt = await client.evalValue<{ cx: number; cy: number; matched: string } | null>(
      `(() => {
        const box = document.querySelector('[role="listbox"][aria-label="Mentions"]') || document.querySelector('[role="listbox"]');
        if (!box) return null;
        const opts = Array.from(box.querySelectorAll('[role="option"]'));
        const hit = opts.find((el) => {
          const first = (el.innerText || '').split('\\n')[0]?.replace(/^\\//, '').trim().toLowerCase() || '';
          return first === ${cmdLowerJson};
        }) || opts[0];
        if (!hit) return null;
        hit.scrollIntoView({ block: 'nearest' });
        const r = hit.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return null;
        const firstLine = (hit.innerText || '').split('\\n')[0]?.trim() || '';
        return { cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2), matched: firstLine };
      })()`
    );

    const checkSlashChip = () =>
      client.evalValue<boolean>(
        `Boolean(document.querySelector('[data-lexical-editor="true"] [data-uri^="slashCommand:"]'))`
      );

    let chipSelected = false;
    if (targetOpt) {
      // Use real CDP mouse events (mouseMoved -> mousePressed -> mouseReleased) so Lexical Typeahead
      // triggers its native pill/chip decorator (<span data-uri="slashCommand:...">) instead of plain text
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: targetOpt.cx, y: targetOpt.cy });
      await sleep(60);
      await client.send('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x: targetOpt.cx,
        y: targetOpt.cy,
        button: 'left',
        clickCount: 1
      });
      await sleep(40);
      await client.send('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x: targetOpt.cx,
        y: targetOpt.cy,
        button: 'left',
        clickCount: 1
      });
      await sleep(240);
      chipSelected = Boolean(await checkSlashChip());
    }

    // Fallback: if listbox is still open and chip wasn't materialized yet, press real CDP Enter
    if (!chipSelected) {
      const listboxOpen = await client.evalValue<boolean>(
        `Boolean(document.querySelector('[role="listbox"][aria-label="Mentions"], [role="listbox"]'))`
      );
      if (listboxOpen) {
        await client.dispatchKey('Enter', 'Enter', 13);
        await sleep(240);
        chipSelected = Boolean(await checkSlashChip());
      }
    }

    const trimmedPrompt = promptText.trim();
    if (trimmedPrompt) {
      // Re-focus end of editor after chip decorator insertion
      await client.evalValue(
        `(() => {
          const el = document.querySelector('[data-lexical-editor="true"][contenteditable="true"]');
          if (!el) return;
          el.focus();
          const sel = window.getSelection();
          if (sel) {
            const range = document.createRange();
            range.selectNodeContents(el);
            range.collapse(false);
            sel.removeAllRanges();
            sel.addRange(range);
          }
        })()`,
        true
      );
      await sleep(60);
      const needsSpace = await client.evalValue<boolean>(
        `(() => {
          const el = document.querySelector('[data-lexical-editor="true"][contenteditable="true"]');
          const txt = el ? (el.textContent || '') : '';
          return txt.length > 0 && !/\\s$/.test(txt);
        })()`
      );
      await client.send('Input.insertText', { text: `${needsSpace ? ' ' : ''}${trimmedPrompt}` });
      await sleep(140);
    }

    if (options?.pressSend) {
      const sendCoords = await client.evalValue<{ cx: number; cy: number } | null>(
        `(() => {
          const btn = document.querySelector('[data-testid="send-button"]');
          if (!btn || btn.disabled) return null;
          const r = btn.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return null;
          return { cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2) };
        })()`
      );
      if (sendCoords) {
        await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sendCoords.cx, y: sendCoords.cy });
        await sleep(40);
        await client.send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x: sendCoords.cx,
          y: sendCoords.cy,
          button: 'left',
          clickCount: 1
        });
        await sleep(40);
        await client.send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x: sendCoords.cx,
          y: sendCoords.cy,
          button: 'left',
          clickCount: 1
        });
      } else {
        await client.dispatchKey('Enter', 'Enter', 13);
      }
    }

    return {
      ok: true,
      chipSelected,
      detail: `cmd=/${cleanCmd}, chip=${chipSelected}${targetOpt?.matched ? `, matched=${targetOpt.matched}` : ''}`
    };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  } finally {
    client.close();
  }
}
