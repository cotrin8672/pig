import { expect, test } from "bun:test";
import { WIDGET_MAX_BYTES } from "../shared/widget";
import { widgetAppBridge } from "./widget-app-bridge";

test("read-only AppBridge negotiates once and sends only bounded public tool data", async () => {
  for (const oversized of [false, true]) {
    const messages: object[] = [];
    const sentResult = Promise.withResolvers<void>();
    const ready = Promise.withResolvers<void>();
    const text = oversized ? "x".repeat(WIDGET_MAX_BYTES) : "ok";
    const frame = widgetAppBridge(
      () => ({
        args: { text },
        result: {
          content: [{ type: "text", text }],
          _meta: { private: true },
          details: "private",
        },
      }),
      (message) => {
        messages.push(message);
        if ("result" in message) ready.resolve();
        if (
          "method" in message &&
          message.method === "ui/notifications/tool-result"
        )
          sentResult.resolve();
      },
      () => sentResult.reject(new Error("bridge unavailable")),
    );
    try {
      await frame.connected;
      const ack = { jsonrpc: "2.0", method: "ui/notifications/initialized" };
      frame.receive(ack);
      expect(messages).toHaveLength(0);
      frame.receive({
        jsonrpc: "2.0",
        id: 1,
        method: "ui/initialize",
        params: {
          protocolVersion: "2026-01-26",
          appCapabilities: {},
          appInfo: { name: "fixture", version: "1" },
        },
      });
      await ready.promise;
      expect(messages[0]).toMatchObject({
        result: { hostCapabilities: {}, protocolVersion: "2026-01-26" },
      });
      frame.receive(ack);
      frame.receive(ack);
      await sentResult.promise;
      expect(messages.slice(1)).toEqual([
        {
          jsonrpc: "2.0",
          method: "ui/notifications/tool-input",
          params: { arguments: oversized ? {} : { text } },
        },
        {
          jsonrpc: "2.0",
          method: "ui/notifications/tool-result",
          params: oversized
            ? { content: [], isError: true }
            : { content: [{ type: "text", text }] },
        },
      ]);
      for (const method of [
        "tools/call",
        "resources/read",
        "ui/open-link",
        "ui/initialize",
      ]) {
        frame.receive({ jsonrpc: "2.0", id: 2, method, params: {} });
        expect(messages.at(-1)).toMatchObject({
          id: 2,
          error: { code: -32601 },
        });
      }
    } finally {
      frame.close();
    }
  }
});
