/** @jsxImportSource @solidjs/web */

import { createEffect, createMemo, createSignal } from "solid-js";
import { attributeValue } from "./element-attributes";
import { type PaneDivider, type PaneNode, resizePane } from "./pane-layout";
import { frameTask } from "./thread-scroll";

type DividerDrag = {
  pointerId: number;
  start: number;
  latest?: number;
  pixels: number;
  tree: PaneNode;
  frame: ReturnType<typeof frameTask>;
};
export function ResizeDivider(_props: {
  divider: PaneDivider;
  tree: PaneNode;
  onPreview?(tree: PaneNode, from: PaneNode): void;
  onChange(tree: PaneNode, from?: PaneNode): void;
}) {
  const _value = createMemo(() => _props.divider);
  const rows = createMemo(() => _value().axis === "rows");
  const drag = {
    current: null,
  } as {
    current: DividerDrag | null | null;
  };
  const [dragging, setDragging] = createSignal(false);
  createEffect(
    () => [],
    () => {
      return () => drag.current?.frame.dispose();
    },
  );
  function extent(element: HTMLElement) {
    const rect = element.parentElement?.getBoundingClientRect();
    return rect
      ? rows()
        ? rect.height * _value().bounds.height
        : rect.width * _value().bounds.width
      : 0;
  }
  const resize = (current: DividerDrag, at: number) =>
    resizePane(
      current.tree,
      _value().path,
      _value().index,
      (at - current.start) / current.pixels,
      current.pixels,
    );
  const finish = (pointerId: number, at?: number) => {
    const current = drag.current;
    if (current?.pointerId !== pointerId) return;
    current.frame.dispose();
    drag.current = null;
    setDragging(false);
    const latest = at ?? current.latest;
    if (
      latest !== undefined &&
      (current.latest !== undefined || latest !== current.start)
    )
      _props.onChange(resize(current, latest), current.tree);
  };
  return (
    <hr
      class="pane-preview-divider"
      tabindex={0}
      aria-label={attributeValue(
        rows() ? "上下のpaneのサイズを調整" : "左右のpaneのサイズを調整",
      )}
      aria-orientation={attributeValue(rows() ? "horizontal" : "vertical")}
      aria-valuenow={attributeValue(Math.round(_value().position * 100))}
      aria-valuemin={attributeValue(0)}
      aria-valuemax={attributeValue(100)}
      data-axis={attributeValue(_value().axis)}
      data-dragging={attributeValue(dragging())}
      style={
        rows()
          ? {
              left: `${_value().bounds.x * 100}%`,
              top: `${(_value().bounds.y + _value().bounds.height * _value().position) * 100}%`,
              width: `${_value().bounds.width * 100}%`,
            }
          : {
              left: `${(_value().bounds.x + _value().bounds.width * _value().position) * 100}%`,
              top: `${_value().bounds.y * 100}%`,
              height: `${_value().bounds.height * 100}%`,
            }
      }
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary || drag.current) return;
        const pixels = extent(event.currentTarget);
        if (!pixels) return;
        event.preventDefault();
        event.currentTarget.focus();
        drag.current = {
          pointerId: event.pointerId,
          start: rows() ? event.clientY : event.clientX,
          pixels,
          tree: _props.tree,
          frame: frameTask(() => {
            const current = drag.current;
            if (current?.latest === undefined) return;
            const next = resize(current, current.latest);
            if (_props.onPreview) _props.onPreview(next, current.tree);
            else _props.onChange(next);
          }),
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (current?.pointerId !== event.pointerId) return;
        const latest = rows() ? event.clientY : event.clientX;
        if (latest === current.latest) return;
        current.latest = latest;
        current.frame.schedule();
      }}
      onPointerUp={(event) =>
        finish(event.pointerId, rows() ? event.clientY : event.clientX)
      }
      onLostPointerCapture={(event) => finish(event.pointerId)}
      onPointerCancel={(event) => finish(event.pointerId)}
      onKeyDown={(event) => {
        const direction = rows()
          ? ["ArrowUp", "ArrowDown"]
          : ["ArrowLeft", "ArrowRight"];
        const pixels = extent(event.currentTarget);
        if (!direction.includes(event.key) || !pixels || drag.current) return;
        event.preventDefault();
        _props.onChange(
          resizePane(
            _props.tree,
            _value().path,
            _value().index,
            ((event.key === direction[0] ? -1 : 1) *
              (event.shiftKey ? 40 : 10)) /
              pixels,
            pixels,
          ),
        );
      }}
    />
  );
}
