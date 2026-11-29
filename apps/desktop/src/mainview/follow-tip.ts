/** @jsxImportSource @solidjs/web */

import { computePosition, flip, offset, shift } from "@floating-ui/dom";
import type { JSX } from "@solidjs/web";
import { createEffect, createSignal, createUniqueId } from "solid-js";
/**
 * One hover popover per chart (docs/ui-guidelines.md「ツールチップ」): moving
 * between targets keeps it open, glides it to the new target and cross-fades
 * only the content. Render the panel with `ui-tooltip ui-tooltip-follow` and
 * its content in an active-keyed boundary with `class="ui-tooltip-swap"`.
 * A short close delay lets the pointer cross gaps and into the panel; Escape,
 * scrolling and resizing close it.
 */
export function useFollowTip<K extends string | number>(
  side: "top" | "bottom",
) {
  const id = createUniqueId();
  const [tooltipPanel, setTooltipPanel] = createSignal<HTMLDivElement>();
  const [tipSource, setTipSource] = createSignal<{
    key: K;
    target: () => DOMRect;
    generation: number;
  }>();
  let sourceGeneration = 0;
  const timer = {
    current: undefined,
  } as {
    current: ReturnType<typeof setTimeout> | undefined;
  };
  const close = () => {
    clearTimeout(timer.current);
    sourceGeneration++;
    setTipSource(undefined);
  };
  const keep = () => clearTimeout(timer.current);
  const leave = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(close, 150);
  };
  /** `target` is read at layout time, so it may describe a point (a slice). */
  const open = (key: K, target: () => DOMRect) => {
    clearTimeout(timer.current);
    setTipSource({ key, target, generation: ++sourceGeneration });
  };
  createEffect(
    () => undefined,
    () => {
      const dismiss = (event: KeyboardEvent) => {
        if (event.key === "Escape") close();
      };
      window.addEventListener("resize", close);
      document.addEventListener("scroll", close, true);
      document.addEventListener("keydown", dismiss);
      return () => {
        sourceGeneration++;
        clearTimeout(timer.current);
        window.removeEventListener("resize", close);
        document.removeEventListener("scroll", close, true);
        document.removeEventListener("keydown", dismiss);
      };
    },
  );
  createEffect(
    () => ({ source: tipSource(), popup: tooltipPanel() }),
    ({ source, popup }) => {
      if (!source || !popup || !popup.isConnected) return;
      if (!popup.matches(":popover-open")) popup.showPopover();
      const box = source.target();
      // Both chart anchors are points: the column's top centre or a slice midpoint.
      const point = new DOMRect(box.left + box.width / 2, box.top);
      let current = true;
      void computePosition(
        {
          getBoundingClientRect: () => point,
        },
        popup,
        {
          strategy: "fixed",
          placement: side,
          middleware: [
            offset(8),
            side === "top" &&
              flip({
                padding: 8,
              }),
            shift({
              padding: 8,
              crossAxis: true,
            }),
          ],
        },
      ).then(({ x, y, placement }) => {
        if (
          !current ||
          source.generation !== sourceGeneration ||
          !popup.isConnected
        )
          return;
        popup.style.left = `${x}px`;
        popup.style.top = `${y}px`;
        popup.dataset.side = placement;
      });
      return () => {
        current = false;
      };
    },
  );
  return {
    get active() {
      return tipSource()?.key ?? null;
    },
    open,
    leave,
    close,
    describedBy: (key: K) => (tipSource()?.key === key ? id : undefined),
    panelProps: {
      ref: (element: HTMLDivElement) => {
        setTooltipPanel(element);
      },
      id,
      role: "tooltip",
      popover: "manual",
      onPointerEnter: keep,
      onPointerLeave: leave,
    } satisfies JSX.IntrinsicElements["div"],
  };
}
