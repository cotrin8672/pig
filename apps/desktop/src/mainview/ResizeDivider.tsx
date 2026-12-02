import { createMemo, createSignal, onSettled } from "solid-js";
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
export function ResizeDivider(props: {
  divider: PaneDivider;
  tree: PaneNode;
  onPreview?(tree: PaneNode, from: PaneNode): void;
  onChange(tree: PaneNode, from?: PaneNode): void;
}) {
  const divider = createMemo(() => props.divider);
  const rows = createMemo(() => divider().axis === "rows");
  let drag: DividerDrag | null = null;
  const [dragging, setDragging] = createSignal(false);
  onSettled(() => {
    return () => drag?.frame.dispose();
  });
  function extent(element: HTMLElement) {
    const rect = element.parentElement?.getBoundingClientRect();
    return rect
      ? rows()
        ? rect.height * divider().bounds.height
        : rect.width * divider().bounds.width
      : 0;
  }
  const resize = (current: DividerDrag, at: number) =>
    resizePane(
      current.tree,
      divider().path,
      divider().index,
      (at - current.start) / current.pixels,
      current.pixels,
    );
  const finish = (pointerId: number, at?: number) => {
    const current = drag;
    if (current?.pointerId !== pointerId) return;
    current.frame.dispose();
    drag = null;
    setDragging(false);
    const latest = at ?? current.latest;
    if (
      latest !== undefined &&
      (current.latest !== undefined || latest !== current.start)
    )
      props.onChange(resize(current, latest), current.tree);
  };
  return (
    <hr
      class="pane-preview-divider"
      tabindex={0}
      aria-label={
        rows() ? "上下のpaneのサイズを調整" : "左右のpaneのサイズを調整"
      }
      aria-orientation={rows() ? "horizontal" : "vertical"}
      aria-valuenow={Math.round(divider().position * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      data-axis={divider().axis}
      data-dragging={attributeValue(dragging())}
      style={
        rows()
          ? {
              left: `${divider().bounds.x * 100}%`,
              top: `${(divider().bounds.y + divider().bounds.height * divider().position) * 100}%`,
              width: `${divider().bounds.width * 100}%`,
            }
          : {
              left: `${(divider().bounds.x + divider().bounds.width * divider().position) * 100}%`,
              top: `${divider().bounds.y * 100}%`,
              height: `${divider().bounds.height * 100}%`,
            }
      }
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary || drag) return;
        const pixels = extent(event.currentTarget);
        if (!pixels) return;
        event.preventDefault();
        event.currentTarget.focus();
        drag = {
          pointerId: event.pointerId,
          start: rows() ? event.clientY : event.clientX,
          pixels,
          tree: props.tree,
          frame: frameTask(() => {
            const current = drag;
            if (current?.latest === undefined) return;
            const next = resize(current, current.latest);
            if (props.onPreview) props.onPreview(next, current.tree);
            else props.onChange(next);
          }),
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
      }}
      onPointerMove={(event) => {
        const current = drag;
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
        if (!direction.includes(event.key) || !pixels || drag) return;
        event.preventDefault();
        props.onChange(
          resizePane(
            props.tree,
            divider().path,
            divider().index,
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
