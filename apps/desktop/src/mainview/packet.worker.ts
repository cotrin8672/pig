import { packetFragments } from "../shared/packet-fragments";

const fragments = packetFragments();
self.onmessage = (event: MessageEvent<unknown[]>) => {
  try {
    const parts = fragments.push(event.data);
    if (parts) self.postMessage({ packet: JSON.parse(parts.join("")) });
  } catch {
    self.postMessage({ error: "Invalid fragmented desktop packet" });
  }
};
