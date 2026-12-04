import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import {
  buildMentionHtml,
  buildTopicTitle,
  extractLocalImagePaths,
  markdownToTelegramHtml
} from '../dist/formatter.js';
import {
  isPathEqualOrInside,
  toPosixRelativePath
} from '../dist/paths.js';
import {
  discoverEditorWorkspaces,
  extractLatestTurnChanges,
  extractUserRequestText,
  extractWorkspaceVotesFromTranscript,
  inferWorkspaceFromTranscript,
  readTranscriptEvents,
  readTranscriptTurns,
  resolveWorkspaceForProjectName
} from '../dist/transcript.js';

test('markdownToTelegramHtml preserves code blocks, escapes HTML, and neutralizes file:// links', () => {
  const md = [
    '# Title',
    '',
    'Hello **world** with `const x = a < b && c > d` and [web](https://example.com) plus [local.ts](file:///tmp/local.ts).',
    '',
    '> Quote with <script>alert(1)</script>',
    '',
    '```ts',
    'const s = "**not bold** & <tag>";',
    '```'
  ].join('\n');

  const html = markdownToTelegramHtml(md);
  assert.match(html, /<b>Title<\/b>/);
  assert.match(html, /<b>world<\/b>/);
  assert.match(html, /<code>const x = a &lt; b &amp;&amp; c &gt; d<\/code>/);
  assert.match(html, /<a href="https:\/\/example\.com">web<\/a>/);
  assert.match(html, /<code>local\.ts<\/code>/);
  assert.doesNotMatch(html, /href="file:\/\//);
  assert.match(html, /<blockquote>Quote with &lt;script&gt;alert\(1\)&lt;\/script&gt;<\/blockquote>/);
  assert.match(html, /<pre><code class="language-ts">const s = "\*\*not bold\*\* &amp; &lt;tag&gt;";<\/code><\/pre>/);
});

test('markdownToTelegramHtml converts narrow tables to aligned monospace and wide tables to mobile cards', () => {
  const narrowMd = [
    '| OS | Status |',
    '| :--- | :---: |',
    '| Linux | OK |',
    '| Win | Wait |'
  ].join('\n');
  const narrowHtml = markdownToTelegramHtml(narrowMd);
  assert.match(narrowHtml, /<pre><code>OS\s+\| Status/);
  assert.match(narrowHtml, /Linux \| OK/);

  const wideMd = [
    '| Repo 名稱 | 縮寫 | 亮點 |',
    '| :--- | :---: | :--- |',
    '| **`antigravity-telegram-remote`** | `Agy-TGR` | 跟現有專案結構與 VSIX 套件名完全一致，搜尋命中率最高 |'
  ].join('\n');
  const wideHtml = markdownToTelegramHtml(wideMd);
  assert.match(wideHtml, /▸ <b><code>antigravity-telegram-remote<\/code><\/b>/);
  assert.match(wideHtml, /• 縮寫：<code>Agy-TGR<\/code>/);
  assert.match(wideHtml, /• 亮點：跟現有專案結構與 VSIX 套件名完全一致/);
  assert.doesNotMatch(wideHtml, /\| :--- \|/);
});

test('buildMentionHtml and buildTopicTitle format properly', () => {
  assert.equal(buildMentionHtml('@johnny', '123'), '@johnny');
  assert.equal(buildMentionHtml('', '123456'), '<a href="tg://user?id=123456">🔔 提醒</a>');
  assert.equal(buildTopicTitle('ACTIVE', 'MyProj', 'Fix Bug'), '💬 [MyProj] Fix Bug');
  assert.equal(buildTopicTitle('IDLE', 'MyProj', 'Fix Bug'), '💤 [MyProj] Fix Bug');
  assert.ok(buildTopicTitle('ACTIVE', 'P', 'x'.repeat(200)).length <= 124);
});

test('extractUserRequestText and readTranscriptEvents parse JSONL incrementally', () => {
  const rawUser = '<USER_REQUEST>\n幫我修好測試\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\ntime\n</ADDITIONAL_METADATA>';
  assert.equal(extractUserRequestText(rawUser), '幫我修好測試');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tg-transcript-'));
  const filePath = path.join(tmpDir, 'transcript_full.jsonl');

  try {
    const lines = [
      JSON.stringify({
        step_index: 0,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        status: 'DONE',
        created_at: '2026-11-29T10:00:00Z',
        content: rawUser
      }),
      JSON.stringify({
        step_index: 1,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        status: 'DONE',
        created_at: '2026-11-29T10:00:02Z',
        tool_calls: [{ name: 'run_command', args: { toolSummary: '"Run unit tests"' } }]
      }),
      JSON.stringify({
        step_index: 2,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        status: 'DONE',
        created_at: '2026-11-29T10:00:05Z',
        content: '已經修好了！全部測試通過。'
      })
    ];
    fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');

    const full = readTranscriptEvents('fake-id', 0, filePath);
    assert.equal(full.totalLines, 3);
    assert.equal(full.events.length, 3);
    assert.equal(full.events[0].kind, 'user');
    assert.equal(full.events[1].kind, 'tool_activity');
    assert.equal(full.events[2].kind, 'assistant_reply');
    assert.equal(full.events[2].hasToolCalls, false);
    assert.equal(full.events[2].text, '已經修好了！全部測試通過。');

    const incremental = readTranscriptEvents('fake-id', 2, filePath);
    assert.equal(incremental.events.length, 1);
    assert.equal(incremental.events[0].kind, 'assistant_reply');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('extractLatestTurnChanges captures only latest turn edits and ignores earlier turns', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tg-turn-diff-'));
  const filePath = path.join(tmpDir, 'transcript_full.jsonl');

  try {
    const lines = [
      // Turn 1 (should be ignored!)
      JSON.stringify({
        step_index: 0,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        content: '<USER_REQUEST>\nOld turn\n</USER_REQUEST>'
      }),
      JSON.stringify({
        step_index: 1,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        tool_calls: [
          {
            name: 'write_file',
            args: { Path: '/proj/old-file.ts', Content: 'old content' }
          }
        ]
      }),
      // Turn 2 (latest turn — MUST be captured!)
      JSON.stringify({
        step_index: 2,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        content: '<USER_REQUEST>\nModify app.ts and add hello.txt\n</USER_REQUEST>'
      }),
      JSON.stringify({
        step_index: 3,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        tool_calls: [
          {
            name: 'edit_file',
            args: {
              Path: '/proj/src/app.ts',
              Target: 'const a = 1;\nconst b = 2;\nconst c = 3;',
              Replacement: 'const a = 1;\nconst b = 20;\nconst d = 4;\nconst c = 3;'
            }
          },
          {
            name: 'write_file',
            args: {
              Path: '/proj/hello.txt',
              Content: 'line1\nline2\n'
            }
          }
        ]
      })
    ];
    fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');

    const summary = extractLatestTurnChanges('fake-id', '/proj', filePath);
    assert.equal(summary.turnLine, 2);
    assert.equal(summary.files.length, 2);
    assert.equal(summary.files[0].displayPath, 'src/app.ts');
    assert.equal(summary.files[0].kind, 'edit');
    assert.equal(summary.files[0].addedLines, 2);
    assert.equal(summary.files[0].removedLines, 1);

    assert.equal(summary.files[1].displayPath, 'hello.txt');
    assert.equal(summary.files[1].kind, 'write');
    assert.equal(summary.files[1].addedLines, 2);
    assert.equal(summary.totalAdded, 4);
    assert.equal(summary.totalRemoved, 1);
    assert.match(summary.cleanDiff, /\[src\/app\.ts\]/);
    assert.match(summary.cleanDiff, /-const b = 2;/);
    assert.match(summary.cleanDiff, /\+const b = 20;/);
    assert.doesNotMatch(summary.cleanDiff, /--- \/dev\/null/);
    assert.doesNotMatch(summary.cleanDiff, /\+\n?$/);
    assert.doesNotMatch(summary.unifiedDiff, /old-file\.ts/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('readTranscriptTurns groups multi-step User + Agent exchanges into clean turns', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tg-turns-'));
  const filePath = path.join(tmpDir, 'transcript_full.jsonl');

  try {
    const lines = [
      JSON.stringify({
        step_index: 0,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        content: '<USER_REQUEST>\n第一題\n</USER_REQUEST>'
      }),
      JSON.stringify({
        step_index: 1,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        content: '正在檢查中...',
        tool_calls: [{ name: 'read_file', args: { Path: '/tmp/a.ts' } }]
      }),
      JSON.stringify({
        step_index: 2,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        content: '第一題完成！'
      }),
      JSON.stringify({
        step_index: 3,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        content: '<USER_REQUEST>\n第二題\n</USER_REQUEST>'
      }),
      JSON.stringify({
        step_index: 4,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        content: '第二題完成！'
      })
    ];
    fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');

    const full = readTranscriptTurns('fake-id', 0, filePath);
    assert.equal(full.turns.length, 2);
    assert.equal(full.turns[0].userText, '第一題');
    assert.equal(full.turns[0].assistantText, '第一題完成！');
    assert.equal(full.turns[1].userText, '第二題');
    assert.equal(full.turns[1].assistantText, '第二題完成！');

    const incremental = readTranscriptTurns('fake-id', 3, filePath);
    assert.equal(incremental.turns.length, 1);
    assert.equal(incremental.turns[0].userText, '第二題');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('inferWorkspaceFromTranscript ignores prose cross-project mentions and respects Active Document & Makefile roots', () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tg-fakehome-'));
  const realProj = path.join(fakeHome, '02_grad', '01_research', 'parsec-bench');
  const otherProj = path.join(fakeHome, '03_Other_Project', 'other-open-workspace');
  fs.mkdirSync(realProj, { recursive: true });
  fs.mkdirSync(otherProj, { recursive: true });
  fs.writeFileSync(path.join(realProj, 'Makefile'), 'all:\n\techo ok\n', 'utf8');
  fs.writeFileSync(path.join(realProj, 'main.c'), 'int main() { return 0; }\n', 'utf8');

  const transcriptFile = path.join(fakeHome, 'transcript_full.jsonl');
  try {
    const lines = [
      JSON.stringify({
        step_index: 0,
        source: 'USER_EXPLICIT',
        type: 'USER_INPUT',
        content: `<USER_REQUEST>\nCompare with ${otherProj}/README.md\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nActive Document: ${path.join(realProj, 'main.c')} (C)\n</ADDITIONAL_METADATA>`
      }),
      JSON.stringify({
        step_index: 1,
        source: 'MODEL',
        type: 'PLANNER_RESPONSE',
        tool_calls: [{ name: 'read_file', args: { Path: path.join(realProj, 'Makefile') } }]
      })
    ];
    fs.writeFileSync(transcriptFile, lines.join('\n') + '\n', 'utf8');

    const votes = extractWorkspaceVotesFromTranscript('fake-id', [otherProj], transcriptFile, fakeHome);
    assert.equal(votes.get(otherProj) ?? 0, 0);
    assert.ok((votes.get(realProj) ?? 0) >= 11);

    const inferred = inferWorkspaceFromTranscript('fake-id', [otherProj], transcriptFile, fakeHome);
    assert.equal(inferred?.workspacePath, realProj);
    assert.equal(inferred?.projectName, 'parsec-bench');
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});

test('discoverEditorWorkspaces resolves exact parent workspace over nested git submodules and parent repos', () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tg-storage-'));
  const fakeCfg = path.join(fakeHome, '.config');
  const codeStorageDir = path.join(fakeCfg, 'Code', 'User', 'globalStorage');
  const finalProj = path.join(fakeHome, '02_grad', 'S1_virtualization', 'Final_Porject');
  const nestedSubRepo = path.join(finalProj, 'eNetSTL');
  const researchParent = path.join(fakeHome, '02_grad', '01_research');
  const fdpSwap = path.join(researchParent, '05_FDP-Swap');

  fs.mkdirSync(codeStorageDir, { recursive: true });
  fs.mkdirSync(path.join(nestedSubRepo, '.git'), { recursive: true });
  fs.mkdirSync(path.join(researchParent, '.git'), { recursive: true });
  fs.mkdirSync(fdpSwap, { recursive: true });
  fs.writeFileSync(path.join(nestedSubRepo, 'main.c'), 'int main(){}\n', 'utf8');
  fs.writeFileSync(path.join(fdpSwap, 'notes.md'), '# FDP\n', 'utf8');

  fs.writeFileSync(
    path.join(codeStorageDir, 'storage.json'),
    JSON.stringify({
      profileAssociations: {
        workspaces: {
          [pathToFileURL(finalProj).href]: '__default__profile__',
          [pathToFileURL(fdpSwap).href]: '__default__profile__'
        }
      }
    }),
    'utf8'
  );

  try {
    const discovered = discoverEditorWorkspaces([fakeCfg]);
    assert.ok(discovered.includes(finalProj));
    assert.ok(discovered.includes(fdpSwap));

    // Nested submodule file under Final_Porject/eNetSTL should resolve to Final_Porject, NOT eNetSTL!
    const t1 = path.join(fakeHome, 't1.jsonl');
    fs.writeFileSync(
      t1,
      JSON.stringify({
        type: 'USER_INPUT',
        source: 'USER_EXPLICIT',
        content: `<ADDITIONAL_METADATA>\nActive Document: ${path.join(nestedSubRepo, 'main.c')}\n</ADDITIONAL_METADATA>`
      }) + '\n',
      'utf8'
    );
    const res1 = inferWorkspaceFromTranscript('fake-1', discovered, t1, fakeHome);
    assert.equal(res1?.workspacePath, finalProj);
    assert.equal(res1?.projectName, 'Final_Porject');

    // Subfolder workspace 05_FDP-Swap inside git parent 01_research should resolve to 05_FDP-Swap!
    const t2 = path.join(fakeHome, 't2.jsonl');
    fs.writeFileSync(
      t2,
      JSON.stringify({
        type: 'USER_INPUT',
        source: 'USER_EXPLICIT',
        content: `<ADDITIONAL_METADATA>\nActive Document: ${path.join(fdpSwap, 'notes.md')}\n</ADDITIONAL_METADATA>`
      }) + '\n',
      'utf8'
    );
    const res2 = inferWorkspaceFromTranscript('fake-2', discovered, t2, fakeHome);
    assert.equal(res2?.workspacePath, fdpSwap);
    assert.equal(res2?.projectName, '05_FDP-Swap');
  } finally {
    fs.rmSync(fakeHome, { recursive: true, force: true });
  }
});

test('resolveWorkspaceForProjectName maps authoritative sidebar project names without parent hijacking', () => {
  const known = [
    '/home/user/02_grad/01_research',
    '/home/user/02_grad/01_research/05_FDP-Swap',
    '/home/user/02_grad/S1_virtualization/Final_Porject',
    '/home/user/work/app',
    '/home/user/personal/app'
  ];

  // Exact unique match resolves immediately without needing transcript votes
  assert.equal(
    resolveWorkspaceForProjectName('05_FDP-Swap', known),
    '/home/user/02_grad/01_research/05_FDP-Swap'
  );
  assert.equal(
    resolveWorkspaceForProjectName('Final_Porject', known),
    '/home/user/02_grad/S1_virtualization/Final_Porject'
  );

  // Tie-breaking when two workspaces share the same basename
  const votes = new Map([
    ['/home/user/work/app', 4],
    ['/home/user/personal/app', 20]
  ]);
  assert.equal(resolveWorkspaceForProjectName('app', known, votes), '/home/user/personal/app');

  // Unknown project name never gets hijacked by an unrelated parent workspace in transcript votes
  const unrelatedVotes = new Map([['/home/user/02_grad/01_research', 50]]);
  assert.equal(resolveWorkspaceForProjectName('BrandNewProject', known, unrelatedVotes), undefined);
});

test('cross-platform path helpers handle Windows backslashes, drive casing, and POSIX paths', () => {
  assert.equal(isPathEqualOrInside('D:\\Work\\App\\src\\index.ts', 'd:\\work\\app'), true);
  assert.equal(isPathEqualOrInside('D:/Work/App/src/index.ts', 'D:\\Work\\App\\'), true);
  assert.equal(isPathEqualOrInside('D:\\Work\\App2\\src\\index.ts', 'D:\\Work\\App'), false);
  assert.equal(isPathEqualOrInside('/home/user/app/src/a.ts', '/home/user/app'), true);
  assert.equal(isPathEqualOrInside('/home/user/app2/src/a.ts', '/home/user/app'), false);

  assert.equal(toPosixRelativePath('d:\\Work\\App', 'D:\\Work\\App\\src\\App.ts'), 'src/App.ts');
  assert.equal(toPosixRelativePath('/proj', '/proj/src/app.ts'), 'src/app.ts');
  assert.equal(toPosixRelativePath('/proj', '/other/app.ts'), null);
});

test('extractLocalImagePaths resolves native paths and file:// URIs across platforms', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tg-img-'));
  const imgA = path.join(tmpDir, 'preview.png');
  const imgB = path.join(tmpDir, 'chart.jpg');
  fs.writeFileSync(imgA, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]));
  fs.writeFileSync(imgB, Buffer.from([0xff, 0xd8, 0xff, 0xe0]));

  try {
    const md = [
      `![a](${imgA})`,
      `![b](${pathToFileURL(imgB).href})`,
      '![missing](/does/not/exist.png)'
    ].join('\n');

    const extracted = extractLocalImagePaths(md);
    assert.equal(extracted.length, 2);
    assert.ok(extracted.some((p) => isPathEqualOrInside(p, imgA)));
    assert.ok(extracted.some((p) => isPathEqualOrInside(p, imgB)));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
