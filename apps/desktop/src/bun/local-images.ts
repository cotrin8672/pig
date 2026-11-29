import { open, realpath, stat } from "node:fs/promises";
import { isLocalImageLink } from "../shared/file-links";
import { localFilePath } from "./reveal-path";

// Leave room for base64 and JSON inside the desktop IPC's 64 MiB frame.
const maxImageBytes = 45 * 1024 * 1024;
export function localImagePath(href: unknown, cwd?: string) {
  if (typeof href !== "string" || href.length > 4096 || !isLocalImageLink(href))
    throw new Error("Not a local image.");
  if (cwd !== undefined && /^[\\/]{2}/.test(cwd))
    throw new Error("Not a local image.");
  const path = localFilePath({ href, cwd });
  if (/^[\\/]{2}/.test(path)) throw new Error("Not a local image.");
  return path;
}

export async function readLocalImage(
  path: string,
  limit = maxImageBytes,
  allowNetwork = false,
) {
  try {
    if (!allowNetwork && /^[\\/]{2}/.test(path)) return null;
    const target = await realpath(path);
    if (!allowNetwork && /^[\\/]{2}/.test(target)) return null;
    const targetInfo = await stat(target);
    if (!targetInfo.isFile() || !targetInfo.size || targetInfo.size > limit)
      return null;
    const file = await open(target, "r");
    try {
      const info = await file.stat();
      if (!info.isFile() || !info.size || info.size > limit) return null;
      const buffer = Buffer.alloc(info.size + 1);
      let length = 0;
      while (length < buffer.length) {
        const { bytesRead } = await file.read(
          buffer,
          length,
          buffer.length - length,
          length,
        );
        if (!bytesRead) break;
        length += bytesRead;
      }
      if (length !== info.size) return null;
      const bytes = buffer.subarray(0, length);
      const type = imageType(bytes);
      return type
        ? `data:image/${type};base64,${bytes.toString("base64")}`
        : null;
    } finally {
      await file.close();
    }
  } catch {
    return null;
  }
}

function imageType(bytes: Buffer) {
  if (
    bytes.length >= 24 &&
    bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
    bytes.toString("ascii", 12, 16) === "IHDR"
  )
    return "png";
  if (
    bytes.length > 4 &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255 &&
    bytes[bytes.length - 2] === 255 &&
    bytes[bytes.length - 1] === 217
  )
    return "jpeg";
  if (bytes.length >= 10 && /^GIF8[79]a$/.test(bytes.toString("ascii", 0, 6)))
    return "gif";
  if (
    bytes.length >= 16 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
  return undefined;
}
