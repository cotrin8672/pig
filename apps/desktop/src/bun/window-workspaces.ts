import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

export function loadWindowWorkspaces(file: string): string[] {
  try {
    const saved: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (
      Array.isArray(saved) &&
      saved.length &&
      saved.every(
        (id) =>
          typeof id === "string" &&
          (id === "legacy" ||
            /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(id)),
      )
    )
      return [...new Set<string>(saved)];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT")
      console.warn("Cannot load window workspaces:", error);
  }
  return ["legacy"];
}

export function saveWindowWorkspaces(file: string, ids: string[]) {
  // Persist before the native host can exit, without rewriting on pane changes.
  const temporary = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(temporary, JSON.stringify(ids));
    renameSync(temporary, file);
    return true;
  } catch (error) {
    console.warn("Cannot save window workspaces:", error);
    try {
      rmSync(temporary, { force: true });
    } catch {}
    return false;
  }
}
