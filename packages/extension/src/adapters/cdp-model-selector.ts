import {
  t,
  type ModelListResult,
  type ModelMenuItem,
  type ModelSelectResult,
  type ModelSubOption,
  type SupportedLocale
} from '@agy-tg/shared';
import { connectToChatIframe, sleep } from './cdp-client.js';

const READ_PRIMARY_MODELS_EXPR = `(() => {
  const menu = document.querySelector('[role="menu"]');
  if (!menu) return [];
  const skipIds = new Set(['model-selector-view-usage', 'model-selector-plan-footer']);
  const rows = Array.from(menu.querySelectorAll('[role="menuitem"], [role="menuitemradio"]'));
  const out = [];
  for (const el of rows) {
    const testid = el.getAttribute('data-testid') || '';
    const text = (el.innerText || '').replace(/\\s+/g, ' ').trim();
    if (!text) continue;
    if (skipIds.has(testid)) continue;
    if (/^(View Usage|Upgrade|Google AI Pro)/i.test(text)) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    out.push({
      domIndex: rows.indexOf(el),
      testid,
      text,
      cx: Math.round(r.x + r.width / 2),
      cy: Math.round(r.y + r.height / 2)
    });
  }
  return out;
})()`;

const READ_SUBMENU_EXPR = `(() => {
  const menus = Array.from(document.querySelectorAll('[role="menu"]'));
  if (menus.length < 2) return null;
  const sub = menus[menus.length - 1];
  const rawItems = Array.from(sub.querySelectorAll('[role="menuitem"], [role="menuitemradio"]'));
  const items = rawItems
    .map((el, idx) => ({
      index: idx,
      label: (el.innerText || '').replace(/\\s+/g, ' ').trim(),
      active: el.getAttribute('aria-checked') === 'true' || el.getAttribute('data-state') === 'checked'
    }))
    .filter((i) => i.label.length > 0);
  const fullText = (sub.innerText || '').trim();
  const firstLine = fullText.split('\\n')[0]?.trim() || '';
  const subHeader = items.some((i) => i.label === firstLine) ? '' : firstLine;
  return { subHeader, items };
})()`;

