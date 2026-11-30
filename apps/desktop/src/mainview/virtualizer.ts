import {
  elementScroll,
  observeElementOffset,
  observeElementRect,
  Virtualizer,
  type VirtualizerOptions,
} from "@tanstack/virtual-core";
import {
  type Accessor,
  createEffect,
  createMemo,
  createRenderEffect,
  createSignal,
  onSettled,
  untrack,
} from "solid-js";

type Options<T extends HTMLElement> = Omit<
  VirtualizerOptions<HTMLElement, T>,
  "scrollToFn" | "observeElementRect" | "observeElementOffset"
> &
  Partial<
    Pick<
      VirtualizerOptions<HTMLElement, T>,
      "scrollToFn" | "observeElementRect" | "observeElementOffset"
    >
  >;

/** Bind the shared core to this Solid owner, without an extra rendering root. */
export function createVirtualizer<T extends HTMLElement>(
  source: Accessor<Options<T>>,
) {
  // The core notifies synchronously while render-time options are applied.
  const [revision, notify] = createSignal(0, { ownedWrite: true });
  const [attached, setAttached] = createSignal<HTMLElement | null>(null);
  const options = createMemo(() => {
    const value = source();
    return {
      observeElementRect,
      observeElementOffset,
      scrollToFn: elementScroll,
      useAnimationFrameWithResizeObserver: true,
      ...value,
      onChange(instance: Virtualizer<HTMLElement, T>, sync: boolean) {
        value.onChange?.(instance, sync);
        notify((value) => value + 1);
      },
    };
  });
  const list = new Virtualizer<HTMLElement, T>(untrack(options));
  createRenderEffect(options, (value) => {
    list.setOptions(value);
    notify((value) => value + 1);
  });
  createEffect(revision, () => {
    list._willUpdate();
    list.measureElement(null);
    setAttached(list.scrollElement);
  });
  onSettled(() => list._didMount());
  const items = createMemo(() => {
    revision();
    return list.getVirtualItems();
  });
  const totalSize = createMemo(() => {
    revision();
    return list.getTotalSize();
  });
  return { list, items, totalSize, attached };
}
