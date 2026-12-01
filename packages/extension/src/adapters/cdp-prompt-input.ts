import { fetchAllTargets, fetchRankedChatTargets, MiniCdpClient, sleep } from './cdp-client.js';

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

export const name = 'cdp_prompt_input';

export async function isAvailable(port: number): Promise<boolean> {
  if (!port || port <= 0) return false;
  try {
    const targets = await fetchAllTargets(port);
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
  const targets = await fetchRankedChatTargets(port, {
    workspaceHint: options?.workspaceHint,
    conversationId: options?.conversationId,
    includePages: true
  });
  if (targets.length === 0) {
    return { ok: false, detail: `no CDP targets on 127.0.0.1:${port}` };
  }

  for (const target of targets) {
    if (!target.webSocketDebuggerUrl) continue;
    const client = new MiniCdpClient();
    try {
      await client.connect(target.webSocketDebuggerUrl, 2500);
      const val = await client.evalValue<{ found?: boolean; selector?: string }>(FOCUS_LEXICAL_EXPR, true);
      if (!val?.found) {
        continue;
      }

      if (prompt) {
        await client.send('Input.insertText', { text: prompt });
      }

      if (options?.pressEnter) {
        await sleep(120);
        await client.dispatchKey('Enter', 'Enter', 13);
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
