import { createHash } from "node:crypto";
import { basename } from "node:path";
import type { SessionInfo, Snapshot } from "../shared/rpc-schema";
import type { SessionAddress } from "../shared/runtime-contract";
import { ownedProcess } from "./owned-process";
import type { SessionHost } from "./session-host";

type Host = Pick<
  SessionHost,
  | "openSession"
  | "cancelOpen"
  | "cancelPrompt"
  | "remoteReceipt"
  | "listSessions"
  | "getSessionHistory"
  | "readSessionSnapshot"
  | "prompt"
  | "getPromptReceipt"
  | "broker"
  | "sessionAddress"
  | "isSuspended"
  | "wakeSession"
>;
const fail = (): never => {
  throw new Error("Invalid remote operation");
};
function string(value: unknown, max: number) {
  if (typeof value !== "string" || !value.length || value.length > max)
    return fail();
  return value;
}
/** Display-only subset: extension UI, accounts and model catalogs stay on this host. */
function shared(snapshot: Snapshot) {
  const {
    sessionUI: _ui,
    modelCatalog: _catalog,
    sessionAccounts: _accounts,
    accountSwitchAllowed: _switch,
    accountId: _account,
    configError: _config,
    ...rest
  } = snapshot;
  return rest;
}

type Folder = { cwd: string; root: string };
function readFiles<T>(args: string[], signal?: AbortSignal) {
  const entry = new URL(
    import.meta.url.endsWith(".ts")
      ? "./remote-file-task.ts"
      : "./remote-file-task.js",
    import.meta.url,
  );
  return ownedProcess<T>(
    entry,
    args,
    30_000,
    "Remote file operation timed out",
    signal,
  );
}

