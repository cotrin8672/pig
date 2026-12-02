import { Channel, invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { desktopRpc, type RpcHandlers } from "../shared/desktop-rpc";
import { FRAGMENT, FRAGMENT_ACK } from "../shared/packet-fragments";
import PacketWorker from "./packet.worker?worker&inline";
import { packetDelivery } from "./packet-delivery";

export function createRendererRpc(handlers: RpcHandlers<"webview">) {
  const channel = new Channel<unknown>();
  const deliver = packetDelivery(
    invoke<number>("pig_connect", { channel }),
    (generation, packet, deadline) =>
      invoke("pig_packet", { generation, packet, deadline }),
  );
  const rpc = desktopRpc<"webview", "bun">(handlers, deliver);
  let parser: Worker | undefined,
    last = 0,
    idle: ReturnType<typeof setTimeout> | undefined;
  const finish = (ok: boolean) => {
    clearTimeout(idle);
    parser?.terminate();
    parser = undefined;
    void deliver([FRAGMENT_ACK, last, ok]).catch(console.error);
  };
  channel.onmessage = (packet) => {
    if (!Array.isArray(packet) || packet[0] !== FRAGMENT) {
      void rpc.receive(packet);
      return;
    }
    const [, id, , offset] = packet;
    try {
      if (offset === 0 && Number.isSafeInteger(id) && id > last) {
        if (parser) finish(false);
        last = id;
        const owner = new PacketWorker();
        parser = owner;
        owner.onmessage = ({ data }) => {
          if (owner !== parser) return;
          if (!Array.isArray(data?.packet)) {
            finish(false);
            return;
          }
          // Order packet dispatch, not handler completion (a handler can issue another RPC).
          void rpc.receive(data.packet);
          finish(true);
        };
        owner.onerror = owner.onmessageerror = () => {
          if (owner === parser) finish(false);
        };
      }
      if (!parser || id !== last) return;
      clearTimeout(idle);
      idle = setTimeout(() => finish(false), 15_000);
      parser.postMessage(packet);
    } catch {
      finish(false);
    }
  };
  const native = getCurrentWindow();
  window.addEventListener("mousedown", (event) => {
    if (
      event.button === 0 &&
      event.detail === 1 &&
      event.target instanceof Element &&
      event.target.closest(".window-drag-region") &&
      !event.target.closest(".window-no-drag")
    )
      void native.startDragging().catch(console.error);
  });
  return rpc;
}
