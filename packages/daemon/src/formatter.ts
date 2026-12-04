import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TELEGRAM_SAFE_HTML_LIMIT = 3800;

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(text: string): string {
  return escapeHtml(text).replace(/"/g, '&quot;');
}

function displayWidth(text: string): number {
  let w = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    const isWide =
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x2e80 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe10 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      code >= 0x1f300;
    w += isWide ? 2 : 1;
  }
  return w;
}

function padDisplayEnd(text: string, targetWidth: number): string {
  const diff = targetWidth - displayWidth(text);
  return diff > 0 ? text + ' '.repeat(diff) : text;
}

function splitMarkdownTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  // Respect escaped pipes (\|) inside cells
  const cells: string[] = [];
  let cur = '';
  let escaped = false;
  for (const ch of trimmed) {
    if (escaped) {
      cur += ch === '|' ? '|' : `\\${ch}`;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '|') {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitMarkdownTableRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{3,}:?$/.test(c.trim()));
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
}

function convertMarkdownTables(text: string, restorePlaceholders: (s: string) => string): string {
  const lines = text.split('\n');
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const headerLine = lines[i];
    const sepLine = lines[i + 1];

    if (
      sepLine !== undefined &&
      headerLine.includes('|') &&
      isTableSeparatorLine(sepLine)
    ) {
      const headers = splitMarkdownTableRow(headerLine);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().length > 0 && lines[j].includes('|')) {
        if (isTableSeparatorLine(lines[j])) break;
        rows.push(splitMarkdownTableRow(lines[j]));
        j++;
      }

      if (headers.length >= 2 && rows.length > 0) {
        const colCount = headers.length;
        const normRows = rows.map((r) => {
          const padded = [...r];
          while (padded.length < colCount) padded.push('');
          return padded.slice(0, colCount);
        });

        // Resolve placeholders to check plain display width & presence of links
        const resolvedHeaders = headers.map((h) => restorePlaceholders(h));
        const resolvedRows = normRows.map((r) => r.map((c) => restorePlaceholders(c)));
        const hasLinksOrBr = resolvedRows.some((r) =>
          r.some((c) => /<a\s|&lt;br\s*\/?&gt;/i.test(c))
        );

        const plainHeaders = resolvedHeaders.map((h) => stripHtmlTags(h).trim());
        const plainRows = resolvedRows.map((r) => r.map((c) => stripHtmlTags(c).trim()));
        const colWidths = plainHeaders.map((h, ci) =>
          Math.max(displayWidth(h), ...plainRows.map((r) => displayWidth(r[ci] || '')))
        );
        const totalTableWidth = colWidths.reduce((a, b) => a + b, 0) + (colCount - 1) * 3;

        if (!hasLinksOrBr && colCount <= 3 && totalTableWidth <= 36) {
          // Compact narrow table -> crisp aligned monospace table
          const headerRowStr = plainHeaders.map((h, ci) => padDisplayEnd(h, colWidths[ci])).join(' | ');
          const dividerStr = colWidths.map((w) => '─'.repeat(Math.max(2, w))).join('─┼─');
          const bodyStrs = plainRows.map((r) =>
            r.map((c, ci) => padDisplayEnd(c, colWidths[ci])).join(' | ')
          );
          out.push(`<pre><code>${escapeHtml([headerRowStr, dividerStr, ...bodyStrs].join('\n'))}</code></pre>`);
        } else {
          // Wide / descriptive table -> mobile-friendly structured cards preserving HTML formatting
          const cards = resolvedRows.map((row) => {
            const titleCell = (row[0] || '').replace(/&lt;br\s*\/?&gt;/gi, ' ').trim();
            const titlePlain = stripHtmlTags(titleCell);
            const titleLine = titleCell.includes('<b>') ? `▸ ${titleCell}` : `▸ <b>${titleCell || titlePlain}</b>`;
            const detailLines: string[] = [];
            for (let ci = 1; ci < colCount; ci++) {
              const val = (row[ci] || '').replace(/&lt;br\s*\/?&gt;/gi, '\n  ').trim();
              if (!val) continue;
              const colLabel = stripHtmlTags(resolvedHeaders[ci] || '').trim();
              detailLines.push(colLabel ? `  • ${escapeHtml(colLabel)}：${val}` : `  • ${val}`);
            }
            return [titleLine, ...detailLines].join('\n');
          });
          out.push(cards.join('\n\n'));
        }

        i = j;
        continue;
      }
    }

    out.push(headerLine);
    i++;
  }

  return out.join('\n');
}

/**
 * Converts standard LLM Markdown to Telegram-safe HTML.
 * - Preserves fenced code blocks and inline code cleanly
 * - Converts GFM Markdown tables into compact monospace tables or mobile-friendly structured cards
 * - Converts http(s) links to <a>, and file:// links to <code> (Telegram rejects file:// hrefs)
 * - Escapes all raw HTML characters to avoid Telegram 400 parse errors
 */
