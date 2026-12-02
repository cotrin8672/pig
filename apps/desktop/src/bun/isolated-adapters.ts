import { Worker } from "node:worker_threads";
import type {
  PigConfig,
  SessionActionRequest,
  SessionUIState,
} from "../../../../packages/config/src";
import type { AdapterRuntime } from "./adapter-runtime";
import type { AdapterBackend } from "./adapter-source";
import { ConfigLoader, withConfigBundle } from "./config-loader";

type Description = {
  keymaps?: PigConfig["keymaps"];
  sessionAdapters?: string[];
  toolViews?: string[];
  bytes?: Uint8Array;
};
const entry = new URL(
  import.meta.url.endsWith(".ts") ? "./config-worker.ts" : "./config-worker.js",
  import.meta.url,
);
const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
const deadline = 10_000;

export function isolatedConfig(file: string, timeout = deadline) {
  return new ConfigLoader<Description>(file, {}, async (url, bytes) => {
    const worker = new Worker(entry, { workerData: { url } });
    try {
      const value = await new Promise<Description>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(Error("Config evaluation timed out")),
          timeout,
        );
        worker.once("exit", () => {
          clearTimeout(timer);
          reject(Error("Config worker exited"));
        });
        worker.once("error", reject);
        worker.on("message", (msg) => {
          if (msg?.kind === "ready") {
            clearTimeout(timer);
            resolve(msg.value);
          }
        });
      });
      return { ...value, bytes };
    } finally {
      await worker.terminate();
    }
  });
}

/** Keep built-in bus callbacks (which may carry functions) in the SDK host.
 * User adapters and tool views own a separate event loop for this session only. */
