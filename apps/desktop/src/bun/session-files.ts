import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import type { FileEntry } from "@earendil-works/pi-coding-agent";
import type { SessionInfo } from "../shared/rpc-schema";
import { isProjectTrusted } from "./project-trust";
import { agentDir, expandHome } from "./runtime-profile";
import {
  CURRENT_SESSION_VERSION,
  SessionManager,
  SettingsManager,
} from "./sdk";
import { defaultSessionDir } from "./session-directory";
import { SessionListCache } from "./session-list-cache";

/** Pi CLI precedence (without --session-dir): PI_CODING_AGENT_SESSION_DIR,
 * then settings sessionDir; undefined selects the SDK per-cwd default.
 * Every create/list/find/open must use this same value.
 */
export async function sessionDirFor(cwd: string) {
  const env = process.env.PI_CODING_AGENT_SESSION_DIR;
  if (env) return expandHome(env);
  // A missing/unreadable cwd cannot be trusted; fall back to global settings only.
  const projectTrusted = await isProjectTrusted(cwd).catch(() => false);
  return SettingsManager.create(cwd, agentDir, {
    projectTrusted,
  }).getSessionDir();
}

export function validSessionId(id: string) {
  if (
    typeof id !== "string" ||
    !id ||
    id.length > 128 ||
    !/^[A-Za-z0-9_-]+$/.test(id) ||
    /^\d+$/.test(id)
  )
    throw new Error("Invalid SDK session ID");
  return id;
}
export function sameSessionPath(left: string, right: string) {
  if (!left || !right) return false;
  const key = (path: string) => {
    const absolute = resolve(path);
    return process.platform === "win32" ? absolute.toLowerCase() : absolute;
  };
  return key(left) === key(right);
}
const sessionList = new SessionListCache();
/** Owned scalar fingerprint; detects same-ID/same-size history rewrites too. */
export function sessionHistoryDigest(
  manager: Pick<ReturnType<typeof SessionManager.inMemory>, "getEntries">,
  count = Infinity,
) {
  const hash = createHash("sha256");
  const entries = manager.getEntries();
  for (let index = 0; index < Math.min(count, entries.length); index++)
    hash.update(JSON.stringify(entries[index])).update("\n");
  return hash.digest("hex");
}
type HistoryBasis = { digest: string; entryCount: number; leaf: string | null };
export function unchangedHistoryPrefix(
  manager: ReturnType<typeof SessionManager.inMemory>,
  basis: HistoryBasis,
  digests?: { full?: string; sourcePrefix?: string },
) {
  const count = manager.getEntryCount();
  return (
    count >= basis.entryCount &&
    (digests?.sourcePrefix === basis.digest ||
      ((count === basis.entryCount ? digests?.full : undefined) ??
        sessionHistoryDigest(manager, basis.entryCount)) === basis.digest) &&
    (!basis.leaf ||
      manager.getBranch().some((entry) => entry.id === basis.leaf))
  );
}
export async function listSessionFiles(
  cwd: string,
  signal?: AbortSignal,
): Promise<SessionInfo[]> {
  const directory =
    (await sessionDirFor(cwd)) ?? defaultSessionDir(cwd, agentDir);
  return (await sessionList.list(expandHome(directory), signal))
    .filter((info) => sameSessionPath(info.cwd, cwd))
    .map((info) => ({ ...info, cwd }));
}
export async function resolveSessionFile(
  cwd: string,
  id: string,
  signal?: AbortSignal,
) {
  validSessionId(id);
  const directory = await sessionDirFor(cwd);
  signal?.throwIfAborted();
  const file = SessionManager.findById(cwd, id, directory);
  if (file) {
    const stream = createReadStream(file, { encoding: "utf8", signal });
    const lines = createInterface({ input: stream, crlfDelay: Infinity });
    try {
      // Default SDK discovery groups by directory; still validate header ownership.
      for await (const line of lines) {
        if (!line.trim()) continue;
        const header = JSON.parse(line);
        if (
          header.type === "session" &&
          header.id === id &&
          typeof header.cwd === "string" &&
          sameSessionPath(header.cwd, cwd)
        )
          return file;
        break;
      }
    } finally {
      lines.close();
      stream.destroy();
    }
  }
  throw new Error("Session does not belong to this project or was not found");
}
export async function removeSessionFile(cwd: string, id: string) {
  await unlink(await resolveSessionFile(cwd, id));
}

