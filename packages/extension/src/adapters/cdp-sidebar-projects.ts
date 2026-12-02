import { t, type SidebarConversationProject, type SidebarProjectsResult, type SupportedLocale } from '@agy-tg/shared';
import { connectToChatIframe, sleep } from './cdp-client.js';

const READ_SIDEBAR_PROJECTS_EXPR = `(() => {
  const isRelTime = (txt) =>
    /^\\d+\\s*(s|sec|m|min|h|hr|d|w|mo|y)$/i.test(txt) ||
    /^(now|just now|today|yesterday|剛剛|今天|昨天)$/i.test(txt);

  const rows = Array.from(document.querySelectorAll('[data-testid="conversation-row-sidebar"]'));
  const seen = new Set();
  const out = [];

  for (const row of rows) {
    const link = row.querySelector('a[href^="/c/"]');
    if (!link) continue;
    const href = link.getAttribute('href') || '';
    const m = href.match(/^\\/c\\/([^/?#]+)/);
    if (!m || !m[1]) continue;
    const conversationId = m[1];
    if (seen.has(conversationId)) continue;
    seen.add(conversationId);

    const lines = (row.innerText || '')
      .split('\\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const title = lines[0] || '';
    let projectName = '';
    if (lines.length >= 2 && !isRelTime(lines[1])) {
      projectName = lines[1];
    }

    if (projectName) {
      out.push({ conversationId, title, projectName });
    }
  }
  return out;
})()`;

export const name = 'cdp_sidebar_projects';

/**
 * Reads the authoritative `conversationId -> projectName` mapping rendered by Antigravity's
 * own conversation sidebar (`[data-testid="conversation-row-sidebar"]`).
 *
 * When the sidebar is already mounted (even while visually collapsed off-screen), this performs
 * a pure read-only DOM query with zero UI flashing. If unmounted after a cold start, it briefly
 * toggles the sidebar open, reads the rows, and immediately closes it back.
 */
export async function listSidebarProjects(
  port: number,
  workspaceHint?: string,
  locale: SupportedLocale = 'en'
): Promise<SidebarProjectsResult> {
  if (!port || port <= 0) {
    return { available: false, items: [], error: t(locale, 'cdp.disabled') };
  }
  const client = await connectToChatIframe(port, workspaceHint);
  if (!client) {
    return { available: false, items: [], error: t(locale, 'cdp.noChatWindow') };
  }

  let toggledByUs = false;
  try {
    let items = (await client.evalValue<SidebarConversationProject[]>(READ_SIDEBAR_PROJECTS_EXPR)) || [];

    if (items.length === 0) {
      const toggled = await client.evalValue<boolean>(
        `(() => {
          const btn = document.querySelector('[data-testid="sidebar-toggle"]');
          if (!btn) return false;
          btn.click();
          return true;
        })()`,
        true
      );
      if (toggled) {
        toggledByUs = true;
        await sleep(420);
        items = (await client.evalValue<SidebarConversationProject[]>(READ_SIDEBAR_PROJECTS_EXPR)) || [];
      }
    }

    return { available: true, items };
  } catch (err) {
    return {
      available: false,
      items: [],
      error: err instanceof Error ? err.message : String(err)
    };
  } finally {
    if (toggledByUs) {
      await client
        .evalValue(`document.querySelector('[data-testid="sidebar-toggle"]')?.click()`, true)
        .catch(() => undefined);
      await sleep(160);
    }
    client.close();
  }
}
