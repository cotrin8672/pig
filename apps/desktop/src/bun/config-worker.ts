import {
  MessageChannel,
  parentPort,
  receiveMessageOnPort,
  workerData,
} from "node:worker_threads";
import type { SessionActionRequest } from "../../../../packages/config/src";
import { AdapterRuntime } from "./adapter-runtime";
import type { AdapterBackend } from "./adapter-source";
import { validateConfig } from "./config-loader";

if (!parentPort) throw Error("Missing config worker port");
const port = parentPort;
const { url, session } = workerData;
const config = validateConfig((await import(url)).default);
if (!session) {
  port.postMessage({
    kind: "ready",
    value: {
      keymaps: config.keymaps,
      sessionAdapters: config.sessionAdapters?.map((a) => a.id),
      toolViews: config.toolViews?.map((v) => v.id),
    },
  });
} else {
  const blocked = workerData.blocked as string[];
  // Preserve the original duplicate-id rule across the built-in/worker boundary.
  config.sessionAdapters = config.sessionAdapters?.map((adapter) =>
    blocked.includes(adapter.id)
      ? {
          id: adapter.id,
          connect() {
            throw Error("DUPLICATE_ADAPTER_ID");
          },
        }
      : adapter,
  );
  // Only the adapter thread waits for a synchronous SDK read. The host never waits on Atomics.
  function read<T>(op: string, arg?: unknown): T {
    const { port1, port2 } = new MessageChannel();
    const flag = new Int32Array(new SharedArrayBuffer(4));
    try {
      port.postMessage({ kind: "source", op, arg, port: port2, flag }, [port2]);
      if (Atomics.wait(flag, 0, 0, 10_000) === "timed-out")
        throw Error("Adapter source timed out");
      const reply = receiveMessageOnPort(port1)?.message;
      if (!reply || reply.error !== undefined)
        throw Error(reply?.error ?? "Adapter source disconnected");
      return reply.value;
    } finally {
      port1.close();
    }
  }
  let seq = 0;
  const listeners = new Map<
    number,
    { callback: (value: unknown) => void; failed?: (error: Error) => void }
  >();
  function subscribe<T>(
    op: string,
    callback: (value: T) => void,
    channel?: string,
    failed?: (error: Error) => void,
  ) {
    const id = ++seq;
    listeners.set(id, { callback: (value) => callback(value as T), failed });
    read("listen", { id, op, channel });
    return () => {
      listeners.delete(id);
      port.postMessage({ kind: "unlisten", id });
    };
  }
  const invocations = new Map<
    number,
    ReturnType<typeof Promise.withResolvers<void>>
  >();
  const backend: AdapterBackend = {
    session,
    entries: (scope) => read("entries", scope),
    tools: () => read("tools"),
    commands: () => read("commands"),
    isStreaming: () => read("streaming"),
    assertCurrent() {},
    subscribe: (cb) => subscribe("change", cb),
    onEvent: (cb, failed) => subscribe("event", cb, undefined, failed),
    onBus: (channel, cb, failed) => subscribe("bus", cb, channel, failed),
    emit: (channel, data) => read("emit", { channel, data }),
    invoke(command) {
      const id = ++seq,
        done = Promise.withResolvers<void>();
      invocations.set(id, done);
      port.postMessage({ kind: "invoke", id, command });
      return done.promise;
    },
  };
  let scheduled = false;
  const runtime = new AdapterRuntime(config, backend, () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      port.postMessage({ kind: "state", value: runtime.snapshot() });
    });
  });
  port.on("message", async (message) => {
    switch (message.kind) {
      case "ping":
        port.postMessage({ kind: "pong" });
        break;
      case "event":
        try {
          const listener = listeners.get(message.id);
          if (message.error !== undefined)
            listener?.failed?.(Error(message.error));
          else listener?.callback(message.value);
        } finally {
          port.postMessage({ kind: "consumed" });
        }
        break;
      case "result": {
        const done = invocations.get(message.id);
        invocations.delete(message.id);
        if (message.error !== undefined) done?.reject(Error(message.error));
        else done?.resolve();
        break;
      }
      case "action":
        try {
          await runtime.invoke({
            ...(message.request as SessionActionRequest),
            generation: runtime.generation,
          });
          port.postMessage({ kind: "result", id: message.id });
        } catch (error) {
          port.postMessage({
            kind: "result",
            id: message.id,
            error: error instanceof Error ? error.message : String(error),
          });
        }
        break;
      case "dispose":
        await runtime.dispose();
        port.postMessage({ kind: "disposed" });
    }
  });
  runtime.start();
  await Promise.resolve();
  port.postMessage({ kind: "ready", value: runtime.snapshot() });
}
