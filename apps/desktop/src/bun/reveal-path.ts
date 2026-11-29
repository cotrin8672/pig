import { constants } from "node:fs";
import { open, realpath, stat } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  type FileReveal,
  isFileLink,
  isHtmlPath,
  localImageType,
  type ProjectFile,
} from "../shared/file-links";

function linkPath(href: string) {
  if (typeof href !== "string" || !isFileLink(href))
    throw new Error("Not a local file link.");
  if (/^file:\/\//i.test(href)) {
    const url = new URL(href);
    return fileURLToPath(url);
  }
  const path = decodeURIComponent(href.split(/[?#]/, 1)[0]);
  // Some Markdown producers write Windows destinations as /C:/...
  return process.platform === "win32"
    ? path.replace(/^\/([a-z]:[\\/])/i, "$1")
    : path;
}

export function localFilePath(input: FileReveal) {
  const path = "href" in input ? linkPath(input.href) : input.path;
  const cwd = "href" in input ? input.cwd : undefined;
  if (
    typeof path !== "string" ||
    !path ||
    /[\p{Cc}]/u.test(path) ||
    (/^[\\/]{2}/.test(path) &&
      (process.platform !== "win32" ||
        !/^[\\/]{2}[^\\/]+[\\/][^\\/]+(?:[\\/]|$)/.test(path))) ||
    (process.platform === "win32" &&
      (/^[\\/]{2}[?.](?:[\\/]|$)/.test(path) ||
        /[:<>"|?*]/.test(path.replace(/^[a-z]:[\\/]/i, "")))) ||
    (!isAbsolute(path) && !cwd)
  )
    throw new Error("Not a local file path.");
  return resolve(cwd ?? "", path);
}

function resolveFile(input: FileReveal) {
  const path = localFilePath(input);
  if ("href" in input && /^[\\/]{2}/.test(path))
    throw new Error("Not a local file path.");
  return path;
}

export async function revealPath(
  input: FileReveal,
  shell: {
    showItemInFolder(path: string): void;
    openPath(path: string): boolean;
  },
  validateScope: (cwd: string) => Promise<void>,
) {
  const requested = localFilePath(input);
  const cwd = "href" in input ? input.cwd : undefined;
  if (cwd !== undefined) await validateScope(cwd);
  // Reveal the file without launching it. A missing file leads to its folder.
  for (let target = requested; ; target = dirname(target)) {
    const info = await stat(target).catch((error) => {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error;
      return undefined;
    });
    if (target === requested && info?.isFile())
      return shell.showItemInFolder(target);
    if (info?.isDirectory()) {
      if (!shell.openPath(target))
        throw new Error("Could not open the folder.");
      return;
    }
    if (dirname(target) === target) throw new Error("File folder not found.");
  }
}

// Unlike Reveal, automatic reads and browser launch must stay inside the
// registered project, including after symlink/junction resolution.
function inside(root: string, path: string) {
  const rel = relative(root, path);
  return (
    !!rel && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)
  );
}

export async function resolveProjectFile(
  input: ProjectFile,
  validateScope: (cwd: string) => Promise<void>,
  allowed: (path: string) => unknown,
) {
  if (typeof input?.cwd !== "string" || !input.cwd)
    throw new Error("No project for this file.");
  const requested = resolveFile({ href: input.href, cwd: input.cwd });
  if (!inside(input.cwd, requested) || !allowed(requested))
    throw new Error("Not a supported file in this project.");
  await validateScope(input.cwd);
  const [root, file] = await Promise.all([
    realpath(input.cwd),
    realpath(requested),
  ]);
  if (!inside(root, file) || !allowed(file) || !(await stat(file)).isFile())
    throw new Error("Not a supported file in this project.");
  return file;
}

const imageLimit = 16 * 1024 * 1024;
const signatures: Record<string, (bytes: Buffer) => boolean> = {
  "image/png": (b) => b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a",
  "image/jpeg": (b) => b.subarray(0, 3).toString("hex") === "ffd8ff",
  "image/gif": (b) => /^GIF8[79]a$/.test(b.toString("latin1", 0, 6)),
  "image/webp": (b) =>
    b.toString("latin1", 0, 4) === "RIFF" &&
    b.toString("latin1", 8, 12) === "WEBP",
};

export async function projectImagePreview(
  input: ProjectFile,
  validateScope: (cwd: string) => Promise<void>,
) {
  try {
    const path = await resolveProjectFile(input, validateScope, localImageType);
    const file = await open(
      path,
      constants.O_RDONLY |
        (constants.O_NONBLOCK ?? 0) |
        (constants.O_NOFOLLOW ?? 0),
    );
    try {
      const info = await file.stat();
      const { size } = info;
      if (!info.isFile() || !size || size > imageLimit) return null;
      const bytes = Buffer.allocUnsafe(size);
      for (let offset = 0; offset < size; ) {
        const { bytesRead } = await file.read(
          bytes,
          offset,
          size - offset,
          offset,
        );
        if (!bytesRead) return null;
        offset += bytesRead;
      }
      const mime = localImageType(path);
      return mime && signatures[mime]?.(bytes)
        ? `data:${mime};base64,${bytes.toString("base64")}`
        : null;
    } finally {
      await file.close();
    }
  } catch {
    return null;
  }
}

export async function resolveProjectHtml(
  input: ProjectFile,
  validateScope: (cwd: string) => Promise<void>,
) {
  const file = await resolveProjectFile(input, validateScope, isHtmlPath);
  const url = pathToFileURL(file);
  const fragment = input.href.indexOf("#");
  if (fragment >= 0) url.hash = input.href.slice(fragment);
  return url.href;
}