/** No window RPC dispatch here. All paths and live addresses originate on this host. */
export function remoteChat(
  host: Host,
  scopes: () => string[],
  register?: (cwd: string, check: () => void) => Promise<string>,
) {
  const catalog = new Map<string, SessionInfo>();
  const chatKey = (cwd: string, id: string) =>
    createHash("sha256")
      .update(JSON.stringify([cwd, id]))
      .digest("hex");
  const folders = new Map<string, { cwd: string; root: string }>();
  /** Drive roots handed out by the last top-level folder listing. */
  const browseRoots = new Set<string>();
  const projectKey = (cwd: string) =>
    createHash("sha256").update(cwd).digest("hex");
  const project = (cwd: string) => ({
    id: projectKey(cwd),
    name: cwd === scopes()[0] ? "Projectなしのチャット" : basename(cwd) || cwd,
    path: cwd,
  });
  const projectPath = (id: unknown) =>
    scopes().find((cwd) => projectKey(cwd) === id) ?? fail();
  function folderPath(id: unknown) {
    const f = folders.get(string(id, 64));
    if (!f || !browseRoots.has(f.root)) return fail();
    return f;
  }
  const views = new Map<
    string,
    { address: SessionAddress; cwd: string; peer: string }
  >();
  const sends = new Map<
    string,
    {
      text: string;
      callers: Set<() => void>;
      result: ReturnType<Host["prompt"]>;
    }
  >();
  function issueView(address: SessionAddress, cwd: string, peer: string) {
    const token = crypto.randomUUID();
    const oldest = views.keys().next().value;
    if (views.size >= 256 && oldest) views.delete(oldest);
    views.set(token, { address, cwd, peer });
    return token;
  }
  async function handle(
    peer: string,
    raw: unknown,
    authorize: () => void,
    signal?: AbortSignal,
  ) {
    const check = () => {
      signal?.throwIfAborted();
      authorize();
    };
    check();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail();
    const q = raw as Record<string, unknown>;
    const scoped = (cwd: string) => {
      check();
      if (!scopes().includes(cwd)) fail();
    };
    const browsable = (root: string) => {
      check();
      if (!browseRoots.has(root)) fail();
    };
    if (q.op === "projects") return scopes().map(project);
    if (q.op === "folders") {
      const result: { id: string; name: string; path: string }[] = [];
      const parent = q.parent === undefined ? undefined : folderPath(q.parent);
      const paths = await readFiles<Folder[]>(
        parent ? ["children", parent.root, parent.cwd] : ["roots"],
        signal,
      );
      check();
      for (const { cwd, root } of paths) {
        if (!parent) browseRoots.add(root);
        browsable(root);
        const id = projectKey(cwd);
        const oldest = folders.keys().next().value;
        if (folders.size >= 8192 && oldest) folders.delete(oldest);
        folders.set(id, { cwd, root });
        result.push({ id, name: basename(cwd) || cwd, path: cwd });
      }
      check();
      if (
        result.some(
          (item) => !browseRoots.has(folders.get(item.id)?.root ?? ""),
        )
      )
        return fail();
      return result;
    }
    if (q.op === "addFolder") {
      const { cwd, root } = folderPath(q.folder);
      await readFiles(["check", root, cwd], signal);
      check();
      if (!register) return fail();
      return project(await register(cwd, () => browsable(root)));
    }
    if (q.op === "list") {
      const next = new Map<string, SessionInfo>();
      for (const cwd of q.project === undefined
        ? new Set(scopes())
        : [projectPath(q.project)]) {
        const chats = await host.listSessions(cwd, signal);
        scoped(cwd);
        for (const [id, info] of catalog)
          if (info.cwd === cwd) catalog.delete(id);
        for (const chat of chats) {
          const key = chatKey(cwd, chat.id);
          next.set(key, { ...chat, cwd });
          catalog.set(key, { ...chat, cwd });
        }
      }
      const offset = q.offset ?? 0;
      if (
        typeof offset !== "number" ||
        !Number.isSafeInteger(offset) ||
        offset < 0
      )
        return fail();
      const visible = [...next].filter(([, s]) => scopes().includes(s.cwd));
      return {
        total: visible.length,
        chats: visible
          .slice(offset, offset + 100)
          .map(([chat, s]) => ({ chat, title: s.title.slice(0, 256) })),
      };
    }
    if (q.op === "open" || q.op === "new") {
      const info =
        q.op === "new"
          ? { cwd: projectPath(q.project), id: undefined }
          : catalog.get(string(q.chat, 64));
      if (!info || !scopes().includes(info.cwd)) return fail();
      const openId = crypto.randomUUID();
      const cancel = () => host.cancelOpen({ openId });
      signal?.addEventListener("abort", cancel, { once: true });
      let snapshot: Snapshot;
      try {
        snapshot = await host.openSession({
          id: info.id,
          cwd: info.cwd,
          openId,
        });
      } finally {
        signal?.removeEventListener("abort", cancel);
      }
      scoped(info.cwd);
      if (snapshot.info.cwd !== info.cwd) return fail();
      const token = issueView(snapshot.address, info.cwd, peer);
      return {
        view: token,
        chat: chatKey(info.cwd, snapshot.info.id),
        snapshot: shared(snapshot),
      };
    }
    const view = views.get(string(q.view, 64));
    if (!view || view.peer !== peer || !scopes().includes(view.cwd))
      return fail();
    const addr = view.address;
    if (q.op === "read") {
      const current = host.sessionAddress(addr.sessionId, view.cwd);
      const snapshot = host.isSuspended(current)
        ? await host.wakeSession(current, signal)
        : await host.readSessionSnapshot(current);
      scoped(view.cwd);
      if (
        snapshot.info.cwd !== view.cwd ||
        snapshot.address.hostId !== addr.hostId
      )
        return fail();
      const replaced = snapshot.address.epoch !== addr.epoch;
      const token = replaced
        ? issueView(snapshot.address, view.cwd, peer)
        : String(q.view);
      const waitingForHost = host.broker
        .pending()
        .some(
          (p) =>
            p.sessionId === addr.sessionId &&
            p.epoch === snapshot.address.epoch,
        );
      // Polling must not resend an unchanged transcript.
      if (!replaced && q.seq === snapshot.snapshotSeq)
        return { waitingForHost };
      return {
        snapshot: shared(snapshot),
        ...(replaced ? { view: token } : {}),
        waitingForHost,
      };
    }
    if (q.op === "history") {
      const result = await host.getSessionHistory(
        {
          ...addr,
          before: string(q.before, 256),
          revision: string(q.revision, 512),
        },
        signal,
      );
      scoped(view.cwd);
      return result;
    }
    if (q.op === "image") {
      const current = () => {
        scoped(view.cwd);
        signal?.throwIfAborted();
        const live = host.sessionAddress(addr.sessionId, view.cwd);
        if (
          live.hostId !== addr.hostId ||
          live.sessionId !== addr.sessionId ||
          live.epoch !== addr.epoch
        )
          fail();
      };
      current();
      // Same project-scoped preview as the local chat.
      const image = await readFiles<string | null>(
        ["image", view.cwd, string(q.href, 4096)],
        signal,
      );
      current();
      return image;
    }
    const id = string(q.id, 64);
    if (!/^[\w-]+$/.test(id)) return fail();
    const key = { ...addr, requestId: `remote:${peer}:${id}` };
    if (q.op === "receipt") {
      const state = host.getPromptReceipt(key).state;
      return {
        state:
          state === "unknown"
            ? host.remoteReceipt(addr.sessionId, view.cwd, key.requestId)
            : state,
      };
    }
    if (q.op !== "send") return fail();
    const text = string(q.text, 16000);
    if (!text.trim() || /^[!/]/.test(text.trimStart())) return fail();
    check();
    const identity = JSON.stringify([
      addr.hostId,
      addr.sessionId,
      addr.epoch,
      key.requestId,
    ]);
    const current = () => scoped(view.cwd);
    let flight = sends.get(identity);
    if (flight) {
      if (text !== flight.text) throw Error("REQUEST_ID_CONFLICT");
      if (!flight.callers.size)
        throw Error("Send no longer owned; check the receipt");
      flight.callers.add(current);
    } else {
      const callers = new Set([current]);
      const result = host.prompt(
        { ...key, text, draftRevision: 0 },
        undefined,
        () => {
          // A reconnected caller can still own the send; never authorize from an expired connection.
          for (const verify of callers) {
            try {
              verify();
              return;
            } catch {
              /* Try the next independently authorized caller. */
            }
          }
          throw Error("Remote send no longer authorized");
        },
      );
      flight = {
        text,
        callers,
        result: result.finally(() => sends.delete(identity)),
      };
      sends.set(identity, flight);
    }
    const { callers, result } = flight;
    const cancel = () => {
      if (callers.delete(current) && !callers.size) host.cancelPrompt(key);
    };
    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted) cancel();
    try {
      const accepted = await result;
      current();
      return accepted;
    } finally {
      callers.delete(current);
      signal?.removeEventListener("abort", cancel);
    }
  }
  // Keep control/receipt requests available. Count actual work until settlement,
  // even when the caller has disconnected from a shared SDK wake or admission.
  let work = 0;
  return async (
    peer: string,
    raw: unknown,
    check: () => void,
    signal?: AbortSignal,
  ) => {
    signal?.throwIfAborted();
    const op = (raw as { op?: string } | null)?.op;
    if (op === "receipt" || op === "projects")
      return handle(peer, raw, check, signal);
    if (work >= 6) throw Error("Remote host busy");
    work++;
    const task = handle(peer, raw, check, signal).finally(() => {
      work--;
    });
    if (!signal) return task;
    let abort = () => {};
    const gone = new Promise<never>((_, reject) => {
      abort = () => reject(Error("Request expired"));
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort();
    });
    try {
      return await Promise.race([task, gone]);
    } finally {
      signal.removeEventListener("abort", abort);
    }
  };
}
