import { expect, test } from "bun:test";
import { mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { remoteChat } from "./remote-chat";

test("remote image previews are host-local and bound to the peer, view, epoch and project like local previews", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "pig-remote-images-"));
  const outside = await mkdtemp(join(tmpdir(), "pig-remote-image-private-"));
  try {
    const path = join(cwd, "screen.png"),
      other = join(cwd, "private.png");
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=",
      "base64",
    );
    await Bun.write(path, png);
    await Bun.write(other, png);
    const secret = join(outside, "secret.png");
    await Bun.write(secret, png);
    await symlink(outside, join(cwd, "escape"), "junction");
    const excluded = [
      pathToFileURL(secret).href,
      relative(cwd, secret).replaceAll("\\", "/"),
      pathToFileURL(join(cwd, "escape", "secret.png")).href,
    ];
    const href = pathToFileURL(path).href;
    let scopes = [cwd],
      epoch = 1;
    const address = () => ({ hostId: "host", sessionId: "chat", epoch });
    const info = { id: "chat", cwd, title: "fixture", modified: 0 };
    const snapshot = () => ({
      address: address(),
      info,
      transcript: {
        records: [
          {
            id: "answer",
            kind: "message",
            message: {
              role: "assistant",
              content: `![preview][screen]\n\n[screen]: ${href}\n\n${excluded.map((href) => `![outside](${href})`).join("\n\n")}`,
            },
          },
          {
            id: "user",
            kind: "message",
            message: {
              role: "user",
              content: `![not shared](${pathToFileURL(other).href})`,
            },
          },
        ],
        running: false,
      },
    });
    const run = remoteChat(
      {
        listSessions: async () => [info],
        openSession: async () => snapshot(),
        sessionAddress: address,
        readSessionSnapshot: async () => snapshot(),
      } as unknown as Parameters<typeof remoteChat>[0],
      () => scopes,
    );
    const call = (query: unknown) => run("peer", query, () => {});
    const list = (await call({ op: "list" })) as { chats: { chat: string }[] };
    const { view } = (await call({ op: "open", chat: list.chats[0].chat })) as {
      view: string;
    };
    const query = { op: "image", view, href };
    expect(await call(query)).toBe(
      `data:image/png;base64,${png.toString("base64")}`,
    );
    for (const href of excluded)
      expect(await call({ ...query, href })).toBeNull();
    await expect(run("other-peer", query, () => {})).rejects.toThrow("Invalid");
    await expect(call({ ...query, view: "unknown" })).rejects.toThrow(
      "Invalid",
    );
    // Any project image is readable, as in the local chat, not only shared answers.
    expect(await call({ ...query, href: pathToFileURL(other).href })).toBe(
      `data:image/png;base64,${png.toString("base64")}`,
    );
    epoch++;
    await expect(call(query)).rejects.toThrow("Invalid");
    epoch--;
    let checks = 0;
    await expect(
      run("peer", query, () => {
        if (++checks >= 3) throw Error("revoked");
      }),
    ).rejects.toThrow("revoked");
    const controller = new AbortController();
    const pending = run("peer", query, () => {}, controller.signal);
    controller.abort();
    await expect(pending).rejects.toThrow();
    await Bun.write(path, Buffer.alloc(16 * 1024 * 1024 + 1));
    expect(await call(query)).toBeNull();
    scopes = [];
    await expect(call(query)).rejects.toThrow("Invalid");
  } finally {
    await rm(cwd, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  }
});
