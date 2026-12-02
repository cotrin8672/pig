import type { JSX } from "@solidjs/web";
import { type Accessor, createContext, createMemo } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { McpAppPreviewResult, McpAppRef } from "../shared/mcp-app";
import type { SessionAddress } from "../shared/runtime-contract";
import type { WidgetBlock } from "../shared/widget";
import { sameAddress } from "./chat-snapshot";
import type { McpWidgetData } from "./InteractiveWidgetFrame";
import { rpc } from "./rpc";
import { WidgetFrame } from "./WidgetFrame";
export const McpAppContext = createContext<
  Accessor<SessionAddress | undefined>
>(() => undefined);

/** Stable per epoch, so snapshot updates do not reload frames. */
export function McpAppScope(props: {
  address: SessionAddress;
  children: JSX.Element;
}) {
  const value = createMemo(
    () => ({
      hostId: props.address.hostId,
      sessionId: props.address.sessionId,
      epoch: props.address.epoch,
    }),
    {
      equals: sameAddress,
    },
  );
  return <McpAppContext value={value}>{props.children}</McpAppContext>;
}

/** Scrolling back reuses HTML instead of asking the host again. */
const MAX_CACHED = 32;
const cache = new Map<string, Promise<McpAppPreviewResult>>();
function load(
  address: SessionAddress,
  appId: string,
  toolCallId: string,
  interactive: boolean,
) {
  const key = JSON.stringify([
    address.hostId,
    address.sessionId,
    address.epoch,
    appId,
    toolCallId,
    interactive,
  ]);
  let html = cache.get(key);
  if (!html) {
    html = rpc.request
      .getMcpAppPreview({
        ...address,
        appId,
        toolCallId,
        ...(interactive && { interactive: true }),
      })
      .catch(() => null);
    // Failures are not cached, so Retry asks again.
    const flight = html;
    void flight.then((value) => {
      if (!value && cache.get(key) === flight) cache.delete(key);
    });
  } else cache.delete(key);
  cache.set(key, html);
  while (cache.size > MAX_CACHED)
    cache.delete(cache.keys().next().value as string);
  return html;
}
export const McpAppPreview = function McpAppPreview(props: {
  address: SessionAddress;
  appRef: McpAppRef;
  toolCallId: string;
  data: McpWidgetData;
}) {
  const appRef = createMemo(() => props.appRef);
  const block = createMemo<WidgetBlock>(() => ({
    id: appRef().id,
    title: appRef().title,
    source: "",
    format: "html",
    origin: "mcp",
    interactive: false,
    width: "regular",
  }));
  const resource = createMemo(
    () =>
      [
        props.address.hostId,
        props.address.sessionId,
        props.address.epoch,
        appRef().id,
        props.toolCallId,
      ] as const,
    { equals: shallow },
  );
  const read = createMemo(() => {
    const [hostId, sessionId, epoch, appId, toolCallId] = resource(),
      address = { hostId, sessionId, epoch };
    return async (interactive: boolean) =>
      (await load(address, appId, toolCallId, interactive)) ?? undefined;
  });
  return <WidgetFrame block={block()} load={read()} mcp={props.data} />;
};
