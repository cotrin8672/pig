import { createEffect, createMemo } from "solid-js";
import type { McpWidgetData, widgetAppBridge } from "./widget-app-bridge";
import { SIZE_MESSAGE } from "./widget-frame";

export type { McpWidgetData } from "./widget-app-bridge";
export function InteractiveWidgetFrame(props: {
  html: string;
  label: string;
  onHeight: (height: number) => void;
  onUnavailable: () => void;
  mcp?: McpWidgetData;
}) {
  let frame: HTMLIFrameElement | null = null;
  createEffect(
    createMemo(() => props.html),
    (html) => {
      const element = frame;
      if (!element || !html) return;
      let shell = true,
        disposed = false;
      let bridge: ReturnType<typeof widgetAppBridge> | undefined;
      const send = (message: object) =>
        element.contentWindow?.postMessage(message, "*");
      const unavailable = setTimeout(() => props.onUnavailable(), 2500);
      const receive = async (event: MessageEvent) => {
        if (
          event.source !== element.contentWindow ||
          event.origin !== "null" ||
          !event.data ||
          typeof event.data !== "object"
        )
          return;
        const message = event.data;
        if (shell) {
          if (message.type !== "pig:widget-ready") return;
          clearTimeout(unavailable);
          shell = false;
          if (props.mcp) {
            try {
              const { widgetAppBridge } = await import("./widget-app-bridge");
              if (disposed) return;
              bridge = widgetAppBridge(
                () => props.mcp,
                send,
                props.onUnavailable,
              );
              await bridge.connected;
            } catch {
              if (!disposed) props.onUnavailable();
              return;
            }
            if (disposed) return;
          }
          send({ type: "pig:widget-document", html });
          return;
        }
        if (
          message.type === SIZE_MESSAGE &&
          typeof message.height === "number" &&
          Number.isFinite(message.height)
        ) {
          props.onHeight(Math.min(message.height, 20_000));
        }
        bridge?.receive(message);
      };
      window.addEventListener("message", receive);
      element.src = "http://pig-widget.localhost/frame";
      return () => {
        disposed = true;
        bridge?.close();
        clearTimeout(unavailable);
        window.removeEventListener("message", receive);
      };
    },
  );
  return (
    // biome-ignore lint/a11y/useIframeTitle: Named via aria-label; native title tooltips are banned (lint:ui).
    <iframe
      ref={(_element) => (frame = _element)}
      aria-label={props.label}
      sandbox="allow-scripts"
    />
  );
}
