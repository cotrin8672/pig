import { realpath, stat } from "node:fs/promises";
import { type FileReveal, fileLinkAction } from "../shared/file-links";
import { readLocalImage } from "./local-images";
import { localFilePath, revealPath } from "./reveal-path";

export async function openFileLink(
  input: FileReveal,
  shell: Parameters<typeof revealPath>[1],
  validateScope: (cwd: string) => Promise<void>,
): Promise<string | null> {
  const path = localFilePath(input);
  const action = fileLinkAction(path);
  if (action !== "reveal") {
    if ("href" in input && input.cwd !== undefined)
      await validateScope(input.cwd);
    const info = await stat(path).catch((error) => {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error;
      return undefined;
    });
    if (info?.isFile()) {
      if (action === "image") {
        // Network reads are allowed only after an explicit file-link click.
        const image = await readLocalImage(path, undefined, true);
        if (!image) throw new Error("Could not read image.");
        return image;
      }
      const target = await realpath(path);
      if (fileLinkAction(target) !== "default") {
        await revealPath(input, shell, validateScope);
        return null;
      }
      if (!shell.openPath(target))
        throw new Error("Could not open the file in its default application.");
      return null;
    }
  }
  await revealPath(input, shell, validateScope);
  return null;
}
