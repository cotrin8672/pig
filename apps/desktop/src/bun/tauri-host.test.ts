import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import {
  FRAGMENT,
  FRAGMENT_ACK,
  packetFragments,
} from "../shared/packet-fragments";

test.skipIf(process.platform !== "win32")(
  "Tauri Bun host migrates legacy settings, rejects stale epochs and survives oversized replies",
  async () => {
    const home = await mkdtemp(join(tmpdir(), "pig-bun-wire-"));
    const localAppData = join(home, "AppData", "Local");
    const legacy = join(localAppData, "dev.pig.desktop", "stable");
    await mkdir(legacy, { recursive: true });
    const oldSettings = '{"language":"ja"}';
    await writeFile(join(legacy, "settings.json"), oldSettings);
    const child = Bun.spawn(
      [
        process.execPath,
        "--no-env-file",
        join(import.meta.dir, "tauri-host.ts"),
      ],
      {
        stdin: "pipe",
        stdout: "pipe",
        stderr: "inherit",
        cwd: home,
        env: {
          ...process.env,
          HOME: home,
          USERPROFILE: home,
          LOCALAPPDATA: localAppData,
          PIG_DESKTOP_CONFIG_DIR: undefined,
          PI_CODING_AGENT_DIR: join(home, "agent"),
          PI_CODING_AGENT_SESSION_DIR: join(home, "sessions"),
          PI_OFFLINE: "1",
        },
        timeout: 12_000,
      },
    );
    try {
      const cwd = join(home, ".config", "pig", "general");
      const sessions = join(home, "sessions");
      await mkdir(sessions, { recursive: true });
      const timestamp = "2026-01-01T00:00:00Z";
      for (const [id, length] of [
        ["normal", 32],
        ["oversize", 22 * 1024 * 1024],
      ] as const) {
        await Bun.write(
          join(sessions, `${id}.jsonl`),
          [
            { type: "session", version: 3, id, cwd, timestamp },
            {
              type: "message",
              id: "entry",
              parentId: null,
              timestamp,
              message: {
                role: "user",
                content: "あ".repeat(length),
                timestamp: 1,
              },
            },
          ]
            .map((entry) => JSON.stringify(entry))
            .join("\n") + "\n",
        );
      }
      const writer = (packet: unknown[]) => {
        child.stdin.write(`${JSON.stringify(packet)}\n`);
        child.stdin.flush();
      };
      // Tauri owns the initial WebView and attaches it without a host create frame.
      const id = "pig-initial";
      let publication = false;
      const replies: unknown[][] = [];
      const fragments = packetFragments();
      const request = (seq: number, name: string, params?: unknown) =>
        writer(["packet", id, 1, ["request", seq, name, params]]);
      writer([
        "attach",
        id,
        1,
        { handle: 1, maximized: false, minimized: false, focused: true },
      ]);
      writer(["packet", id, 0, ["request", 20, "bootstrap"]]);
      request(21, "openSession", {
        cwd,
        id: "normal",
        openId: "normal-open",
        historyOnly: true,
      });
      const reader = child.stdout
        .pipeThrough(new TextDecoderStream())
        .getReader();
      let buf = "";
      while (replies.length < 3) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += value;
        let end = buf.indexOf("\n");
        while (end !== -1) {
          const line = buf.slice(0, end);
          buf = buf.slice(end + 1);
          end = buf.indexOf("\n");
          if (!line.startsWith("\x1e")) continue;
          const frame = JSON.parse(line.slice(1));
          if (frame[0] === "native") {
            writer(["nativeResult", frame[1], true, null]);
          } else if (frame[0] === "packet" && frame[1] === id) {
            expect(frame[2]).toBe(1);
            let packet = frame[3];
            if (packet[0] === FRAGMENT) {
              const parts = fragments.push(packet);
              if (!parts) continue;
              writer(["packet", id, 1, [FRAGMENT_ACK, packet[1], true]]);
              packet = JSON.parse(parts.join(""));
            }
            if (packet[0] === "message" && packet[1] === "windowState")
              publication = packet[2].maximized === false;
            else if (packet[0] === "reply") {
              replies.push(packet);
              if (packet[1] === 21) {
                request(22, "openSession", {
                  cwd,
                  id: "oversize",
                  openId: "large-open",
                  historyOnly: true,
                });
              } else if (packet[1] === 22) request(23, "bootstrap");
            }
          }
        }
      }
      expect(publication).toBe(true);
      expect(replies).toHaveLength(3);
      expect(replies[0].slice(0, 3)).toEqual(["reply", 21, true]);
      expect(replies[1].slice(0, 3)).toEqual(["reply", 22, true]);
      const large = replies[1][3] as {
        transcript: { records: { message: { content: string } }[] };
      };
      expect(
        large.transcript.records[0].message.content ===
          "あ".repeat(22 * 1024 * 1024),
      ).toBe(true);
      expect(replies[2].slice(0, 3)).toEqual(["reply", 23, true]);
      expect(replies[2][3]).toMatchObject({ generalCwd: cwd });
      expect(await readFile(join(cwd, "..", "settings.json"), "utf8")).toBe(
        oldSettings,
      );
      expect(await readFile(join(legacy, "settings.json"), "utf8")).toBe(
        oldSettings,
      );
    } finally {
      child.kill();
      await child.exited;
      await rm(home, {
        force: true,
        recursive: true,
        maxRetries: 5,
        retryDelay: 100,
      });
    }
  },
  15_000,
);

