import { fileURLToPath } from 'node:url';
import {
  t,
  type SidebarConversationProject,
  type SidebarProjectRecord,
  type SidebarProjectsResult,
  type SupportedLocale
} from '@agy-tg/shared';
import { connectToChatIframe, sleep } from './cdp-client.js';

interface RawSidebarProject {
  projectId: string;
  name: string;
  folderUri?: string;
}

interface RawSidebarReadResult {
  rowCount: number;
  items: SidebarConversationProject[];
  rawProjects: RawSidebarProject[];
}

const READ_SIDEBAR_PROJECTS_EXPR = `(() => {
  const isRelTime = (txt) =>
    /^\\d+\\s*(s|sec|m|min|h|hr|d|w|mo|y)$/i.test(txt) ||
    /^(now|just now|today|yesterday|剛剛|今天|昨天)$/i.test(txt);

  // 1. Authoritative project catalog directly from Antigravity's Redux store / richProjectsProvider
  //    Works even when sidebar is collapsed or "Customize Sidebar" has subtitles/grouping turned off.
  const rawProjects = [];
  const seenProjectIds = new Set();
  const pushProject = (projectId, name, folderUri) => {
    const pid = typeof projectId === 'string' ? projectId.trim() : '';
    const pname = typeof name === 'string' ? name.trim() : '';
    if (!pid || !pname || pid === 'outside-of-project' || seenProjectIds.has(pid)) return;
    seenProjectIds.add(pid);
    rawProjects.push({
      projectId: pid,
      name: pname,
      ...(typeof folderUri === 'string' && folderUri.trim() ? { folderUri: folderUri.trim() } : {})
    });
  };

  try {
    const anchors = [
      document.querySelector('[data-testid="conversation-row-sidebar"]'),
      document.querySelector('[data-testid="conversation-list-sidebar"]'),
      document.querySelector('[data-testid="conversation-view"]'),
      document.querySelector('[data-testid="sidebar-toggle"]'),
      document.getElementById('root')?.firstElementChild,
      document.body?.firstElementChild
    ].filter(Boolean);

    let store = null;
    let projectManager = null;

    for (const anchor of anchors) {
      const fk = Object.keys(anchor).find((k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
      if (!fk) continue;
      let f = anchor[fk];
      for (let hop = 0; hop < 60 && f; hop++) {
        const mp = f.memoizedProps;
        if (!store && mp && typeof mp === 'object') {
          if (mp.store && typeof mp.store.getState === 'function') {
            store = mp.store;
          } else if (mp.value && typeof mp.value === 'object' && mp.value.store && typeof mp.value.store.getState === 'function') {
            store = mp.value.store;
          }
        }
        if (!store || !projectManager) {
          let h = f.memoizedState;
          let idx = 0;
          while (h && idx < 45) {
            const val = h.memoizedState;
            if (Array.isArray(val) && Array.isArray(val[1])) {
              for (const dep of val[1]) {
                if (dep && typeof dep === 'object') {
                  if (!store && typeof dep.getState === 'function' && typeof dep.dispatch === 'function') {
                    store = dep;
                  }
                  if (!projectManager && dep.richProjectsProvider && Array.isArray(dep.localProjectIds)) {
                    projectManager = dep;
                  }
                }
              }
            }
            h = h.next;
            idx++;
          }
        }
        if (store && projectManager) break;
        f = f.return;
      }
      if (store) break;
    }

    if (store && typeof store.getState === 'function') {
      const st = store.getState();
      const spList = st?.sidebarProjects?.projects;
      if (Array.isArray(spList)) {
        for (const proj of spList) {
          if (!proj || typeof proj !== 'object') continue;
          const folderUri = Array.isArray(proj.folderUris) && typeof proj.folderUris[0] === 'string'
            ? proj.folderUris[0]
            : undefined;
          pushProject(proj.id, proj.name, folderUri);
        }
      }
    }

    if (rawProjects.length === 0 && projectManager?.richProjectsProvider?.state instanceof Map) {
      for (const [pid, entry] of projectManager.richProjectsProvider.state.entries()) {
        const proj = entry?.project;
        if (!proj || typeof proj !== 'object') continue;
        let folderUri;
        if (Array.isArray(proj.projectResources)) {
          for (const res of proj.projectResources) {
            const uri = res?.folderUri || res?.uri || res?.workspaceUri;
            if (typeof uri === 'string' && uri.startsWith('file://')) {
              folderUri = uri;
              break;
            }
          }
        }
        pushProject(proj.id || pid, proj.name, folderUri);
      }
    }
  } catch {
    // Ignore store inspection error and continue with DOM fallback
  }

  // 2. Legacy / subtitle-enabled DOM rows ([data-testid="conversation-row-sidebar"])
  const rows = Array.from(document.querySelectorAll('[data-testid="conversation-row-sidebar"]'));
  const seen = new Set();
  const items = [];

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
    let projectName = (row.getAttribute('data-subtext') || '').trim();
    if (!projectName && lines.length >= 2 && !isRelTime(lines[1])) {
      projectName = lines[1];
    }

    if (projectName) {
      items.push({ conversationId, title, projectName });
    }
  }

  return { rowCount: rows.length, items, rawProjects };
})()`;

