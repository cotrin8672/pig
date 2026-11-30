/** @jsxImportSource @solidjs/web */

import type { JSX } from "@solidjs/web";
import { createSignal } from "solid-js";
import { clampSidebarWidth, SIDEBAR_WIDTH } from "../shared/desktop-state";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";

/** Dragging this far below the minimum width collapses the sidebar. */
export const SIDEBAR_COLLAPSE_AT = SIDEBAR_WIDTH.min - 64;

/** Pane-style divider between the sidebar and the content area. */
export function SidebarResizer(_props: {
  width: number;
  style?: JSX.CSSProperties;
  /** Live width while dragging; not persisted. */
  onResize(width: number): void;
  onCommit(width: number): void;
  onCollapse(): void;
}) {
  const translationDictionary = useTranslationDictionary();
  let drag: {
    start: number;
    width: number;
    last: number;
  } | null | null = null;
  const [dragging, setDragging] = createSignal(false);
  const end = () => {
    const current = drag;
    drag = null;
    setDragging(false);
    if (!current) return;
    // Keep the last usable width, so reopening never starts at the minimum.
    if (current.last < SIDEBAR_COLLAPSE_AT) {
      _props.onResize(current.width);
      _props.onCollapse();
    } else _props.onCommit(clampSidebarWidth(current.last));
  };
  return (
    <hr
      class="sidebar-resizer window-no-drag"
      style={_props.style}
      tabindex={0}
      aria-label={translationDictionary()["Resize sidebar"]}
      aria-orientation="vertical"
      aria-valuenow={_props.width}
      aria-valuemin={SIDEBAR_WIDTH.min}
      aria-valuemax={SIDEBAR_WIDTH.max}
      data-dragging={attributeValue(dragging())}
      data-collapsing={attributeValue(
        dragging() && _props.width <= SIDEBAR_WIDTH.min,
      )}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag = {
          start: event.clientX,
          width: _props.width,
          last: _props.width,
        };
        setDragging(true);
      }}
      onPointerMove={(event) => {
        const current = drag;
        if (!current) return;
        current.last = current.width + event.clientX - current.start;
        _props.onResize(clampSidebarWidth(current.last));
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onDblClick={() => _props.onCommit(SIDEBAR_WIDTH.default)}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const step =
          (event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 40 : 10);
        if (step < 0 && _props.width <= SIDEBAR_WIDTH.min) _props.onCollapse();
        else _props.onCommit(clampSidebarWidth(_props.width + step));
      }}
    />
  );
}
