import { expect, test } from "bun:test";
import {
  mkdir,
  mkdtemp,
  realpath,
  rm,
  symlink,
  truncate,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  projectImagePreview,
  resolveProjectHtml,
  revealPath,
} from "./reveal-path";
import { validateSessionScope } from "./session-scope";

test("Markdown links reveal the exact file from their chat folder, without opening the file itself", async () => {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), "pig-reveal-")));
  try {
    const folder = join(cwd, "docs");
    await mkdir(folder);
    const name = "手順 100% #1.md";
    const file = join(folder, name);
    await Bun.write(file, "report");
    const selected: string[] = [];
    const opened: string[] = [];
    const shell = {
      showItemInFolder: (path: string) => selected.push(path),
      openPath: (path: string) => {
        opened.push(path);
        return true;
      },
    };
    const validate = (dir: string) => validateSessionScope(dir, [cwd], "");

    const href = pathToFileURL(file);
    await revealPath(
      { href: `docs/${encodeURIComponent(name)}#L8`, cwd },
      shell,
      validate,
    );
    await revealPath({ href: href.href }, shell, validate);
    await revealPath({ href: href.pathname, cwd }, shell, validate);
    if (process.platform === "win32") {
      await revealPath({ href: href.pathname.slice(1) }, shell, validate);
      await revealPath(
        { href: href.pathname.slice(1).replaceAll("/", "%5C") },
        shell,
        validate,
      );
    }
    await revealPath({ path: file }, shell, validate);
    expect(selected).toEqual(
      Array(process.platform === "win32" ? 6 : 4).fill(file),
    );

    await revealPath({ href: "docs/", cwd }, shell, validate);
    await revealPath({ href: "docs/deleted.md", cwd }, shell, validate);
    expect(opened).toEqual([folder, folder]);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

test("unscoped relative links, non-file schemes and malformed paths never reach the file manager", async () => {
  const opened: string[] = [];
  const shell = {
    showItemInFolder: (path: string) => opened.push(path),
    openPath: (path: string) => {
      opened.push(path);
      return true;
    },
  };
  const validate = (dir: string) => validateSessionScope(dir, [], "");
  for (const input of [
    { href: "docs/note.md" },
    { href: "docs/note.md", cwd: tmpdir() },
    { href: "https://example.com/docs" },
    { href: "file://example.com/share/file.md" },
    { href: "//example.com/docs" },
    { href: "%5C%5Cexample.com%5Cdocs" },
    { href: "docs/a%00.md" },
    { href: "docs/a%xx.md" },
    { path: "docs/note.md" },
  ])
    await expect(revealPath(input, shell, validate)).rejects.toThrow();
  expect(opened).toEqual([]);
});

test("project images and HTML resolve relative to the registered folder and reject escapes and unsupported files", async () => {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "pig-project-media-")),
  );
  const cwd = join(root, "chat");
  const outside = join(root, "chat-other");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/VuoAAAAASUVORK5CYII=",
    "base64",
  );
  try {
    await mkdir(join(cwd, "out"), { recursive: true });
    await mkdir(outside);
    for (const dir of [join(cwd, "out"), outside]) {
      await Bun.write(join(dir, "図 100% #1.png"), png);
      await Bun.write(join(dir, "結果 #1.html"), "<h1>Report</h1>");
    }
    await symlink(
      outside,
      join(cwd, "alias"),
      process.platform === "win32" ? "junction" : "dir",
    );
    await Bun.write(
      join(cwd, "out", "fake.png"),
      "<script>not an image</script>",
    );
    await Bun.write(join(cwd, "out", "huge.png"), png);
    await truncate(join(cwd, "out", "huge.png"), 16 * 1024 * 1024 + 1);
    const image = encodeURIComponent("図 100% #1.png");
    const html = encodeURIComponent("結果 #1.html");
    const validate = (dir: string) => validateSessionScope(dir, [cwd], "");
    const imageUrl = pathToFileURL(join(cwd, "out", "図 100% #1.png"));
    for (const href of [`out/${image}`, imageUrl.href, imageUrl.pathname])
      expect(await projectImagePreview({ href, cwd }, validate)).toBe(
        `data:image/png;base64,${png.toString("base64")}`,
      );
    expect(
      await resolveProjectHtml({ href: `out/${html}#plot`, cwd }, validate),
    ).toBe(`${pathToFileURL(join(cwd, "out", "結果 #1.html")).href}#plot`);
    for (const href of [
      `../chat-other/${image}`,
      `alias/${image}`,
      "out/fake.png",
      "out/huge.png",
      "out/missing.png",
      `out/${html}`,
      "file://server/share/picture.png",
    ])
      expect(await projectImagePreview({ href, cwd }, validate)).toBeNull();
    for (const href of [
      `../chat-other/${html}`,
      `alias/${html}`,
      `out/${image}`,
      "out/missing.html",
    ])
      await expect(
        resolveProjectHtml({ href, cwd }, validate),
      ).rejects.toThrow();
    expect(
      await projectImagePreview({ href: image, cwd: outside }, validate),
    ).toBeNull();
    await expect(
      resolveProjectHtml({ href: html, cwd: outside }, validate),
    ).rejects.toThrow();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
