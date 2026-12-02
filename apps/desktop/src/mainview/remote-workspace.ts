import type {
  RemoteQuery,
  RemoteResults,
  RemoteSnapshot,
} from "../shared/remote-workspace";
import { hydrateChatSnapshot, newerSnapshot } from "./chat-snapshot";
import { navigate } from "./navigation";
import { rpc } from "./rpc";
import { type RemoteChat, useStore } from "./store";
import { remoteListKey } from "./ui-selectors";

export async function remote<Q extends RemoteQuery>(
  id: string,
  query: Q,
): Promise<RemoteResults[Q["op"]]> {
  const result = (await rpc.request.remoteWorkspace({
    id,
    query,
  })) as RemoteResults[Q["op"]];
  // Lists are shown from this cache at once and refreshed in the background.
  if (query.op === "projects" || query.op === "folders") {
    const key = remoteListKey(
      id,
      query.op,
      query.op === "folders" ? query.parent : undefined,
    );
    useStore.setState((s) => ({
      remoteLists: {
        ...s.remoteLists,
        [key]: result as RemoteResults["projects"],
      },
    }));
  }
  return result;
}
export const refreshRemoteSidebar = () =>
  window.dispatchEvent(new Event("remote-sidebar-changed"));

export const remoteDraftKey = (host: string, chat: string) =>
  `pig.remote.draft:${host}:${chat}`;

/** Remote chats share `snapshots` and panes; IDs never collide with local ones. */
export const remoteSessionId = (host: string, chat: string) =>
  `remote:${host}:${chat}`;

/** Stores a host's snapshot under its local ID. The paired PC is trusted to
 * pair, not to send well-formed UI state. */
function receive(id: string, incoming: RemoteSnapshot) {
  const chat = useStore.getState().remoteChats[id];
  if (
    !chat ||
    !incoming?.address ||
    !incoming.info ||
    !Array.isArray(incoming.transcript?.records) ||
    typeof incoming.transcript.tools !== "object"
  )
    throw new Error("Invalid remote snapshot");
  const next = hydrateChatSnapshot({
    ...incoming,
    info: { ...incoming.info, id },
    // A restarted host has a new runtime ID: replace, never lose to, the old snapshot.
    address: {
      hostId: `remote:${chat.host}:${incoming.address.hostId}`,
      sessionId: id,
      epoch: incoming.address.epoch,
    },
  });
  useStore.setState((s) => {
    const current = s.snapshots[id];
    const merged =
      current?.address.hostId === next.address.hostId
        ? newerSnapshot(current, next)
        : next;
    return merged === current
      ? s
      : { snapshots: { ...s.snapshots, [id]: merged } };
  });
}
function patch(id: string, value: Partial<RemoteChat>) {
  useStore.setState((s) =>
    s.remoteChats[id]
      ? {
          remoteChats: {
            ...s.remoteChats,
            [id]: { ...s.remoteChats[id], ...value },
          },
        }
      : s,
  );
}

/** Shows a remote chat in the active pane, like a local one. */
export function showRemoteChat(chat: RemoteChat, snapshot?: RemoteSnapshot) {
  const id = remoteSessionId(chat.host, chat.chat);
  useStore.setState((s) => ({
    remoteChats: { ...s.remoteChats, [id]: { ...s.remoteChats[id], ...chat } },
  }));
  if (snapshot) receive(id, snapshot);
  navigate("chat", id);
  return id;
}

export function remoteHistory(
  id: string,
  cursor: { before: string; revision: string },
) {
  const chat = useStore.getState().remoteChats[id];
  return (
    chat && remote(chat.host, { op: "history", view: chat.view, ...cursor })
  );
}

const wakers = new Map<string, () => void>();
/** Reads a remote chat now instead of at its next poll. */
export const refreshRemoteChat = (id: string) => wakers.get(id)?.();
const shown = (id: string) =>
  Object.values(useStore.getState().panes).some(
    (pane) => pane.sessionId === id,
  );
async function poll(id: string) {
  let reopened = false;
  while (shown(id)) {
    const chat = useStore.getState().remoteChats[id];
    if (!chat) return;
    let delay = 5000;
    try {
      const next = await remote(chat.host, {
        op: "read",
        view: chat.view,
        seq: useStore.getState().snapshots[id]?.snapshotSeq,
      });
      if (next.snapshot) receive(id, next.snapshot);
      patch(id, {
        offline: false,
        waitingForHost: next.waitingForHost,
        ...(next.view ? { view: next.view } : {}),
      });
      reopened = false;
      if (useStore.getState().snapshots[id]?.transcript.running) delay = 1500;
    } catch {
      // The view may predate a host restart; reopen it once before going offline.
      if (!reopened) {
        reopened = true;
        try {
          const fresh = await remote(chat.host, {
            op: "open",
            chat: chat.chat,
          });
          receive(id, fresh.snapshot);
          patch(id, { offline: false, view: fresh.view });
          continue;
        } catch {}
      }
      patch(id, { offline: true });
    }
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, delay);
      wakers.set(id, () => {
        clearTimeout(timer);
        resolve();
      });
    });
    wakers.delete(id);
  }
}
/** Polls every remote chat while a pane shows it. */
export function initRemotePolling() {
  const polling = new Set<string>();
  const start = (state: ReturnType<typeof useStore.getState>) => {
    for (const { sessionId: id } of Object.values(state.panes))
      if (id && state.remoteChats[id] && !polling.has(id)) {
        polling.add(id);
        void poll(id).finally(() => polling.delete(id));
      }
  };
  start(useStore.getState());
  return useStore.subscribe((state, previous) => {
    if (
      state.panes !== previous.panes ||
      state.remoteChats !== previous.remoteChats
    )
      start(state);
  });
}
export type RemotePending = { view: string; id: string };
type RemoteDraft = { text?: string; pending?: RemotePending };
export const remoteSendAccepted = new EventTarget();

function parseDraft(value: string | null) {
  try {
    return (JSON.parse(value ?? "{}") as RemoteDraft | null) ?? {};
  } catch {
    return {};
  }
}

export function readRemoteDraft(key: string) {
  try {
    const pending = Object.keys(localStorage).find((entry) =>
      entry.startsWith(`${key}:pending:`),
    );
    return parseDraft(
      (pending && localStorage.getItem(pending)) || sessionStorage.getItem(key),
    );
  } catch {
    return {};
  }
}

export function saveRemoteDraft(
  key: string,
  text: string,
  pending?: RemotePending,
  settled?: string,
) {
  if (pending)
    localStorage.setItem(
      `${key}:pending:${pending.id}`,
      JSON.stringify({ text, pending }),
    );
  else if (settled) localStorage.removeItem(`${key}:pending:${settled}`);
  if (text || pending)
    sessionStorage.setItem(key, JSON.stringify({ text, pending }));
  else sessionStorage.removeItem(key);
}

export function acceptRemoteSend(key: string, id: string) {
  localStorage.removeItem(`${key}:pending:${id}`);
  if (parseDraft(sessionStorage.getItem(key)).pending?.id === id)
    sessionStorage.removeItem(key);
  remoteSendAccepted.dispatchEvent(new CustomEvent(key, { detail: id }));
}