export function markdownToTelegramHtml(markdown: string): string {
  const placeholders: string[] = [];
  const hold = (html: string): string => {
    const idx = placeholders.length;
    placeholders.push(html);
    return `\u0000TGPH_${idx}\u0000`;
  };

  let text = markdown.replace(/\r\n/g, '\n');

  // 1. Extract fenced code blocks ```lang\n...\n```
  text = text.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_m, lang: string, code: string) => {
    const cleanCode = escapeHtml(code.replace(/\n$/, ''));
    const langAttr = lang ? ` class="language-${escapeAttr(lang)}"` : '';
    return hold(`<pre><code${langAttr}>${cleanCode}</code></pre>`);
  });

  // 2. Extract inline code (double-backtick ``...`` first, then single-backtick `...`)
  text = text.replace(/``([^\n]+?)``/g, (_m, code: string) => {
    return hold(`<code>${escapeHtml(code.trim())}</code>`);
  });
  text = text.replace(/`([^`\n]+)`/g, (_m, code: string) => {
    return hold(`<code>${escapeHtml(code)}</code>`);
  });

  // 3. Escape raw HTML in remaining prose
  text = escapeHtml(text);

  // 4. Markdown links [label](url)
  text = text.replace(/!?\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => {
    if (/^https?:\/\//i.test(url)) {
      return hold(`<a href="${escapeAttr(url)}">${label}</a>`);
    }
    return hold(`<code>${label}</code>`);
  });

  // 5. Headings (# .. ######) -> bold line
  text = text.replace(/^#{1,6}\s+(.+)$/gm, '<b>$1</b>');

  // 6. Horizontal rules -> subtle divider
  text = text.replace(/^(?:-{3,}|\*{3,}|_{3,})$/gm, '──────────');

  // 7. Blockquotes (&gt; ...)
  text = text.replace(/(?:^&gt;\s?.*(?:\n|$))+/gm, (block) => {
    const inner = block
      .trimEnd()
      .split('\n')
      .map((line) => line.replace(/^&gt;\s?/, ''))
      .join('\n');
    return `<blockquote>${inner}</blockquote>\n`;
  });

  // 8. Bold (**text**) & Strikethrough (~~text~~) & Italic (*text*)
  text = text.replace(/\*\*([^\n]+?)\*\*/g, '<b>$1</b>');
  text = text.replace(/~~([^~\n]+?)~~/g, '<s>$1</s>');
  text = text.replace(/(^|[\s(（【「])\*([^*\n]+?)\*(?=[\s.,!?;:）)】」]|$)/g, '$1<i>$2</i>');

  const restorePlaceholders = (s: string): string =>
    s.replace(/\u0000TGPH_(\d+)\u0000/g, (_m, idxStr: string) => placeholders[Number(idxStr)] ?? '');

  // 9. Convert GFM Markdown tables (Telegram HTML does not support <table>)
  text = convertMarkdownTables(text, restorePlaceholders);

  // 10. Restore remaining placeholders
  text = restorePlaceholders(text);

  return text.trim();
}

export function buildMentionHtml(username?: string, userId?: string, fallbackLabel = '🔔 提醒'): string {
  const cleanUser = (username || '').trim().replace(/^@/, '');
  if (cleanUser) {
    return `@${escapeHtml(cleanUser)}`;
  }
  const cleanId = (userId || '').trim();
  if (/^\d+$/.test(cleanId)) {
    return `<a href="tg://user?id=${cleanId}">${escapeHtml(fallbackLabel)}</a>`;
  }
  return '🔔';
}

export function extractLocalImagePaths(markdown: string): string[] {
  const found = new Set<string>();
  const exts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

  // Match ![alt](/path/to/img.png), ![alt](C:\path\img.png), or (file:///path/to/img.png)
  const regex = /\(((?:file:\/\/[^\s)>]+)|(?:(?:\/|[A-Za-z]:[\\/])[^)\s>]+))\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    const token = match[1].replace(/#.*$/, '');
    let rawPath: string;
    try {
      if (/^file:\/\//i.test(token)) {
        rawPath = fileURLToPath(token);
      } else {
        rawPath = decodeURIComponent(token);
      }
    } catch {
      continue;
    }

    const ext = path.extname(rawPath).toLowerCase();
    if (!exts.has(ext)) continue;
    try {
      const stat = fs.statSync(rawPath);
      if (stat.isFile() && stat.size > 0 && stat.size <= 10 * 1024 * 1024) {
        found.add(rawPath);
      }
    } catch {
      // Ignore missing files
    }
  }

  return Array.from(found);
}

export function buildTopicTitle(state: 'ACTIVE' | 'IDLE', projectName: string, chatTitle: string): string {
  const prefix = state === 'ACTIVE' ? '💬' : '💤';
  const cleanProj = (projectName || 'Workspace').trim();
  const cleanTitle = (chatTitle || 'Conversation').trim();
  // Telegram forum topic title limit is 128 chars
  const full = `${prefix} [${cleanProj}] ${cleanTitle}`;
  return full.length > 124 ? full.slice(0, 121) + '...' : full;
}
