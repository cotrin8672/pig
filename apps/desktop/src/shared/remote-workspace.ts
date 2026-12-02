import type { Snapshot } from "./rpc-schema";
import type { WireTranscript } from "./transcript-wire";

/** Opaque identifiers from the paired host, never local working directories. */
export interface RemoteProject {
  id: string;
  name: string;
  /** Full path on the remote PC; absent from older peers. */
  path?: string;
}
export interface RemoteChatItem {
  chat: string;
  title: string;
}
/** The host's own chat snapshot, minus extension UI, accounts and model catalogs. */
export type RemoteSnapshot = Omit<
  Snapshot,
  | "sessionUI"
  | "modelCatalog"
  | "sessionAccounts"
  | "accountSwitchAllowed"
  | "accountId"
  | "configError"
>;
export interface RemoteRead {
  /** Replacement capability after idle suspension; never retarget an old send. */
  view?: string;
  /** Absent when `seq` already matched the host's snapshot. */
  snapshot?: RemoteSnapshot;
  waitingForHost: boolean;
}
export type RemoteQuery =
  | { op: "projects" }
  | { op: "folders"; parent?: string }
  | { op: "addFolder"; folder: string }
  | { op: "list"; project: string; offset: number }
  | { op: "new"; project: string }
  | { op: "open"; chat: string }
  | { op: "read"; view: string; seq?: number }
  | { op: "history"; view: string; before: string; revision: string }
  | { op: "image"; view: string; href: string }
  | { op: "send"; view: string; id: string; text: string }
  | { op: "receipt"; view: string; id: string };

export interface RemoteResults {
  projects: RemoteProject[];
  folders: RemoteProject[];
  addFolder: RemoteProject;
  list: { total: number; chats: RemoteChatItem[] };
  open: { view: string; chat: string; snapshot: RemoteSnapshot };
  new: { view: string; chat: string; snapshot: RemoteSnapshot };
  read: RemoteRead;
  history: WireTranscript;
  image: string | null;
  send: { disposition: string };
  receipt: { state: string };
}
