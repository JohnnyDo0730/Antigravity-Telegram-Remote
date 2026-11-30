import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DAEMON_BUNDLE = path.join(ROOT_DIR, 'packages', 'extension', 'dist', 'daemon.js');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForFile(filePath, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf8').trim();
      if (content) return JSON.parse(content);
    }
    await sleep(50);
  }
  throw new Error(`Timed out waiting for ${filePath}`);
}

function connectWindow(port, token, windowId, workspacePaths) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${encodeURIComponent(token)}`);
    const snapshots = [];
    const rpcCalls = [];

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString('utf8'));
      if (msg.type === 'state:snapshot') {
        snapshots.push(msg.status);
      } else if (msg.type === 'rpc:request') {
        rpcCalls.push(msg);
        ws.send(
          JSON.stringify({
            type: 'rpc:response',
            requestId: msg.requestId,
            ok: true,
            data: { handledBy: windowId, method: msg.method, params: msg.params }
          })
        );
      }
    });

    ws.once('open', () => {
      ws.send(
        JSON.stringify({
          type: 'window:register',
          windowId,
          workspacePaths
        })
      );
      resolve({ ws, snapshots, rpcCalls });
    });

    ws.once('error', reject);
  });
}

test('Singleton daemon auth, multi-window sync, RPC routing, and ref-counted idle shutdown', async () => {
  assert.ok(fs.existsSync(DAEMON_BUNDLE), `Expected bundled daemon at ${DAEMON_BUNDLE}`);

  const tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-tg-test-'));
  const daemonJsonPath = path.join(tempHome, 'daemon.json');

  const child = spawn(process.execPath, [DAEMON_BUNDLE], {
    env: {
      ...process.env,
      AGY_TG_HOME: tempHome,
      AGY_TG_PORT: '0',
      AGY_TG_IDLE_MS: '600'
    },
    stdio: 'pipe'
  });

  let exitCode = null;
  const exitPromise = new Promise((resolve) => {
    child.once('exit', (code) => {
      exitCode = code;
      resolve(code);
    });
  });

  try {
    const meta = await waitForFile(daemonJsonPath);
    assert.equal(meta.pid, child.pid);
    assert.ok(meta.port > 0);
    assert.ok(meta.authToken.length >= 32);

    // 1. /health open, /status requires bearer auth
    const healthRes = await fetch(`http://127.0.0.1:${meta.port}/health`);
    assert.equal(healthRes.status, 200);
    const unauthRes = await fetch(`http://127.0.0.1:${meta.port}/status`);
    assert.equal(unauthRes.status, 401);

    // 2. Connect 2 simulated IDE windows
    const win1 = await connectWindow(meta.port, meta.authToken, 'win-1', ['/proj/alpha']);
    const win2 = await connectWindow(meta.port, meta.authToken, 'win-2', ['/proj/beta']);
    await sleep(150);

    const latestWin2 = win2.snapshots.at(-1);
    assert.equal(latestWin2.connectedWindows, 2);
    assert.equal(latestWin2.globalNotifyOnce, false);

    // 3. Toggle Notify-Once from win1 -> broadcast to win2 & persisted
    win1.ws.send(JSON.stringify({ type: 'state:toggleNotifyOnce' }));
    await sleep(150);
    assert.equal(win2.snapshots.at(-1).globalNotifyOnce, true);

    const syncMap = JSON.parse(fs.readFileSync(path.join(tempHome, 'sync_map.json'), 'utf8'));
    assert.equal(syncMap.globalNotifyOnce, true);

    // 4. Route RPC specifically to win-2 by workspacePath
    const rpcRes = await fetch(`http://127.0.0.1:${meta.port}/rpc/window`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${meta.authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        method: 'ide:sendToConversation',
        workspacePath: '/proj/beta',
        params: { conversationId: 'conv-123', prompt: 'hello' }
      })
    });
    assert.equal(rpcRes.status, 200);
    const rpcBody = await rpcRes.json();
    assert.equal(rpcBody.data.handledBy, 'win-2');
    assert.equal(win1.rpcCalls.length, 0);
    assert.equal(win2.rpcCalls.length, 1);

    // 5. Close win1 -> daemon stays alive
    win1.ws.close();
    await sleep(800);
    assert.equal(exitCode, null, 'Daemon should remain alive while win2 is connected');

    // 6. Close win2 -> daemon auto-exits after idleShutdownMs
    win2.ws.close();
    const code = await Promise.race([
      exitPromise,
      sleep(3000).then(() => 'TIMEOUT')
    ]);
    assert.equal(code, 0, 'Daemon should exit cleanly after last IDE window disconnects');
    assert.equal(fs.existsSync(daemonJsonPath), false, 'daemon.json should be cleaned up on exit');
  } finally {
    if (exitCode === null) {
      child.kill('SIGTERM');
    }
    fs.rmSync(tempHome, { recursive: true, force: true });
  }
});
