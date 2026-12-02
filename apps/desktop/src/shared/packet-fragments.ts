// Limits apply to one local host -> page transfer, never to remote or page -> host input.
export const MAX_LOGICAL_PACKET = 192 * 1024 * 1024;
export const FRAGMENT_UNITS = 512 * 1024;
export const FRAGMENT = "json-fragment";
export const FRAGMENT_ACK = "json-fragment-ack";
export const OVERSIZE_PACKET =
  "The desktop response exceeds the local transfer limit.";

/** Keep surrogate pairs together: Rust parses each fragment as an independent JSON string. */
export function* fragmentPacket(json: string, id: number) {
  for (let start = 0; start < json.length; ) {
    let end = Math.min(start + FRAGMENT_UNITS, json.length);
    const last = json.charCodeAt(end - 1);
    if (end < json.length && last >= 0xd800 && last <= 0xdbff) end--;
    yield [FRAGMENT, id, json.length, start, json.slice(start, end)] as const;
    start = end;
  }
}

/** Native channels are generation-specific and ordered. Never accept overlapping or missing parts. */
export function packetFragments() {
  let parts: string[] = [],
    size = 0,
    total = 0,
    transfer = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const reset = () => {
    clearTimeout(idle);
    parts = [];
    size = total = 0;
  };
  return {
    reset,
    push(packet: unknown[]) {
      const [, id, length, offset, part] = packet;
      if (
        offset === 0 &&
        typeof id === "number" &&
        Number.isSafeInteger(id) &&
        id > transfer
      ) {
        reset();
        transfer = id;
        total = Number(length);
      }
      if (
        id !== transfer ||
        !transfer ||
        typeof length !== "number" ||
        !Number.isSafeInteger(length) ||
        length < 1 ||
        length > MAX_LOGICAL_PACKET ||
        length !== total ||
        offset !== size ||
        typeof part !== "string" ||
        !part.length ||
        part.length > FRAGMENT_UNITS ||
        size + part.length > total ||
        (size + part.length < total && part.length < FRAGMENT_UNITS - 1)
      ) {
        reset();
        throw Error("Invalid desktop packet fragment");
      }
      parts.push(part);
      size += part.length;
      if (size !== total) {
        clearTimeout(idle);
        idle = setTimeout(reset, 15_000);
        return;
      }
      const complete = parts;
      reset();
      return complete;
    },
  };
}