function cleanModelDisplayName(
  rawText: string,
  testid: string,
  subOptions: ModelSubOption[]
): { displayName: string; currentSubLabel?: string } {
  const clean = rawText.replace(/\s+New$/i, '').trim();
  if (testid === 'model-selector-orchestrator' || clean.startsWith('Orchestrator ')) {
    const rest = clean.replace(/^Orchestrator\s+/i, '').trim();
    return { displayName: 'Orchestrator', currentSubLabel: rest || undefined };
  }

  const sortedSubs = [...subOptions].sort((a, b) => b.label.length - a.label.length);
  for (const sub of sortedSubs) {
    const re = new RegExp(`\\s+${sub.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    if (re.test(clean)) {
      return {
        displayName: clean.replace(re, '').trim(),
        currentSubLabel: sub.label
      };
    }
  }
  const activeSub = subOptions.find((s) => s.active);
  return { displayName: clean, currentSubLabel: activeSub?.label };
}

export const name = 'cdp_model_selector';

export async function listModels(
  port: number,
  workspaceHint?: string,
  locale: SupportedLocale = 'en'
): Promise<ModelListResult> {
  if (!port || port <= 0) {
    return { available: false, currentModel: '', models: [], error: t(locale, 'cdp.disabled') };
  }
  const client = await connectToChatIframe(port, workspaceHint);
  if (!client) {
    return { available: false, currentModel: '', models: [], error: t(locale, 'cdp.noChatWindow') };
  }

  try {
    const currentModel =
      (await client.evalValue<string>(
        `(document.querySelector('[data-testid="model-selector-trigger"]')?.innerText || '').trim()`
      )) || '';

    const clicked = await client.evalValue<boolean>(
      `(() => { const b = document.querySelector('[data-testid="model-selector-trigger"]'); if (!b) return false; b.click(); return true; })()`,
      true
    );
    if (!clicked) {
      return { available: false, currentModel, models: [], error: t(locale, 'cdp.model.noBtn') };
    }
    await sleep(320);

    const primaryRows =
      (await client.evalValue<Array<{ domIndex: number; testid: string; text: string; cx: number; cy: number }>>(
        READ_PRIMARY_MODELS_EXPR
      )) || [];

    const models: ModelMenuItem[] = [];
    for (let i = 0; i < primaryRows.length; i++) {
      const row = primaryRows[i];
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: row.cx, y: row.cy });
      await sleep(280);

      const sub = await client.evalValue<{ subHeader: string; items: ModelSubOption[] } | null>(READ_SUBMENU_EXPR);
      const subOptions = sub?.items ?? [];
      const { displayName, currentSubLabel } = cleanModelDisplayName(row.text, row.testid, subOptions);

      models.push({
        index: i,
        rawText: row.text,
        displayName,
        currentSubLabel,
        subHeader: sub?.subHeader || undefined,
        subOptions
      });
    }

    return { available: true, currentModel, models };
  } catch (err) {
    return {
      available: false,
      currentModel: '',
      models: [],
      error: err instanceof Error ? err.message : String(err)
    };
  } finally {
    await client.dispatchKey('Escape', 'Escape', 27).catch(() => undefined);
    await sleep(120);
    await client.dispatchKey('Escape', 'Escape', 27).catch(() => undefined);
    client.close();
  }
}

export async function selectModel(
  port: number,
  modelIndex: number,
  subOptionLabel: string | undefined,
  workspaceHint?: string,
  locale: SupportedLocale = 'en'
): Promise<ModelSelectResult> {
  if (!port || port <= 0) return { ok: false, detail: t(locale, 'cdp.disabled') };
  const client = await connectToChatIframe(port, workspaceHint);
  if (!client) return { ok: false, detail: t(locale, 'cdp.noChatWindow') };

  try {
    const clicked = await client.evalValue<boolean>(
      `(() => { const b = document.querySelector('[data-testid="model-selector-trigger"]'); if (!b) return false; b.click(); return true; })()`,
      true
    );
    if (!clicked) return { ok: false, detail: t(locale, 'cdp.model.noBtn') };
    await sleep(320);

    const primaryRows =
      (await client.evalValue<Array<{ domIndex: number; testid: string; text: string; cx: number; cy: number }>>(
        READ_PRIMARY_MODELS_EXPR
      )) || [];
    const targetRow = primaryRows[modelIndex];
    if (!targetRow) {
      return { ok: false, detail: t(locale, 'cdp.model.expiredIdx') };
    }

    if (subOptionLabel) {
      await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: targetRow.cx, y: targetRow.cy });
      await sleep(320);

      const labelJson = JSON.stringify(subOptionLabel.trim().toLowerCase());
      const subClicked = await client.evalValue<boolean>(
        `(() => {
          const menus = Array.from(document.querySelectorAll('[role="menu"]'));
          if (menus.length < 2) return false;
          const sub = menus[menus.length - 1];
          const items = Array.from(sub.querySelectorAll('[role="menuitem"], [role="menuitemradio"]'));
          const hit = items.find((el) => (el.innerText || '').replace(/\\s+/g, ' ').trim().toLowerCase() === ${labelJson});
          if (!hit) return false;
          hit.click();
          return true;
        })()`,
        true
      );
      if (!subClicked) {
        return { ok: false, detail: t(locale, 'cdp.model.noSubOpt', { label: subOptionLabel }) };
      }
    } else {
      const domIdx = targetRow.domIndex;
      const primClicked = await client.evalValue<boolean>(
        `(() => {
          const menu = document.querySelector('[role="menu"]');
          if (!menu) return false;
          const rows = Array.from(menu.querySelectorAll('[role="menuitem"], [role="menuitemradio"]'));
          const hit = rows[${domIdx}];
          if (!hit) return false;
          hit.click();
          return true;
        })()`,
        true
      );
      if (!primClicked) {
        return { ok: false, detail: t(locale, 'cdp.model.clickFail') };
      }
    }

    await sleep(280);
    const stillOpen = await client.evalValue<boolean>(`Boolean(document.querySelector('[role="menu"]'))`);
    if (stillOpen) {
      await client.dispatchKey('Escape', 'Escape', 27).catch(() => undefined);
      await sleep(120);
    }

    const currentModel =
      (await client.evalValue<string>(
        `(document.querySelector('[data-testid="model-selector-trigger"]')?.innerText || '').trim()`
      )) || '';
    return { ok: true, currentModel };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  } finally {
    client.close();
  }
}
