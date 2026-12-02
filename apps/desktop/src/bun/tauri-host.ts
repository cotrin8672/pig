import type { Pointer } from "bun:ffi";
import { dlopen, ptr } from "bun:ffi";
import { Console } from "node:console";
import { createWriteStream } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { desktopRpc } from "../shared/desktop-rpc";
import {
  FRAGMENT_ACK,
  FRAGMENT_UNITS,
  fragmentPacket,
  MAX_LOGICAL_PACKET,
  OVERSIZE_PACKET,
} from "../shared/packet-fragments";
import {
  type DesktopWindow,
  installDesktopPlatform,
  type WindowEvent,
} from "./desktop-platform";

// stdout belongs to the parent protocol. SDK and extension logging goes to stderr.
Object.assign(globalThis, { console: new Console(process.stderr) });
const maxFrameBody = 64 * 1024 * 1024 - 2; // Record separator and newline.
// fs.WriteStream uses asynchronous writes (unlike process.stdout on Windows pipes)
// and serializes partial writes across all windows and native control frames.
const output = createWriteStream("", { fd: 1, autoClose: false });
output.on("error", (error) =>
  console.error("Desktop output disconnected", error),
);
class OutputLane {
  tail: Promise<void> = Promise.resolve();
  ack?: { id: number; finish: (ok: boolean) => void };
  closed = false;
  close() {
    this.closed = true;
    this.ack?.finish(false);
  }
}
const controls = new OutputLane();
let reserved = 0;
let frames = 0;
let transfer = 0;
function line(json: string) {
  return new Promise<void>((resolve, reject) => {
    output.write(`\x1e${json}\n`, (error) =>
      error ? reject(error) : resolve(),
    );
  });
}
function write(frame: unknown[], lane = controls) {
  const packet = frame[0] === "packet";
  const message =
    packet && Array.isArray(frame[3]) && frame[3][0] === "message";
  const failure =
    packet &&
    Array.isArray(frame[3]) &&
    frame[3][0] === "reply" &&
    frame[3][2] === false;
  const limit =
    (message ? 1 : 2) * MAX_LOGICAL_PACKET +
    (!packet || failure ? maxFrameBody : 0);
  if (
    lane.closed ||
    output.destroyed ||
    reserved >= limit ||
    frames >= (message ? 2048 : failure || !packet ? 3072 : 2560)
  )
    throw Error("Desktop output queue unavailable");
  const body = JSON.stringify(packet ? frame[3] : frame);
  const prefix = packet
    ? `${JSON.stringify(frame.slice(0, 3)).slice(0, -1)},`
    : "";
  const length =
    Buffer.byteLength(body) + Buffer.byteLength(prefix) + Number(packet);
  if (length > (packet ? MAX_LOGICAL_PACKET : maxFrameBody))
    throw Error(OVERSIZE_PACKET);
  if (reserved + length > limit)
    throw Error("Desktop output queue unavailable");
  frames++;
  reserved += length;
  const done = lane.tail
    .then(async () => {
      if (lane.closed) throw Error("Window disconnected");
      if (!packet || length <= FRAGMENT_UNITS * 2)
        return line(packet ? `${prefix}${body}]` : body);
      const id = ++transfer,
        ack = Promise.withResolvers<boolean>();
      lane.ack = { id, finish: ack.resolve };
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        for (const part of fragmentPacket(body, id)) {
          if (lane.closed) throw Error("Window disconnected");
          await line(`${prefix}${JSON.stringify(part)}]`);
        }
        timer = setTimeout(() => ack.resolve(false), 30_000);
        if (!(await ack.promise))
          throw Error("Page could not receive the desktop packet");
      } finally {
        clearTimeout(timer);
        lane.ack = undefined;
      }
    })
    .finally(() => {
      frames--;
      reserved -= length;
    });
  lane.tail = done.catch(() => {});
  return done;
}

type Flags = {
  handle: number;
  maximized: boolean;
  minimized: boolean;
  focused: boolean;
};
type AttachedWindow = {
  update(event: WindowEvent, flags?: Flags): void;
  attach(generation: number, flags: Flags): void;
  packet(generation: number, data: unknown): void;
};
const windows = new Map<string, AttachedWindow>();
const pending = new Map<number, (ok: boolean, value: unknown) => void>();
let nativeSequence = 0;
function native<T>(method: string, ...args: unknown[]) {
  const id = ++nativeSequence;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => finish(false, "Native operation timed out."),
      300_000,
    );
    function finish(ok: boolean, value: unknown) {
      clearTimeout(timer);
      pending.delete(id);
      if (ok) resolve(value as T);
      else reject(new Error(String(value)));
    }
    pending.set(id, finish);
    try {
      void write(["native", id, method, args]).catch((error) =>
        finish(false, error),
      );
    } catch (error) {
      finish(false, error);
    }
  });
}
const run = (method: string, ...args: unknown[]) =>
  void native(method, ...args).catch(console.error);
let beforeQuit: (() => boolean) | undefined;

// The shell result is synchronous: OAuth must distinguish a failed URL hand-off.
const shell = dlopen("shell32.dll", {
  ShellExecuteW: {
    args: ["ptr", "ptr", "ptr", "ptr", "ptr", "i32"],
    returns: "i64",
  },
});
const wide = (text: string) => Buffer.from(`${text}\0`, "utf16le");
const openVerb = wide("open");
function openInShell(target: string) {
  const value = wide(target);
  return (
    shell.symbols.ShellExecuteW(
      null,
      ptr(openVerb),
      ptr(value),
      null,
      null,
      1,
    ) > 32
  );
}

