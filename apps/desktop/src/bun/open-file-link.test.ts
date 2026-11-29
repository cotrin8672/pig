import { expect, test } from "bun:test";
import { mkdtemp, realpath, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { openFileLink } from "./open-file-link";
import { validateSessionScope } from "./session-scope";

const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=";

test("clicked documents use their default app, images return a preview, and other files are only revealed", async () => {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), "pig-open-file-")));
  const selected: string[] = [],
    opened: string[] = [];
  const shell = {
    showItemInFolder: (path: string) => {
      selected.push(path);
    },
    openPath: (path: string) => {
      opened.push(path);
      return true;
    },
  };
  const validate = (dir: string) => validateSessionScope(dir, [cwd], "");
  try {
    for (const name of ["report.HTML", "notes.md", "document.pdf"]) {
      const file = join(cwd, name);
      await Bun.write(file, "document");
      expect(
        await openFileLink({ href: name, cwd }, shell, validate),
      ).toBeNull();
      expect(opened.at(-1)).toBe(file);
    }
    for (const name of [
      "source.ts",
      "source.js",
      "app.exe",
      "script.ps1",
      "script.bat",
      "shortcut.lnk",
      "site.url",
      "page.hta",
      "report.pdf.exe",
      "unknown.xyz",
    ]) {
      const file = join(cwd, name);
      await Bun.write(file, "not executed");
      expect(await openFileLink({ path: file }, shell, validate)).toBeNull();
      expect(selected.at(-1)).toBe(file);
    }
    for (const extension of ["png", "jpg", "gif", "webp"]) {
      const file = join(cwd, `画像 #1.${extension}`);
      await Bun.write(file, Buffer.from(png, "base64"));
      for (const input of [
        { path: file },
        { href: pathToFileURL(file).href, cwd },
      ])
        expect(await openFileLink(input, shell, validate)).toBe(
          `data:image/png;base64,${png}`,
        );
    }
    expect(opened).toHaveLength(3);
    expect(selected).toHaveLength(10);
    const badImage = join(cwd, "fake.png");
    await Bun.write(badImage, "not an image");
    await expect(
      openFileLink({ path: badImage }, shell, validate),
    ).rejects.toThrow("Could not read image.");
    await expect(
      openFileLink(
        { path: join(cwd, "report.HTML") },
        { ...shell, openPath: () => false },
        validate,
      ),
    ).rejects.toThrow("default application");
    await expect(
      openFileLink(
        { href: pathToFileURL(join(cwd, "report.HTML")).href, cwd },
        shell,
        (dir) => validateSessionScope(dir, [], ""),
      ),
    ).rejects.toThrow("registered project");
    expect(opened).toHaveLength(3);
    expect(selected).toHaveLength(10);
    await openFileLink({ href: "missing.html", cwd }, shell, validate);
    expect(opened.at(-1)).toBe(cwd);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});

test("a document-shaped symlink never launches an executable target", async () => {
  const cwd = await realpath(await mkdtemp(join(tmpdir(), "pig-open-link-")));
  try {
    const target = join(cwd, "app.exe"),
      link = join(cwd, "report.html");
    await Bun.write(target, "not executed");
    try {
      await symlink(target, link);
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code === "EPERM" &&
        process.platform === "win32"
      )
        return;
      throw error;
    }
    const selected: string[] = [];
    await openFileLink(
      { path: link },
      {
        showItemInFolder: (path) => {
          selected.push(path);
        },
        openPath: () => {
          throw new Error("must not launch");
        },
      },
      async () => {},
    );
    expect(selected).toEqual([link]);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