function uriToFsPath(uri?: string): string | undefined {
  if (!uri || typeof uri !== 'string') return undefined;
  const trimmed = uri.trim();
  if (!trimmed) return undefined;
  if (/^file:\/\//i.test(trimmed)) {
    try {
      return fileURLToPath(trimmed);
    } catch {
      return undefined;
    }
  }
  // Reject non-file URI schemes (e.g. vscode-remote://, https://, untitled:) so they are never treated as local paths
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

function normalizeProjects(rawProjects: RawSidebarProject[] | undefined): SidebarProjectRecord[] {
  if (!Array.isArray(rawProjects)) return [];
  const out: SidebarProjectRecord[] = [];
  for (const p of rawProjects) {
    if (!p?.projectId || !p?.name) continue;
    const workspacePath = uriToFsPath(p.folderUri);
    out.push({
      projectId: p.projectId,
      name: p.name,
      ...(workspacePath ? { workspacePath } : {})
    });
  }
  return out;
}

export const name = 'cdp_sidebar_projects';

/**
 * Reads authoritative project mappings directly from Antigravity's chat iframe:
 * 1. Primary (zero-flash): Redux `sidebarProjects.projects` / `richProjectsProvider` giving exact
 *    `projectId -> { name, workspacePath }` even when the sidebar is collapsed or subtitles are off.
 * 2. Fallback: Legacy `[data-testid="conversation-row-sidebar"]` DOM subtext (`conversationId -> projectName`).
 *    Only briefly toggles the sidebar if neither store projects nor mounted sidebar rows exist.
 */
export async function listSidebarProjects(
  port: number,
  workspaceHint?: string,
  locale: SupportedLocale = 'en'
): Promise<SidebarProjectsResult> {
  if (!port || port <= 0) {
    return { available: false, items: [], projects: [], error: t(locale, 'cdp.disabled') };
  }
  const client = await connectToChatIframe(port, workspaceHint);
  if (!client) {
    return { available: false, items: [], projects: [], error: t(locale, 'cdp.noChatWindow') };
  }

  let toggledByUs = false;
  try {
    let result = await client.evalValue<RawSidebarReadResult>(READ_SIDEBAR_PROJECTS_EXPR);
    let items = result?.items ?? [];
    let projects = normalizeProjects(result?.rawProjects);
    const rowCount = result?.rowCount ?? 0;

    // Only briefly toggle sidebar if we got NEITHER store projects NOR mounted sidebar rows (cold start)
    if (projects.length === 0 && items.length === 0 && rowCount === 0) {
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
        result = await client.evalValue<RawSidebarReadResult>(READ_SIDEBAR_PROJECTS_EXPR);
        items = result?.items ?? [];
        projects = normalizeProjects(result?.rawProjects);
      }
    }

    return { available: true, items, projects };
  } catch (err) {
    return {
      available: false,
      items: [],
      projects: [],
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
