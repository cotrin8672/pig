import { expect, test } from "bun:test";
import { packetDelivery } from "./packet-delivery";

test("a lost native acknowledgement does not block the next delivery or replay the original", async () => {
  const received: unknown[] = [];
  const send = packetDelivery(
    Promise.resolve(1),
    async (_, packet) => {
      received.push(packet);
      if (packet === 1) await new Promise(() => {});
    },
    20,
  );
  await expect(send(1)).rejects.toThrow("timed out");
  await send(2);
  expect(received).toEqual([1, 2]);
});
