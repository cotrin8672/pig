/** @jsxImportSource @solidjs/web */

import { JSX } from "@solidjs/web";
import { Accessor, createContext, createMemo } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { McpAppPreviewResult, McpAppRef } from "../shared/mcp-app";
import type { SessionAddress } from "../shared/runtime-contract";
import type { WidgetBlock } from "../shared/widget";
import type { McpWidgetData } from "./InteractiveWidgetFrame";
import { rpc } from "./rpc";
import { WidgetFrame } from "./WidgetFrame";
export const McpAppContext = createContext<
  Accessor<SessionAddress | undefined>
>(() => undefined);

/** Stable per epoch, so snapshot updates do not reload frames. */
export function McpAppScope(_props: {
  address: SessionAddress;
  children: JSX.Element;
}) {
  const value = createMemo(
    () => ({
      hostId: _props.address.hostId,
      sessionId: _props.address.sessionId,
      epoch: _props.address.epoch,
    }),
    {
      equals: (a, b) =>
        a.hostId === b.hostId &&
        a.sessionId === b.sessionId &&
        a.epoch === b.epoch,
    },
  );
  return <McpAppContext value={value}>{_props.children}</McpAppContext>;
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
        ...(interactive && {
          interactive: true,
        }),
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
export const McpAppPreview = function McpAppPreview(_props2: {
  address: SessionAddress;
  appRef: McpAppRef;
  toolCallId: string;
  data: McpWidgetData;
}) {
  const _value = createMemo(() => _props2.appRef);
  const block = createMemo<WidgetBlock>(() => ({
    id: _value().id,
    title: _value().title,
    source: "",
    format: "html",
    origin: "mcp",
    interactive: false,
    width: "regular",
  }));
  const resource = createMemo(
    () =>
      [
        _props2.address.hostId,
        _props2.address.sessionId,
        _props2.address.epoch,
        _props2.appRef.id,
        _props2.toolCallId,
      ] as const,
    { equals: shallow },
  );
  const read = createMemo(() => {
    const [hostId, sessionId, epoch, appId, toolCallId] = resource(),
      address = { hostId, sessionId, epoch };
    return async (interactive: boolean) =>
      (await load(address, appId, toolCallId, interactive)) ?? undefined;
  });
  return <WidgetFrame block={block()} load={read()} mcp={_props2.data} />;
};
