import { createHash } from "node:crypto";
import { opendir, realpath, stat } from "node:fs/promises";
import { basename, isAbsolute, join, relative } from "node:path";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { localImageType } from "../shared/file-links";
import type { SessionInfo, Snapshot } from "../shared/rpc-schema";
import type { SessionAddress } from "../shared/runtime-contract";
import type { Transcript } from "../shared/transcript";
import { localImagePath, readLocalImage } from "./local-images";
import { resolveProjectFile } from "./reveal-path";
import type { SessionHost } from "./session-host";

const markdown = unified().use(remarkParse);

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
function page(t: Transcript) {
  // Never serialize the SDK message or content blocks themselves (tools, images, thinking).
  let budget = 100_000;
  let truncated = false;
  const messages = [];
  for (const r of [...t.records].reverse()) {
    if (r.kind !== "message") continue;
    const m = r.message;
    if (m.role !== "assistant" && m.role !== "user") continue;
    let text = "";
    const append = (s: string) => {
      const part = s.slice(0, budget);
      truncated ||= part.length !== s.length;
      text += part;
      budget -= part.length;
    };
    if (typeof m.content === "string") append(m.content);
    else
      for (const block of m.content)
        if (block.type === "text") append(block.text);
    messages.push({ id: r.id, role: m.role, text });
    if (!budget || messages.length >= 256) {
      truncated = true;
      break;
    }
  }
  return {
    messages: messages.reverse(),
    running: t.running,
    truncated,
    history: t.history,
  };
}

/** Where a paired PC may start browsing folders to add as projects: every drive. */
async function driveRoots() {
  if (process.platform !== "win32") return ["/"];
  const letters = Array.from(
    { length: 26 },
    (_, i) => `${String.fromCharCode(65 + i)}:\\`,
  );
  const found = await Promise.all(
    letters.map((root) =>
      stat(root).then(
        (s) => s.isDirectory(),
        () => false,
      ),
    ),
  );
  return letters.filter((_, i) => found[i]);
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
  // Bun resolves "C:\\" to the drive-relative "C:", so drive roots are kept as listed.
  const canonical = (path: string) =>
    browseRoots.has(path) ? Promise.resolve(path) : realpath(path);
  const projectKey = (cwd: string) =>
    createHash("sha256").update(cwd).digest("hex");
  const project = (cwd: string) => ({
    id: projectKey(cwd),
    name: cwd === scopes()[0] ? "Projectなしのチャット" : basename(cwd) || cwd,
    path: cwd,
  });
  const projectPath = (id: unknown) =>
    scopes().find((cwd) => projectKey(cwd) === id) ?? fail();
  async function folderPath(id: unknown) {
    const f = folders.get(string(id, 64));
    if (!f || !browseRoots.has(f.root)) return fail();
    const cwd = await canonical(f.cwd);
    const rel = relative(f.root, cwd);
    if (isAbsolute(rel) || rel.split(/[\\/]/)[0] === ".." || cwd !== f.cwd)
      return fail();
    return { ...f, cwd };
  }
  const views = new Map<
    string,
    { address: SessionAddress; cwd: string; peer: string; images: Set<string> }
  >();
  function issueView(address: SessionAddress, cwd: string, peer: string) {
    const token = crypto.randomUUID();
    const oldest = views.keys().next().value;
    if (views.size >= 256 && oldest) views.delete(oldest);
    views.set(token, { address, cwd, peer, images: new Set() });
    return token;
  }
  function sharedPage(transcript: Transcript, token: string) {
    const result = page(transcript);
    const view = views.get(token);
    if (!view) return fail();
    for (const message of result.messages) {
      if (message.role !== "assistant") continue;
      const tree = markdown.parse(message.text);
      const definitions = new Map<string, string>();
      visit(tree, "definition", (node) => {
        definitions.set(node.identifier, node.url);
      });
      visit(tree, (node) => {
        const href =
          node.type === "image"
            ? node.url
            : node.type === "imageReference"
              ? definitions.get(node.identifier)
              : undefined;
        if (!href) return;
        try {
          const path = localImagePath(href, view.cwd);
          if (!view.images.has(path) && view.images.size >= 256) {
            const oldest = view.images.values().next().value;
            if (oldest) view.images.delete(oldest);
          }
          view.images.add(path);
        } catch {
          // Non-local and unsupported image destinations grant no file access.
        }
      });
    }
    return result;
  }
  async function handle(
    peer: string,
    raw: unknown,
    check: () => void,
    signal?: AbortSignal,
  ) {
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
      async function add(path: string, root: string) {
        browsable(root);
        const cwd = await canonical(path);
        const id = projectKey(cwd);
        const oldest = folders.keys().next().value;
        if (folders.size >= 8192 && oldest) folders.delete(oldest);
        folders.set(id, { cwd, root });
        result.push({ id, name: basename(cwd) || cwd, path: cwd });
      }
      if (q.parent === undefined) {
        for (const root of await driveRoots()) {
          browseRoots.add(root);
          await add(root, root);
        }
      } else {
        const { cwd, root } = await folderPath(q.parent);
        for await (const dir of await opendir(cwd)) {
          signal?.throwIfAborted();
          if (
            dir.isDirectory() &&
            !dir.isSymbolicLink() &&
            !dir.name.startsWith(".") &&
            !dir.name.startsWith("$")
          )
            // One unreadable entry (e.g. a locked system folder) must not hide the rest.
            await add(join(cwd, dir.name), root).catch(() => {});
          if (result.length >= 500) break;
        }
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
      const { cwd, root } = await folderPath(q.folder);
      check();
      if (!register) return fail();
      return project(await register(cwd, () => browsable(root)));
    }
    if (q.op === "list") {
      const next = new Map<string, SessionInfo>();
      for (const cwd of q.project === undefined
        ? new Set(scopes())
        : [projectPath(q.project)]) {
        for (const [id, info] of catalog)
          if (info.cwd === cwd) catalog.delete(id);
        const chats = await host.listSessions(cwd);
        scoped(cwd);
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
        ...sharedPage(snapshot.transcript, token),
      };
    }
    const view = views.get(string(q.view, 64));
    if (!view || view.peer !== peer || !scopes().includes(view.cwd))
      return fail();
    const addr = view.address;
    if (q.op === "read") {
      const current = host.sessionAddress(addr.sessionId, view.cwd);
      const snapshot = host.isSuspended(current)
        ? await host.wakeSession(current)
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
      return {
        ...sharedPage(snapshot.transcript, token),
        ...(replaced ? { view: token } : {}),
        failed: !!snapshot.failure,
        waitingForHost: host.broker
          .pending()
          .some(
            (p) =>
              p.sessionId === addr.sessionId &&
              p.epoch === snapshot.address.epoch,
          ),
      };
    }
    if (q.op === "history") {
      const result = sharedPage(
        await host.getSessionHistory({
          ...addr,
          before: string(q.before, 256),
          revision: string(q.revision, 512),
        }),
        String(q.view),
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
      const path = localImagePath(string(q.href, 4096), view.cwd);
      if (!view.images.has(path)) return fail();
      const imagePath = await resolveProjectFile(
        { href: String(q.href), cwd: view.cwd },
        async (cwd) => scoped(cwd),
        localImageType,
      );
      // shortcut: remote JSON replies are capped at 2 MiB; larger previews need chunked transfer.
      const image = await readLocalImage(imagePath, 1_500_000);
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
    const cancel = () => host.cancelPrompt(key);
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      return await host.prompt(
        { ...key, text, draftRevision: 0 },
        undefined,
        () => scoped(view.cwd),
      );
    } finally {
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
