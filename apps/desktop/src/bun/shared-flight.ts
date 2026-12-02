/** Cancel shared I/O only when its last consumer leaves. Settlement means the
 * producer has actually finished, including its cleanup. */
export function sharedFlight<T>(start: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController();
  const done = start(controller.signal);
  let consumers = 0;
  return {
    done,
    async join(signal?: AbortSignal) {
      consumers++;
      let left = false;
      const leave = () => {
        if (left) return;
        left = true;
        if (!--consumers && signal?.aborted) controller.abort(signal.reason);
      };
      signal?.addEventListener("abort", leave, { once: true });
      if (signal?.aborted) leave();
      try {
        const result = await done;
        signal?.throwIfAborted();
        return result;
      } finally {
        signal?.removeEventListener("abort", leave);
        leave();
      }
    },
  };
}
