/** Serialize native acceptance only. Expired queue entries must never run later. */
export function packetDelivery(
  connect: Promise<number>,
  send: (
    generation: number,
    packet: unknown,
    deadline: number,
  ) => Promise<unknown>,
  timeout = 15_000,
) {
  let generation: number | undefined;
  let connectTimer: ReturnType<typeof setTimeout>;
  const ready = Promise.race([
    connect.then((value) => (generation = value)),
    new Promise<never>((_, reject) => {
      connectTimer = setTimeout(
        () => reject(Error("Desktop connection timed out")),
        timeout,
      );
    }),
  ]).finally(() => clearTimeout(connectTimer));
  void ready.catch(() => {});
  let tail: Promise<unknown> = Promise.resolve(),
    pending = 0;
  return (packet: unknown) => {
    if (pending >= 512)
      return Promise.reject(Error("Desktop delivery queue full"));
    pending++;
    const deadline = Date.now() + timeout;
    let timer: ReturnType<typeof setTimeout>;
    const expired = Error("Desktop packet delivery timed out");
    const delivered = Promise.race([
      tail
        .then(() => generation ?? ready)
        .then((generation) => {
          if (Date.now() >= deadline) throw expired;
          return send(generation, packet, deadline);
        }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(expired), timeout);
      }),
    ]).finally(() => {
      clearTimeout(timer);
      pending--;
    });
    tail = delivered.catch(() => {});
    return delivered;
  };
}
