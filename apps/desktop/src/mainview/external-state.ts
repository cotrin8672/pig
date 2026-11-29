import { type Accessor, createMemo, createSignal, onSettled } from "solid-js";

/** Subscribe to mutable runtime controllers without copying their state. */
export function createExternal<T>(
  subscribe: (notify: () => void) => () => void,
  read: () => T,
): Accessor<T> {
  const [version, tick] = createSignal(0);
  onSettled(() => {
    const stop = subscribe(() => tick((value) => value + 1));
    tick((value) => value + 1);
    return stop;
  });
  return createMemo(
    () => {
      version();
      return read();
    },
    { equals: false },
  );
}
