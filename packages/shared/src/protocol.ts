import type { DaemonConfig, DaemonStatusSnapshot } from './types.js';
import type { LocaleSetting } from './i18n/index.js';

export type IdeRpcMethod =
  | 'ide:openConversation'
  | 'ide:openWorkspace'
  | 'ide:sendToConversation'
  | 'ide:interruptAgent'
  | 'ide:acceptAllChanges'
  | 'ide:rejectAllChanges'
  | 'ide:addFileToChat'
  | 'ide:listConversations'
  | 'ide:getConversation'
  | 'ide:createConversation'
  | 'ide:deleteConversation'
  | 'ide:archiveConversation'
  | 'ide:inspectInteraction'
  | 'ide:respondInteraction'
  | 'ide:inspectPendingReview'
  | 'ide:listModels'
  | 'ide:selectModel'
  | 'ide:listSlashCommands'
  | 'ide:sendSlashCommand'
  | 'ide:listSidebarProjects'
  | 'ide:listUndoCheckpoints'
  | 'ide:previewUndoCheckpoint'
  | 'ide:executeUndoCheckpoint';

export interface WindowRegisterMessage {
  type: 'window:register';
  windowId: string;
  workspacePaths: string[];
  lsPort?: number;
  lsCsrfToken?: string;
}

export interface WindowHeartbeatMessage {
  type: 'window:heartbeat';
  windowId: string;
}

export interface ToggleNotifyOnceMessage {
  type: 'state:toggleNotifyOnce';
  value?: boolean;
}

export interface ToggleServicePausedMessage {
  type: 'state:toggleServicePaused';
  value?: boolean;
}

export interface SetLanguageMessage {
  type: 'state:setLanguage';
  language: LocaleSetting;
  ideLanguage?: string;
}

export interface UpdateConfigMessage {
  type: 'config:update';
  patch: Partial<DaemonConfig>;
}

export interface RpcResponseMessage {
  type: 'rpc:response';
  requestId: string;
  ok: boolean;
  data?: unknown;
  error?: string;
}

export type ClientToDaemonMessage =
  | WindowRegisterMessage
  | WindowHeartbeatMessage
  | ToggleNotifyOnceMessage
  | ToggleServicePausedMessage
  | SetLanguageMessage
  | UpdateConfigMessage
  | RpcResponseMessage;

export interface StateSnapshotMessage {
  type: 'state:snapshot';
  status: DaemonStatusSnapshot;
}

export interface RpcRequestMessage {
  type: 'rpc:request';
  requestId: string;
  method: IdeRpcMethod;
  params?: Record<string, unknown>;
}

export type DaemonToClientMessage = StateSnapshotMessage | RpcRequestMessage;
