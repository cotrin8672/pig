import { AppBridge } from "@modelcontextprotocol/ext-apps/app-bridge";
import { WIDGET_MAX_BYTES } from "../shared/widget";

export type McpWidgetData = { args: unknown; result: unknown };
type Transport = Parameters<AppBridge["connect"]>[0];
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const fits = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).byteLength <=
  WIDGET_MAX_BYTES;

/** Only the iframe owner may feed messages here, after checking source and origin. */
export function widgetAppBridge(
  data: () => McpWidgetData | undefined,
  send: (message: object) => void,
  unavailable: () => void,
) {
  const bridge = new AppBridge(
    null,
    { name: "PiG", version: "1" },
    {},
    {
      hostContext: {
        displayMode: "inline",
        availableDisplayModes: ["inline"],
        platform: "desktop",
      },
    },
  );
  let phase: "init" | "pending" | "ack" | "ready" | "closed" = "init";
  const transport: Transport = {
    async start() {},
    async close() {
      phase = "closed";
    },
    async send(message) {
      if (phase === "closed") return;
      if (phase === "pending") phase = "result" in message ? "ack" : "init";
      send(message);
    },
  };
  bridge.oninitialized = () => {
    const value = data();
    if (phase !== "ack" || !value) return;
    phase = "ready";
    const args = value.args;
    const raw = record(value.result) ? value.result : {};
    // Never forward SDK details, resource readers or top-level _meta.
    const result = {
      content: Array.isArray(raw.content) ? raw.content : [],
      ...(record(raw.structuredContent) && {
        structuredContent: raw.structuredContent,
      }),
      ...(raw.isError === true && { isError: true }),
    };
    void bridge
      .sendToolInput({ arguments: record(args) && fits(args) ? args : {} })
      .then(() =>
        phase === "ready"
          ? bridge.sendToolResult(
              fits(result) ? result : { content: [], isError: true },
            )
          : undefined,
      )
      .catch(() => {
        if (phase !== "closed") unavailable();
      });
  };
  return {
    connected: bridge.connect(transport),
    receive(message: Record<string, unknown>) {
      if (phase === "closed" || message.jsonrpc !== "2.0") return;
      const { id, method, params } = message;
      if (typeof method !== "string") return;
      if (
        (typeof id === "number" && Number.isSafeInteger(id)) ||
        (typeof id === "string" && id.length < 256)
      ) {
        if (phase === "init" && method === "ui/initialize" && record(params)) {
          phase = "pending";
          transport.onmessage?.({ jsonrpc: "2.0", id, method, params });
        } else {
          // Even SDK built-ins aren't part of the read-only widget capability.
          send({
            jsonrpc: "2.0",
            id,
            error: { code: -32601, message: "Method not available in PiG" },
          });
        }
      } else if (
        phase === "ack" &&
        method === "ui/notifications/initialized" &&
        !Object.hasOwn(message, "id")
      ) {
        transport.onmessage?.({ jsonrpc: "2.0", method });
      }
    },
    close() {
      phase = "closed";
      void bridge.close();
    },
  };
}
