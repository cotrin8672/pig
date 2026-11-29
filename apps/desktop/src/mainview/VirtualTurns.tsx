import { dynamic, JSX } from "@solidjs/web";
import {
  defaultRangeExtractor,
  observeElementOffset,
} from "@tanstack/virtual-core";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  merge,
  onSettled,
  untrack,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import type { ThreadView } from "./thread-scroll";
import { createVirtualizer } from "./virtualizer";
export function VirtualTurns(_props: {
  keys: string[];
  renderRow: (props: { index: number; rowKey: string }) => JSX.Element;
  thread: {
    current: HTMLElement | null;
  };
  target?: string;
  follow?: Pick<ThreadView, "follow" | "reading">;
  inlineLimit?: number;
}) {
  _props = merge(
    {
      inlineLimit: 0,
    },
    _props,
  );
  // Keep row keys, measurements and selected text when a live chat reaches the limit.
  const [wasVirtual, setVirtual] = createSignal(
    _props.keys.length > (_props.inlineLimit ?? 0),
  );
  const startedVirtual = untrack(() => ({
    current: wasVirtual(),
  }));
  const virtual = createMemo(
    () => wasVirtual() || _props.keys.length > (_props.inlineLimit ?? 0),
  );
  createEffect(virtual, (enabled) => {
    if (enabled && !wasVirtual()) setVirtual(true);
  });
  const [selection, pin] = createSignal<{
    anchor: string;
    focus: string;
  }>();
  const [extending, setExtending] = createSignal(false);
  const anchor = createMemo(() => {
    const value = selection();
    return value ? _props.keys.indexOf(value.anchor) : -1;
  });
  const focus = createMemo(() => {
    const value = selection();
    return value ? _props.keys.indexOf(value.focus) : -1;
  });
  // The parent attaches its thread ref after children's layout effects on mount.
  const [scrollElement, setScrollElement] = createSignal<HTMLElement | null>(
    null,
  );
  createEffect(
    createMemo(() => [_props.thread], {
      equals: shallow,
    }),
    () => {
      const _current = _props.thread;
      setScrollElement(_current.current);
    },
  );
  const {
    list,
    items: virtualItems,
    totalSize,
    attached,
  } = createVirtualizer<HTMLDivElement>(() => {
    const keys = _props.keys,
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
      useAnimationFrameWithResizeObserver: true,
      getItemKey: (index) => keys[index],
      overscan: 5,
      // ChatLayout owns tail following for the full transcript. Keep the
      // virtualizer's keyed anchor for readers, not for a following viewport.
      anchorTo: virtual() && !_props.follow?.follow ? "end" : "start",
      followOnAppend: virtual() && !_props.follow,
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
        const anchorTo = virtual() && !_props.follow?.follow ? "end" : "start";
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
    return virtual() && !_props.follow?.follow && item.end <= offset;
  };
  createEffect(
    createMemo(() => [scrollElement(), virtual()], {
      equals: shallow,
    }),
    () => {
      const _current2 = scrollElement(),
        _current3 = virtual();
      if (!_current2 || !_current3) return;
      const old = _current2.style.overflowAnchor;
      _current2.style.overflowAnchor = "none";
      return () => {
        _current2.style.overflowAnchor = old;
      };
    },
  );
  createEffect(
    createMemo(() => [attached(), list, _props.follow], {
      equals: shallow,
    }),
    () => {
      const _current4 = attached(),
        _current5 = startedVirtual,
        _current6 = _props.follow;
      if (!_current4) return;
      const saved = _current5.current && _current6?.reading;
      let frame = 0;
      if (_current5.current && _current6?.follow) list.scrollToEnd();
      else if (saved) {
        let index = 0;
        while (
          index < list.options.count &&
          String(list.options.getItemKey(index)) !== saved.key
        )
          index++;
        if (index < list.options.count) {
          list.scrollToIndex(index, {
            align: "start",
          });
          frame = requestAnimationFrame(() => {
            const pos = list.getOffsetForIndex(index, "start");
            if (pos) list.scrollToOffset(pos[0] + saved.offset);
          });
        }
      }
      const remember = () => {
        if (!_current6) return;
        const item = list.getVirtualItemForOffset(_current4.scrollTop);
        if (item)
          _current6.reading = {
            key: String(item.key),
            offset: _current4.scrollTop - item.start,
          };
      };
      _current4.addEventListener("scroll", remember);
      return () => {
        cancelAnimationFrame(frame);
        _current4.removeEventListener("scroll", remember);
      };
      // Restore on attachment only, not on every streamed update.
    },
  );
  const targetIndex = createMemo(() =>
    _props.target ? _props.keys.indexOf(_props.target) : -1,
  );
  createEffect(
    createMemo(() => [targetIndex(), list, attached(), virtual()], {
      equals: shallow,
    }),
    () => {
      const _current7 = virtual(),
        _current8 = targetIndex(),
        _current9 = attached();
      if (_current7 && _current8 >= 0 && _current9)
        list.scrollToIndex(_current8, {
          align: "center",
        });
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
          p?.anchor === a && p.focus === f
            ? p
            : {
                anchor: a,
                focus: f,
              },
        );
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const a = row(e.target as Node);
      if (a) {
        dragging = true;
        setExtending(true);
        pin({
          anchor: a,
          focus: a,
        });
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
      : _props.keys.map((key, index) => ({
          key,
          index,
          start: 0,
          end: 0,
        })),
  );
  const Row = dynamic(() => _props.renderRow);
  return (
    <div data-virtual-turns={attributeValue(virtual() ? "" : undefined)}>
      <div
        aria-hidden="true"
        style={{
          height: `${items()[0]?.start ?? 0}px`,
        }}
      />
      {
        <For each={items()} keyed={({ index, key, start }) => key}>
          {(_item, _index) => {
            let element: HTMLDivElement | undefined;
            onSettled(() => {
              if (element) list.measureElement(element);
            });
            return (
              <>
                {_index() > 0 &&
                  items()[_index() - 1].index + 1 !== _item().index && (
                    <div
                      aria-hidden="true"
                      style={{
                        height: `${_item().start - items()[_index() - 1].end}px`,
                      }}
                    />
                  )}
                <div
                  data-index={attributeValue(_item().index)}
                  data-turn-key={attributeValue(String(_item().key))}
                  ref={(node) => {
                    element = node;
                  }}
                  style={{
                    display: "flow-root",
                  }}
                >
                  <Row index={_item().index} rowKey={String(_item().key)} />
                </div>
              </>
            );
          }}
        </For>
      }
      {virtual() && (
        <div
          aria-hidden="true"
          style={{
            height: `${totalSize() - (items().at(-1)?.end ?? 0)}px`,
          }}
        />
      )}
    </div>
  );
}
