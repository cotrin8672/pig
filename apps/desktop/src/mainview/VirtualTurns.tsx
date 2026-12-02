import { dynamic, type JSX } from "@solidjs/web";
import {
  defaultRangeExtractor,
  observeElementOffset,
} from "@tanstack/virtual-core";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onSettled,
  untrack,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { ThreadView } from "./thread-scroll";
import { createVirtualizer } from "./virtualizer";
export function VirtualTurns(props: {
  keys: string[];
  renderRow: (props: { rowKey: string }) => JSX.Element;
  thread: {
    current: HTMLElement | null;
  };
  target?: string;
  follow?: Pick<ThreadView, "follow" | "reading">;
  inlineLimit?: number;
}) {
  // Keep row keys, measurements and selected text when a live chat reaches the limit.
  const virtual = createMemo<boolean>(
    (previous) => previous || props.keys.length > (props.inlineLimit ?? 0),
  );
  const startedVirtual = untrack(virtual);
  const [selection, pin] = createSignal<{ anchor: string; focus: string }>();
  const [extending, setExtending] = createSignal(false);
  const anchor = createMemo(() => {
    const value = selection();
    return value ? props.keys.indexOf(value.anchor) : -1;
  });
  const focus = createMemo(() => {
    const value = selection();
    return value ? props.keys.indexOf(value.focus) : -1;
  });
  // The parent attaches its thread ref after children's layout effects on mount.
  const [scrollElement, setScrollElement] = createSignal<HTMLElement | null>(
    null,
  );
  createEffect(
    createMemo(() => props.thread, { equals: Object.is }),
    (thread) => {
      setScrollElement(thread.current);
    },
  );
  const {
    list,
    items: virtualItems,
    totalSize,
    attached,
  } = createVirtualizer<HTMLDivElement>(() => {
    const keys = props.keys,
      element = scrollElement(),
      firstSelected = anchor(),
      lastSelected = focus(),
      selecting = extending();
    return {
      count: keys.length,
      getScrollElement: () => element,
      observeElementOffset(instance, notify) {
        // Inline rows may already have restored their native viewport before we attach.
        if (instance.scrollElement)
          notify(instance.scrollElement.scrollTop, false);
        return observeElementOffset(instance, notify);
      },
      // Rounding every wrapped row accumulates enough error to drop tail following.
      measureElement: (row, entry) =>
        entry?.borderBoxSize[0]?.blockSize ??
        row.getBoundingClientRect().height,
      estimateSize: () => 160,
      getItemKey: (index) => keys[index],
      overscan: 5,
      // ChatLayout owns tail following for the full transcript. Keep the
      // virtualizer's keyed anchor for readers, not for a following viewport.
      anchorTo: virtual() && !props.follow?.follow ? "end" : "start",
      followOnAppend: virtual() && !props.follow,
      rangeExtractor(range) {
        const visible = defaultRangeExtractor(range);
        if (firstSelected < 0) return visible;
        const first = Math.min(
          firstSelected,
          lastSelected < 0 ? firstSelected : lastSelected,
          selecting ? visible[0] : firstSelected,
        );
        const last = Math.max(
          firstSelected,
          lastSelected,
          selecting ? visible[visible.length - 1] : firstSelected,
        );
        const result: number[] = [];
        for (let i = first; i <= last && i < visible[0]; i++) result.push(i);
        result.push(...visible);
        for (
          let i = Math.max(first, visible[visible.length - 1] + 1);
          i <= last;
          i++
        )
          result.push(i);
        return result;
      },
      onChange(instance) {
        const anchorTo = virtual() && !props.follow?.follow ? "end" : "start";
        if (instance.options.anchorTo !== anchorTo) {
          instance.setOptions({ ...instance.options, anchorTo });
          instance._willUpdate();
        }
      },
    };
  });
  list.shouldAdjustScrollPositionOnItemSizeChange = (
    item,
    _delta,
    instance,
  ) => {
    const offset = instance.scrollOffset ?? 0;
    return virtual() && !props.follow?.follow && item.end <= offset;
  };
  createEffect(
    () => [scrollElement(), virtual()] as const,
    ([currentScrollElement, currentVirtual]) => {
      if (!currentScrollElement || !currentVirtual) return;
      const old = currentScrollElement.style.overflowAnchor;
      currentScrollElement.style.overflowAnchor = "none";
      return () => {
        currentScrollElement.style.overflowAnchor = old;
      };
    },
  );
  createEffect(
    createMemo(() => [attached(), list, props.follow] as const, {
      equals: shallow,
    }),
    ([currentAttached, , follow]) => {
      if (!currentAttached) return;
      const saved = startedVirtual && follow?.reading;
      let frame = 0;
      if (startedVirtual && follow?.follow) list.scrollToEnd();
      else if (saved) {
        let index = 0;
        while (
          index < list.options.count &&
          String(list.options.getItemKey(index)) !== saved.key
        )
          index++;
        if (index < list.options.count) {
          list.scrollToIndex(index, { align: "start" });
          frame = requestAnimationFrame(() => {
            const pos = list.getOffsetForIndex(index, "start");
            if (pos) list.scrollToOffset(pos[0] + saved.offset);
          });
        }
      }
      const remember = () => {
        if (!follow) return;
        const item = list.getVirtualItemForOffset(currentAttached.scrollTop);
        if (item)
          follow.reading = {
            key: String(item.key),
            offset: currentAttached.scrollTop - item.start,
          };
      };
      currentAttached.addEventListener("scroll", remember);
      return () => {
        cancelAnimationFrame(frame);
        currentAttached.removeEventListener("scroll", remember);
      };
      // Restore on attachment only, not on every streamed update.
    },
  );
  const targetIndex = createMemo(() =>
    props.target ? props.keys.indexOf(props.target) : -1,
  );
  createEffect(
    createMemo(() => [targetIndex(), list, attached(), virtual()] as const, {
      equals: shallow,
    }),
    ([currentTargetIndex, , currentAttached, currentVirtual]) => {
      if (currentVirtual && currentTargetIndex >= 0 && currentAttached)
        list.scrollToIndex(currentTargetIndex, { align: "center" });
    },
  );
  createEffect(attached, (root) => {
    if (!root) return;
    let dragging = false;
    const row = (node: Node | null) => {
      const el = node instanceof Element ? node : node?.parentElement;
      return root.contains(el ?? null)
        ? el?.closest<HTMLElement>("[data-turn-key]")?.dataset.turnKey
        : undefined;
    };
    const sync = () => {
      const s = document.getSelection();
      if (!s || s.isCollapsed) {
        if (!dragging) pin(undefined);
        return;
      }
      const a = row(s.anchorNode),
        f = row(s.focusNode);
      if (a && f)
        pin((p) =>
          p?.anchor === a && p.focus === f ? p : { anchor: a, focus: f },
        );
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const a = row(e.target as Node);
      if (a) {
        dragging = true;
        setExtending(true);
        pin({ anchor: a, focus: a });
      }
    };
    const up = () => {
      dragging = false;
      setExtending(false);
      sync();
    };
    root.addEventListener("pointerdown", down);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
    document.addEventListener("selectionchange", sync);
    return () => {
      root.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      document.removeEventListener("selectionchange", sync);
    };
  });
  const items = createMemo(() =>
    virtual()
      ? virtualItems()
      : props.keys.map((key, index) => ({ key, index, start: 0, end: 0 })),
  );
  const Row = dynamic(() => props.renderRow);
  return (
    <div data-virtual-turns={virtual() ? "" : undefined}>
      <div
        aria-hidden="true"
        style={{ height: `${items()[0]?.start ?? 0}px` }}
      />

      <For each={items()} keyed={({ key }) => key}>
        {(item, index) => {
          const gap = createMemo(() => {
            const previous = items()[index() - 1];
            return previous && previous.index + 1 !== item().index
              ? item().start - previous.end
              : 0;
          });
          let element: HTMLDivElement | undefined;
          onSettled(() => {
            if (element) list.measureElement(element);
          });
          return (
            <>
              {gap() > 0 && (
                <div
                  aria-hidden="true"
                  style={{
                    height: `${gap()}px`,
                  }}
                />
              )}
              <div
                data-index={item().index}
                data-turn-key={String(item().key)}
                ref={(node) => {
                  element = node;
                }}
                style={{ display: "flow-root" }}
              >
                <Row rowKey={String(item().key)} />
              </div>
            </>
          );
        }}
      </For>

      {virtual() && (
        <div
          aria-hidden="true"
          style={{ height: `${totalSize() - (items().at(-1)?.end ?? 0)}px` }}
        />
      )}
    </div>
  );
}