// Rust opens the first WebView while this process initializes the SDK.
// Its attach and bootstrap frames wait in stdin until the handlers exist.
let initialWindow = true;
installDesktopPlatform({
  downloads: process.env.PIG_TAURI_DOWNLOADS ?? join(homedir(), "Downloads"),
  version: process.env.PIG_TAURI_VERSION ?? "—",
  installerUpdater:
    process.env.PIG_TAURI_INSTALLER === "1"
      ? {
          check: (nightly) => native("updateCheck", nightly),
          prepare: (nightly, version) =>
            native("updatePrepare", nightly, version),
          install: () => native("updateInstall"),
        }
      : undefined,
  createWindow(requestedId, offset, handlers): DesktopWindow {
    const alreadyOpen = initialWindow;
    initialWindow = false;
    const id = alreadyOpen ? "pig-initial" : requestedId;
    const events = new Map<WindowEvent, () => void>();
    let flags: Flags | undefined;
    let generation = 0;
    let lane = new OutputLane();
    let alive = true;
    const createRpc = () => {
      const epoch = generation;
      const owner = lane;
      return desktopRpc<"bun", "webview">(handlers, async (packet) => {
        if (!epoch || epoch !== generation)
          throw new Error("Window disconnected.");
        try {
          return await write(["packet", id, epoch, packet], owner);
        } catch (error) {
          // Report delivery failure with the same ID; never repeat the original operation.
          if (owner.closed || packet[0] !== "reply" || !packet[2]) throw error;
          return write(
            [
              "packet",
              id,
              epoch,
              [
                "reply",
                packet[1],
                false,
                error instanceof Error
                  ? error.message
                  : "Desktop delivery failed",
              ],
            ],
            owner,
          );
        }
      });
    };
    let rpc = createRpc();
    windows.set(id, {
      attach(next, state) {
        if (generation) events.get("navigate")?.();
        lane.close();
        lane = new OutputLane();
        rpc.close();
        generation = next;
        rpc = createRpc();
        flags = state;
        events.get(state.focused ? "focus" : "blur")?.();
        events.get("ready")?.();
      },
      packet(epoch, value) {
        if (epoch !== generation) return;
        if (Array.isArray(value) && value[0] === FRAGMENT_ACK) {
          if (lane.ack && lane.ack.id === value[1])
            lane.ack.finish(value[2] === true);
        } else void rpc.receive(value);
      },
      update(event, state) {
        if (state) flags = state;
        if (event === "close") {
          alive = false;
          lane.close();
          rpc.close();
          windows.delete(id);
        }
        events.get(event)?.();
      },
    });
    if (!alreadyOpen) void write(["create", id, offset]).catch(console.error);
    return {
      get ptr() {
        return (flags?.handle ?? null) as Pointer | null;
      },
      isAlive: () => alive,
      isMaximized: () => flags?.maximized ?? false,
      isMinimized: () => flags?.minimized ?? false,
      minimize: () => run("minimize", id),
      toggleMaximize: () => run("toggleMaximize", id),
      close: () => run("close", id),
      applyBackdrop: (appearance) =>
        native<void>("backdrop", id, appearance.backdrop),
      on(event, callback) {
        events.set(event, callback);
      },
      send(name, payload) {
        if (!generation || !alive) throw Error("Window disconnected.");
        // Propagate synchronous admission/size failures to this client's delta encoder.
        return write(
          ["packet", id, generation, ["message", name, payload]],
          lane,
        );
      },
      flushDrafts: () =>
        generation && alive ? rpc.request.flushDrafts() : Promise.resolve(),
    };
  },
  onBeforeQuit(handler) {
    beforeQuit = handler;
  },
  quit() {
    void write(["quit"]).catch(console.error);
  },
  async choosePath(kind) {
    return (await native<string | null>("pick", kind)) ?? undefined;
  },
  showMessageBox: (input) => native<number>("dialog", input),
  showMenu(items, choose) {
    void native<string | null>("menu", items)
      .then((item) => {
        if (item) choose(item);
      })
      .catch(console.error);
  },
  showNotification: (body) => run("notify", body),
  openExternal(url) {
    if (typeof url !== "string") return false;
    try {
      const parsed = new URL(url);
      return (
        ["http:", "https:"].includes(parsed.protocol) &&
        !parsed.username &&
        !parsed.password &&
        openInShell(parsed.href)
      );
    } catch {
      return false;
    }
  },
  openPath: openInShell,
  showItemInFolder(path) {
    const explorer = join(
      process.env.SystemRoot ?? "C:\\Windows",
      "explorer.exe",
    );
    Bun.spawn([explorer, "/select,", path], {
      stdout: "ignore",
      stderr: "ignore",
      windowsHide: true,
    }).unref();
  },
  clipboardReadText: () => native<string | null>("clipboardRead"),
  clipboardWriteText: (text) => native<void>("clipboardWrite", text),
});

const { openWindow, remoteRequest } = await import("./app");
const { initPairing } = await import("./pairing");
initPairing(remoteRequest);
const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
input.on("line", (line) => {
  try {
    const [kind, a, b, c] = JSON.parse(line);
    if (kind === "attach") windows.get(a)?.attach(b, c);
    else if (kind === "packet") windows.get(a)?.packet(b, c);
    else if (kind === "windowEvent") windows.get(a)?.update(b, c);
    else if (kind === "nativeResult") pending.get(a)?.(b, c);
    else if (kind === "open-more") openWindow();
    else if (kind === "beforeQuit" && beforeQuit?.())
      void write(["quit"]).catch(console.error);
  } catch (error) {
    console.error("Invalid Tauri host frame:", error);
  }
});
// Do not leave this host running if Tauri is forcibly terminated.
input.on("close", () => process.exit(0));
