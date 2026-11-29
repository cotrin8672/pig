import { type Accessor, createEffect, createMemo, onSettled } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";

type Position = { top: number; left: number };
// The disclosure owner controls lifetime; never retain a body or its DOM nodes.
const saved = new WeakMap<
  Record<string, boolean>,
  Map<string, Map<string, Position>>
>();

export function useDisclosureScroll(
  values: Accessor<Record<string, boolean>>,
  key: Accessor<string>,
  open: Accessor<boolean>,
) {
  let root: HTMLDetailsElement | null = null;
  createEffect(
    createMemo(() => [values(), key(), open()] as const, { equals: shallow }),
    ([owner, name, expanded]) => {
      if (!expanded || !root) return;
      for (const [path, position] of saved.get(owner)?.get(name) ?? []) {
        let element: Element | null = root;
        for (const index of path ? path.split(".") : [])
          element = element?.children.item(Number(index)) ?? null;
        if (element instanceof HTMLElement) {
          element.scrollTop = position.top;
          element.scrollLeft = position.left;
        }
      }
    },
  );
  const onScroll = (event: Event) => {
    const element = event.target;
    if (
      !root ||
      !(element instanceof HTMLElement) ||
      element.closest("details[data-disclosure]") !== root ||
      !root.open ||
      !element.checkVisibility()
    )
      return;
    const path: number[] = [];
    let child: Element = element;
    while (child !== root) {
      const parent = child.parentElement;
      if (!parent) return;
      path.unshift(Array.from(parent.children).indexOf(child));
      child = parent;
    }
    const value = values(),
      name = key();
    let owner = saved.get(value);
    if (!owner) {
      owner = new Map();
      saved.set(value, owner);
    }
    let positions = owner.get(name);
    if (!positions) {
      positions = new Map();
      owner.set(name, positions);
    }
    positions.set(path.join("."), {
      top: element.scrollTop,
      left: element.scrollLeft,
    });
  };
  onSettled(() => {
    const element = root;
    if (!element) return;
    element.addEventListener("scroll", onScroll, true);
    return () => element.removeEventListener("scroll", onScroll, true);
  });
  return {
    ref: (element: HTMLDetailsElement) => {
      root = element;
    },
    element: () => root,
  };
}
