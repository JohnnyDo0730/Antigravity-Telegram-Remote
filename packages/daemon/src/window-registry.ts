import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import type { WebSocket } from 'ws';
import type {
  ConnectedWindowInfo,
  DaemonToClientMessage,
  IdeRpcMethod,
  RpcResponseMessage,
  WindowRegisterMessage
} from '@agy-tg/shared';
import { isPathEqualOrInside } from './paths.js';

interface WindowEntry {
  windowId: string;
  socket: WebSocket;
  workspacePaths: string[];
  lsPort?: number;
  lsCsrfToken?: string;
  connectedAt: string;
  lastHeartbeatAt: number;
}

interface PendingRpc {
  resolve: (data: unknown) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
  windowId: string;
}

export class WindowRegistry extends EventEmitter {
  private readonly windows = new Map<string, WindowEntry>();
  private readonly pendingRpcs = new Map<string, PendingRpc>();

  register(socket: WebSocket, msg: WindowRegisterMessage): void {
    const existing = this.windows.get(msg.windowId);
    const entry: WindowEntry = {
      windowId: msg.windowId,
      socket,
      workspacePaths: Array.isArray(msg.workspacePaths) ? msg.workspacePaths : [],
      lsPort: msg.lsPort,
      lsCsrfToken: msg.lsCsrfToken,
      connectedAt: existing?.connectedAt ?? new Date().toISOString(),
      lastHeartbeatAt: Date.now()
    };
    this.windows.set(msg.windowId, entry);
    this.emit('changed', this.windows.size);
  }

  heartbeat(windowId: string): void {
    const entry = this.windows.get(windowId);
    if (entry) {
      entry.lastHeartbeatAt = Date.now();
    }
  }

  removeBySocket(socket: WebSocket): string | null {
    for (const [windowId, entry] of this.windows.entries()) {
      if (entry.socket === socket) {
        this.windows.delete(windowId);
        this.rejectPendingForWindow(windowId);
        this.emit('changed', this.windows.size);
        return windowId;
      }
    }
    return null;
  }

  getCount(): number {
    return this.windows.size;
  }

  listInfo(): ConnectedWindowInfo[] {
    return Array.from(this.windows.values()).map((w) => ({
      windowId: w.windowId,
      workspacePaths: w.workspacePaths,
      hasLsCreds: Boolean(w.lsPort && w.lsCsrfToken),
      connectedAt: w.connectedAt
    }));
  }

  getLatestLsCredentials(): { port: number; csrfToken: string } | null {
    for (const entry of this.windows.values()) {
      if (entry.lsPort && entry.lsCsrfToken) {
        return { port: entry.lsPort, csrfToken: entry.lsCsrfToken };
      }
    }
    return null;
  }

  broadcast(message: DaemonToClientMessage): void {
    const payload = JSON.stringify(message);
    for (const entry of this.windows.values()) {
      if (entry.socket.readyState === entry.socket.OPEN) {
        entry.socket.send(payload);
      }
    }
  }

  pickWindow(workspacePath?: string): WindowEntry | null {
    if (workspacePath) {
      for (const entry of this.windows.values()) {
        if (entry.workspacePaths.some((p) => isPathEqualOrInside(workspacePath, p))) {
          return entry;
        }
      }
    }
    const first = this.windows.values().next();
    return first.done ? null : first.value;
  }

  callWindowRpc(
    method: IdeRpcMethod,
    params?: Record<string, unknown>,
    options?: { workspacePath?: string; timeoutMs?: number }
  ): Promise<unknown> {
    const target = this.pickWindow(options?.workspacePath);
    if (!target) {
      return Promise.reject(new Error('No connected Antigravity IDE window available'));
    }

    const requestId = crypto.randomUUID();
    const timeoutMs = options?.timeoutMs ?? 15_000;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRpcs.delete(requestId);
        reject(new Error(`Window RPC "${method}" timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this.pendingRpcs.set(requestId, {
        resolve,
        reject,
        timer,
        windowId: target.windowId
      });

      const req: DaemonToClientMessage = {
        type: 'rpc:request',
        requestId,
        method,
        params
      };
      target.socket.send(JSON.stringify(req));
    });
  }

  handleRpcResponse(msg: RpcResponseMessage): void {
    const pending = this.pendingRpcs.get(msg.requestId);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.pendingRpcs.delete(msg.requestId);
    if (msg.ok) {
      pending.resolve(msg.data);
    } else {
      pending.reject(new Error(msg.error || 'Unknown IDE window RPC error'));
    }
  }

  private rejectPendingForWindow(windowId: string): void {
    for (const [reqId, pending] of this.pendingRpcs.entries()) {
      if (pending.windowId === windowId) {
        clearTimeout(pending.timer);
        this.pendingRpcs.delete(reqId);
        pending.reject(new Error(`IDE window ${windowId} disconnected during RPC`));
      }
    }
  }
}