export async function readSessionFile(
  cwd: string,
  id: string,
  resolvedFile?: string,
  signal?: AbortSignal,
) {
  const file = resolvedFile ?? (await resolveSessionFile(cwd, id, signal));
  return (await readSessionSource(cwd, id, file, undefined, signal)).manager;
}

export async function readSessionFileForPaging(
  cwd: string,
  id: string,
  prefixCount: number,
  signal?: AbortSignal,
) {
  const file = await resolveSessionFile(cwd, id, signal);
  return readSessionSource(cwd, id, file, prefixCount, signal);
}

/** SDK open repairs files and skips malformed lines; browsing must do neither. */
async function readSessionSource(
  cwd: string,
  id: string,
  file: string,
  prefixCount?: number,
  signal?: AbortSignal,
) {
  const stream = createReadStream(file, {
    encoding: "utf8",
    highWaterMark: 1024 * 1024,
    signal,
  });
  const entries: FileEntry[] = [];
  let sourceHash: ReturnType<typeof createHash> | undefined;
  let remaining = prefixCount ?? 0;
  const parse = (line: string) => {
    if (!line.trim()) return;
    const entry = JSON.parse(line) as FileEntry;
    if (!entry || typeof entry !== "object" || Array.isArray(entry))
      throw new Error("Invalid session history entry");
    entries.push(entry);
    if (entries.length === 1 && entry.type === "session") {
      if (
        prefixCount !== undefined &&
        entry.version === CURRENT_SESSION_VERSION
      )
        sourceHash = createHash("sha256");
    } else if (sourceHash && remaining > 0 && entry.type !== "session") {
      sourceHash.update(line).update("\n");
      remaining--;
    }
  };
  // Await chunks, not individual entries. Split before joining the carry so a
  // multi-MiB tool result is never scanned repeatedly for its first newline.
  let carry = "";
  for await (const chunk of stream) {
    const lines = (chunk as string).split(/[\r\n]/);
    for (let i = 0; i < lines.length - 1; i++) {
      parse(carry + lines[i]);
      carry = "";
    }
    carry += lines[lines.length - 1];
  }
  parse(carry);
  const header = entries[0];
  if (
    header?.type !== "session" ||
    header.id !== id ||
    typeof header.cwd !== "string" ||
    !sameSessionPath(header.cwd, cwd)
  )
    throw new Error("Session does not belong to this project or was not found");
  // Current SDK files already use JSON.stringify. Only an exact digest match
  // can skip re-encoding; migrations and differently formatted JSON still
  // need the canonical digest.
  const prefixDigest = remaining === 0 ? sourceHash?.digest("hex") : undefined;
  const manager = SessionManager.inMemory(cwd, undefined, entries);
  validateBranch(manager);
  return { manager, prefixDigest };
}

/** Validate the writable manager before any SDK getBranch() traversal as well. */
export function openSessionFile(
  ...args: Parameters<typeof SessionManager.open>
) {
  const manager = SessionManager.open(...args);
  validateBranch(manager);
  return manager;
}

function validateBranch(manager: ReturnType<typeof SessionManager.inMemory>) {
  const seen = new Set<string>();
  for (const entry of manager.getEntries()) {
    if (
      typeof entry.id !== "string" ||
      seen.has(entry.id) ||
      (entry.parentId !== null && !seen.has(entry.parentId))
    )
      throw new Error("Invalid session history branch");
    seen.add(entry.id);
  }
}