test.skipIf(process.platform !== "win32")(
  "Tauri restores each open workspace but not individually closed windows",
  async () => {
    const home = await mkdtemp(join(tmpdir(), "pig-window-restore-"));
    const launch = async (
      count: number,
      action?: "open-second" | "close-first" | "close-last",
    ) => {
      const child = Bun.spawn(
        [
          process.execPath,
          "--no-env-file",
          join(import.meta.dir, "tauri-host.ts"),
        ],
        {
          stdin: "pipe",
          stdout: "pipe",
          stderr: "inherit",
          cwd: home,
          env: {
            ...process.env,
            HOME: home,
            USERPROFILE: home,
            PIG_DESKTOP_CONFIG_DIR: join(home, "config"),
            PI_CODING_AGENT_DIR: join(home, "agent"),
            PI_CODING_AGENT_SESSION_DIR: join(home, "sessions"),
            PI_OFFLINE: "1",
          },
          timeout: 10_000,
        },
      );
      const send = (packet: unknown[]) => {
        child.stdin.write(`${JSON.stringify(packet)}\n`);
        child.stdin.flush();
      };
      const labels: string[] = [];
      const ids = new Map<string, string>();
      const attach = (label: string) => {
        labels.push(label);
        send(["attach", label, 1, { handle: 1, focused: true }]);
        send(["packet", label, 1, ["request", 1, "bootstrap"]]);
      };
      try {
        attach("pig-initial");
        if (action === "open-second") send(["open-more"]);
        const lines = createInterface({ input: Readable.from(child.stdout) });
        for await (const line of lines) {
          if (!line.startsWith("\x1e")) continue;
          const [kind, label, epoch, packet] = JSON.parse(line.slice(1));
          if (kind === "create") attach(label);
          else if (kind === "native") send(["nativeResult", label, true, null]);
          else if (kind === "packet" && packet[0] === "request")
            send(["packet", label, epoch, ["reply", packet[1], true, null]]);
          else if (kind === "packet" && packet[0] === "reply") {
            expect(packet.slice(0, 3)).toEqual(["reply", 1, true]);
            expect(packet[3].workspaceId).toBeString();
            ids.set(label, packet[3].workspaceId);
            if (ids.size === count) {
              if (action === "close-first" || action === "close-last")
                send(["windowEvent", "pig-initial", "close"]);
              send(["beforeQuit"]);
            }
          } else if (kind === "quit") {
            expect(labels).toHaveLength(count);
            return labels.map((label) => ids.get(label));
          }
        }
        throw new Error("Tauri host did not complete shutdown");
      } finally {
        child.kill();
        await child.exited;
      }
    };
    try {
      const ids = await launch(2, "open-second");
      expect(ids[0]).toBe("legacy");
      expect(ids[1]).not.toBe(ids[0]);
      expect(await launch(2, "close-first")).toEqual(ids);
      expect(await launch(1, "close-last")).toEqual([ids[1]]);
      expect(await launch(1)).toEqual([ids[1]]);
    } finally {
      await rm(home, {
        force: true,
        recursive: true,
        maxRetries: 5,
        retryDelay: 100,
      });
    }
  },
  30_000,
);
