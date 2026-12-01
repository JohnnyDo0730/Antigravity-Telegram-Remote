import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DaemonLogger } from '../dist/logger.js';
import { resolveDaemonPaths } from '../dist/paths.js';
import { StateManager } from '../dist/state.js';
import { SyncWatcher } from '../dist/sync-watcher.js';

test('DaemonLogger rotates daemon.log to .1 when exceeding maxBytes and redacts secrets', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-logger-test-'));
  try {
    const logPath = path.join(tmpDir, 'daemon.log');
    const logger = new DaemonLogger(logPath, false, 1024);

    for (let i = 0; i < 20; i++) {
      logger.info(`entry-${i}`, {
        payload: 'x'.repeat(80),
        telegramBotToken: '123456:SUPER_SECRET_TOKEN'
      });
    }

    assert.equal(fs.existsSync(logPath), true);
    assert.equal(fs.existsSync(`${logPath}.1`), true);

    const activeContent = fs.readFileSync(logPath, 'utf8');
    const backupContent = fs.readFileSync(`${logPath}.1`, 'utf8');
    assert.ok(Buffer.byteLength(activeContent, 'utf8') <= 1024, 'active log should stay within maxBytes');
    assert.ok(backupContent.length > 0, 'rotated .1 backup should contain earlier entries');
    assert.equal(activeContent.includes('SUPER_SECRET_TOKEN'), false);
    assert.equal(backupContent.includes('SUPER_SECRET_TOKEN'), false);
    assert.ok(activeContent.includes('<redacted>') || backupContent.includes('<redacted>'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('SyncWatcher stays asleep when all topics are IDLE and wakes on-demand for ACTIVE or Notify-Once', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-syncwatcher-test-'));
  try {
    const paths = resolveDaemonPaths(tmpDir);
    const state = new StateManager(paths);
    const logger = new DaemonLogger(paths.logPath, false);
    let botRunning = true;

    const fakeBot = {
      isRunning: () => botRunning
    };

    const watcher = new SyncWatcher({
      state,
      bot: fakeBot,
      logger,
      onStateChanged: () => undefined,
      pollIntervalMs: 60_000
    });

    // 1. No topics, no Notify-Once -> start() stays asleep (zero timer wakeups)
    watcher.start();
    assert.equal(watcher.isPolling(), false);

    // 2. Add an IDLE topic -> still asleep
    state.upsertTopic({
      topicId: 101,
      conversationId: 'conv-idle-1',
      projectName: 'demo',
      title: 'Idle chat',
      state: 'IDLE',
      notifyOnce: false,
      updatedAt: new Date().toISOString()
    });
    watcher.syncSchedule();
    assert.equal(watcher.isPolling(), false);

    // 3. Activate topic -> wakes up immediately
    state.activateTopic(101);
    watcher.syncSchedule();
    assert.equal(watcher.isPolling(), true);

    // 4. Pause remote service -> stops polling immediately
    state.toggleServicePaused(true);
    watcher.syncSchedule();
    assert.equal(watcher.isPolling(), false);

    // 5. Resume remote service while topic is ACTIVE -> resumes polling
    state.toggleServicePaused(false);
    watcher.syncSchedule();
    assert.equal(watcher.isPolling(), true);

    // 6. Deactivate topic back to IDLE -> returns to sleep
    state.deactivateTopic(101);
    watcher.syncSchedule();
    assert.equal(watcher.isPolling(), false);

    // 7. Arm global Notify-Once while all topics are IDLE -> wakes up
    state.toggleGlobalNotifyOnce(true);
    watcher.syncSchedule();
    assert.equal(watcher.isPolling(), true);

    // 8. Bot stops -> sleeps
    botRunning = false;
    watcher.syncSchedule();
    assert.equal(watcher.isPolling(), false);

    // 9. Explicit stop() keeps watcher stopped
    botRunning = true;
    watcher.stop();
    watcher.syncSchedule();
    assert.equal(watcher.isPolling(), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
