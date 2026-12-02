import { opendir, realpath, stat } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { projectImagePreview } from "./reveal-path";

type Folder = { cwd: string; root: string };
async function checked({ cwd, root }: Folder) {
  // Bun resolves "C:\\" as drive-relative "C:"; retain roots issued by the host.
  const target = cwd === root ? cwd : await realpath(cwd);
  const rel = relative(root, target);
  if (isAbsolute(rel) || rel.split(/[\\/]/)[0] === ".." || target !== cwd)
    throw Error("Invalid remote operation");
  return target;
}
async function run() {
  const [op, ...args] = process.argv.slice(2);
  if (op === "image")
    return projectImagePreview({ cwd: args[0], href: args[1] }, async () => {});
  if (op === "roots") {
    if (process.platform !== "win32") return [{ root: "/", cwd: "/" }];
    const roots = Array.from(
      { length: 26 },
      (_, i) => `${String.fromCharCode(65 + i)}:\\`,
    );
    const present = await Promise.all(
      roots.map((root) =>
        stat(root).then(
          (s) => s.isDirectory(),
          () => false,
        ),
      ),
    );
    return roots
      .filter((_, i) => present[i])
      .map((root) => ({ root, cwd: root }));
  }
  const [root, cwd] = args;
  await checked({ root, cwd });
  if (op === "check") return cwd;
  if (op !== "children") throw Error("Invalid folder operation");
  const result: Folder[] = [];
  for await (const dir of await opendir(cwd)) {
    if (
      !dir.isDirectory() ||
      dir.isSymbolicLink() ||
      dir.name.startsWith(".") ||
      dir.name.startsWith("$")
    )
      continue;
    const path = await realpath(join(cwd, dir.name)).catch(() => undefined);
    if (!path) continue;
    const rel = relative(root, path);
    if (isAbsolute(rel) || rel.split(/[\\/]/)[0] === "..") continue;
    result.push({ root, cwd: path });
    if (result.length === 500) break;
  }
  return result;
}
try {
  process.send?.({ value: await run() });
} catch (error) {
  process.send?.({
    error: error instanceof Error ? error.message : String(error),
  });
} finally {
  process.disconnect?.();
}
