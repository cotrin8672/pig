import GripVertical from "@lucide/solid/icons/grip-vertical";
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  For,
} from "solid-js";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import {
  type PaneNode,
  type PaneRect,
  paneGeometry,
  planPaneDrop,
} from "./pane-layout";
import { Keycap } from "./primitives/Keycap";
export type PaneDrag = {
  id: number;
  pointerId: number;
  startX: number;
  startY: number;
  /** Pointer in workspace pixels, for the ghost. */
  x: number;
  y: number;
  active: boolean;
  drop?: ReturnType<typeof planPaneDrop>;
};
export type PaneLabel = { project: string; title: string };
export const paneRect = (bounds: PaneRect) => ({
  left: `${bounds.x * 100}%`,
  top: `${bounds.y * 100}%`,
  width: `${bounds.width * 100}%`,
  height: `${bounds.height * 100}%`,
});

/** Drag a pane by its winbar; dropping hands the move to `onDrop`. Escape cancels. */
export function usePaneDrag(
  tree: Accessor<PaneNode>,
  workspace: Accessor<HTMLElement | null | undefined>,
  onDrop: (id: number, result: PaneNode, original: PaneNode) => void,
) {
  let pointer: PaneDrag | null = null;
  const [drag, publish] = createSignal<PaneDrag | null>(null);
  const update = (next: PaneDrag | null) => {
    pointer = next;
    publish(next);
  };
  const dragging = createMemo(() => {
    const value = drag();
    return value?.active ? value : null;
  });
  createEffect(
    () => !!dragging(),
    (active) => {
      if (!active) return;
      const cancel = (event: KeyboardEvent) => {
        if (event.key === "Escape") update(null);
      };
      window.addEventListener("keydown", cancel);
      return () => window.removeEventListener("keydown", cancel);
    },
  );
  function track(event: PointerEvent) {
    const current = pointer;
    if (!current || current.pointerId !== event.pointerId) return;
    const box = workspace()?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return;
    if (
      !current.active &&
      Math.hypot(
        event.clientX - current.startX,
        event.clientY - current.startY,
      ) <= 4
    )
      return;
    const drop = planPaneDrop(
      tree(),
      current.id,
      (event.clientX - box.left) / box.width,
      (event.clientY - box.top) / box.height,
      box.width,
      box.height,
    );
    update({
      ...current,
      active: true,
      x: event.clientX - box.left,
      y: event.clientY - box.top,
      drop,
    });
  }
  const winbarProps = (id: number, enabled: boolean) =>
    enabled
      ? {
          "data-draggable": attributeValue(true),
          onPointerDown(
            event: PointerEvent & {
              currentTarget: HTMLElement;
            },
          ) {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            update({
              id,
              pointerId: event.pointerId,
              startX: event.clientX,
              startY: event.clientY,
              x: 0,
              y: 0,
              active: false,
            });
          },
          onPointerMove: track,
          onPointerUp(event: PointerEvent) {
            const current = pointer;
            if (!current || current.pointerId !== event.pointerId) return;
            const box = workspace()?.getBoundingClientRect(),
              currentTree = tree();
            update(null);
            if (!current.active || !box || box.width <= 0 || box.height <= 0)
              return;
            const drop = planPaneDrop(
              currentTree,
              current.id,
              (event.clientX - box.left) / box.width,
              (event.clientY - box.top) / box.height,
              box.width,
              box.height,
            );
            if (drop) onDrop(current.id, drop.tree, currentTree);
          },
          onPointerCancel: () => update(null),
          onLostPointerCapture: () => update(null),
        }
      : {};
  return {
    get dragging() {
      return dragging();
    },
    winbarProps,
  };
}

/** The layout after the drop, drawn over the panes; the moving pane is accented. */
export function PaneDropOverlay(props: {
  tree: PaneNode;
  drag: PaneDrag;
  label: (id: number) => PaneLabel;
}) {
  const drag = createMemo(() => props.drag);
  const translationDictionary = useTranslationDictionary();
  const result = createMemo(() => drag().drop?.tree ?? props.tree);
  const targetId = createMemo(() => {
    const drop = drag().drop;
    return drop && drop.side !== "divider" ? drop.target : undefined;
  });
  const hint = createMemo(() => {
    const drop = drag().drop;
    if (!drop) return translationDictionary().paneDropPrompt;
    if (drop.side === "divider")
      return drop.axis === "columns"
        ? translationDictionary().paneDropColumns
        : translationDictionary().paneDropRows;
    const title = props.label(drop.target).title;
    return drop.side === "center"
      ? translationDictionary().paneDropSwap(title)
      : translationDictionary().paneDropPlace(title, drop.side);
  });
  return (
    <div class="pane-drop-layout" aria-hidden="true">
      <For each={paneGeometry(result()).panes} keyed={({ id }) => id}>
        {(item) => {
          const paneLabel = createMemo(() => props.label(item().id));
          return (
            <div
              class="pane-drop-slot"
              data-moving={attributeValue(item().id === drag().id)}
              data-target={attributeValue(item().id === targetId())}
              style={paneRect(item().bounds)}
            >
              <span class="pane-drop-slot-title">
                {paneLabel().project} / {paneLabel().title}
              </span>
              {item().id === drag().id && (
                <span class="pane-drop-slot-hint">{hint()}</span>
              )}
            </div>
          );
        }}
      </For>

      <div
        class="pane-drag-ghost"
        style={{ left: `${drag().x}px`, top: `${drag().y}px` }}
      >
        <GripVertical size={12} aria-hidden="true" />
        {props.label(drag().id).title}
        <Keycap>Esc</Keycap>
      </div>
    </div>
  );
}
export function PaneDragGrip() {
  return <GripVertical class="pane-drag-grip" size={12} aria-hidden="true" />;
}