export class IsolatedAdapters {
  private worker?: Worker;
  private stopped = false;
  private state?: SessionUIState;
  private error?: string;
  private stops = new Map<number, () => void>();
  private seq = 0;
  private invokes = 0;
  private actions = new Map<
    number,
    ReturnType<typeof Promise.withResolvers<void>>
  >();
  private watch?: ReturnType<typeof setInterval>;
  constructor(
    private builtins: AdapterRuntime,
    private loader: ReturnType<typeof isolatedConfig>,
    private backend: AdapterBackend,
    private changed: () => void,
    private timeout = deadline,
    private blocked: string[] = [],
  ) {}
  get busy() {
    return this.builtins.busy || !!this.actions.size || this.invokes > 0;
  }
  snapshot(): SessionUIState {
    const base = this.builtins.snapshot();
    if (this.state) {
      base.commands.push(...this.state.commands);
      base.views.push(...this.state.views);
      base.keymaps.push(...this.state.keymaps);
      base.diagnostics.push(...this.state.diagnostics);
      if (this.state.toolCards) base.toolCards = this.state.toolCards;
    }
    if (this.error)
      base.diagnostics.push({ adapterId: "config", message: this.error });
    return base;
  }
  async start(signal?: AbortSignal) {
    this.builtins.start();
    const { bytes, sessionAdapters, toolViews } = this.loader.config;
    if (!bytes || !(sessionAdapters?.length || toolViews?.length)) return;
    const cancel = () => this.dispose();
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      signal?.throwIfAborted();
      await withConfigBundle(this.loader.file, bytes, (url) =>
        this.launch(url),
      );
    } catch (error) {
      this.fail(error);
    } finally {
      signal?.removeEventListener("abort", cancel);
    }
  }
  private launch(url: string) {
    if (this.stopped) return Promise.resolve();
    const worker = new Worker(entry, {
      workerData: { url, session: this.backend.session, blocked: this.blocked },
    });
    this.worker = worker;
    const ready = Promise.withResolvers<void>();
    let missed = 0,
      backlog = 0;
    const interval = Math.min(1000, this.timeout / 4);
    this.watch = setInterval(() => {
      // Count unanswered probes, not wall time spent asleep.
      if (missed++ * interval >= this.timeout)
        this.fail(Error("Session adapter stopped responding"));
      else worker.postMessage({ kind: "ping" });
    }, interval);
    worker.on("error", (error) => {
      ready.reject(error);
      this.fail(error);
    });
    worker.once("exit", () => {
      const error = Error("Session adapter exited");
      ready.reject(error);
      if (!this.stopped) this.fail(error);
    });
    const event = (id: number, value?: unknown) => {
      if (this.stopped) return;
      try {
        if (++backlog > 1000) throw Error("Adapter event backlog exceeded");
        try {
          worker.postMessage({ kind: "event", id, value });
        } catch (error) {
          worker.postMessage({ kind: "event", id, error: messageOf(error) });
        }
      } catch (error) {
        this.fail(error);
      }
    };
    worker.on("message", async (msg) => {
      if (this.stopped) {
        if (msg.kind === "disposed") void worker.terminate();
        return;
      }
      try {
        switch (msg.kind) {
          case "source": {
            const { op, arg, port, flag } = msg;
            try {
              this.backend.assertCurrent();
              let value: unknown;
              switch (op) {
                case "tools":
                  value = this.backend.tools();
                  break;
                case "commands":
                  value = this.backend.commands();
                  break;
                case "entries":
                  value = this.backend.entries(arg);
                  break;
                case "streaming":
                  value = this.backend.isStreaming();
                  break;
                case "emit":
                  this.backend.emit(arg.channel, arg.data);
                  break;
                case "listen": {
                  const cb = (v?: unknown) => event(arg.id, v);
                  const stop =
                    arg.op === "change"
                      ? this.backend.subscribe(cb)
                      : arg.op === "event"
                        ? this.backend.onEvent(cb)
                        : this.backend.onBus(arg.channel, cb);
                  this.stops.set(arg.id, stop);
                  break;
                }
                default:
                  throw Error("Unknown adapter source");
              }
              port.postMessage({ value });
            } catch (error) {
              port.postMessage({ error: messageOf(error) });
            } finally {
              Atomics.store(flag, 0, 1);
              Atomics.notify(flag, 0);
              port.close();
            }
            break;
          }
          case "pong":
            missed = 0;
            break;
          case "consumed":
            backlog--;
            break;
          case "unlisten":
            this.stops.get(msg.id)?.();
            this.stops.delete(msg.id);
            break;
          case "ready":
          case "state":
            this.state = msg.value;
            this.changed();
            if (msg.kind === "ready") ready.resolve();
            break;
          case "result": {
            const action = this.actions.get(msg.id);
            if (msg.error !== undefined) action?.reject(Error(msg.error));
            else action?.resolve();
            break;
          }
          case "invoke":
            this.invokes++;
            try {
              await this.backend.invoke(msg.command);
              if (!this.stopped)
                worker.postMessage({ kind: "result", id: msg.id });
            } catch (error) {
              if (!this.stopped)
                worker.postMessage({
                  kind: "result",
                  id: msg.id,
                  error: messageOf(error),
                });
            } finally {
              this.invokes--;
              this.changed();
            }
            break;
        }
      } catch (error) {
        ready.reject(error);
        this.fail(error);
      }
    });
    return ready.promise;
  }
  async invoke(request: SessionActionRequest) {
    if (request.generation !== this.builtins.generation)
      throw Error("STALE_GENERATION");
    if (!this.loader.config.sessionAdapters?.includes(request.adapterId))
      return this.builtins.invoke(request);
    if (this.stopped || !this.worker) throw Error("ADAPTER_UNAVAILABLE");
    const id = ++this.seq,
      done = Promise.withResolvers<void>();
    this.actions.set(id, done);
    const timer = setTimeout(
      () => this.fail(Error("Adapter command timed out")),
      300_000,
    );
    try {
      this.worker.postMessage({ kind: "action", id, request });
      await done.promise;
    } finally {
      clearTimeout(timer);
      this.actions.delete(id);
      this.changed();
    }
  }
  private stop(error: unknown) {
    clearInterval(this.watch);
    this.stopped = true;
    for (const stop of this.stops.values()) stop();
    this.stops.clear();
    for (const action of this.actions.values()) action.reject(error);
    this.actions.clear();
    this.state = undefined;
  }
  private fail(error: unknown) {
    if (this.stopped) return;
    this.error = messageOf(error);
    this.stop(error);
    void this.worker?.terminate();
    this.changed();
  }
  dispose() {
    this.builtins.dispose();
    if (this.stopped) return;
    this.stop(Error("ADAPTER_DISPOSED"));
    const worker = this.worker;
    if (worker) {
      const timer = setTimeout(() => void worker.terminate(), 1000);
      worker.once("exit", () => clearTimeout(timer));
      worker.postMessage({ kind: "dispose" });
    }
  }
}
