import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { localImagePath, readLocalImage } from "./local-images";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=",
  "base64",
);
test("local previews resolve absolute, file-URL and relative images without exposing other files", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pig-local-images-"));
  try {
    const name = "画像 100% #1.png";
    const path = join(cwd, name);
    await Bun.write(path, png);
    const expected = `data:image/png;base64,${png.toString("base64")}`;
    for (const href of [
      pathToFileURL(path).href,
      encodeURIComponent(name),
      pathToFileURL(path).pathname,
    ]) {
      const resolved = localImagePath(href, cwd);
      expect(resolved).toBe(path);
      expect(await readLocalImage(resolved)).toBe(expected);
    }
    expect(localImagePath(join(cwd, "screen.png"))).toBe(
      join(cwd, "screen.png"),
    );
    expect(await readLocalImage(path, png.length - 1)).toBeNull();
    expect(await readLocalImage(cwd)).toBeNull();
    expect(await readLocalImage(join(cwd, "missing.png"))).toBeNull();
    const fake = join(cwd, "not-an-image.png");
    await Bun.write(fake, "private text");
    expect(await readLocalImage(fake)).toBeNull();
    for (const [extension, bytes, mime] of [
      ["gif", Buffer.from("GIF89a0000"), "gif"],
      ["jpg", Buffer.from([255, 216, 255, 0, 255, 217]), "jpeg"],
      ["webp", Buffer.from("RIFF0000WEBP0000"), "webp"],
    ] as const) {
      const image = join(cwd, `image.${extension}`);
      await Bun.write(image, bytes);
      expect(await readLocalImage(localImagePath(image))).toBe(
        `data:image/${mime};base64,${bytes.toString("base64")}`,
      );
    }
    for (const href of [
      "image.png",
      "file://server/share/image.png",
      "https://example.com/image.png",
      "file:///tmp/private.txt",
      "file:///tmp/active.svg",
      "file:///tmp/image%00.png",
      "file:///tmp/bad%xx.png",
      "%5C%5Cserver%5Cimage.png",
      "%5C%5Cserver%5Cshare%5Cimage.png",
      "\\\\server\\share\\image.png",
    ])
      expect(() => localImagePath(href)).toThrow();
    expect(() => localImagePath("image.png", "\\\\server\\share")).toThrow();
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
