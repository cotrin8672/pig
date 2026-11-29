import { createEffect, createSignal, onSettled } from "solid-js";

export { changeSelection } from "./selections";

export function usePicker() {
  let element: HTMLDetailsElement | undefined;
  const [open, setOpen] = createSignal(false);
  const [present, setPresent] = createSignal(false);
  createEffect(open, (isOpen) => {
    if (isOpen || element?.open) return;
    // Keep the body through its CSS exit, then release the catalog and DOM.
    const animations =
      element
        ?.querySelector(":scope > :not(summary)")
        ?.getAnimations()
        .filter(
          (animation) =>
            animation instanceof CSSTransition &&
            animation.transitionProperty === "opacity",
        ) ?? [];
    if (!animations.length) {
      setPresent(false);
      return;
    }
    let cancelled = false;
    void Promise.allSettled(
      animations.map((animation) => animation.finished),
    ).then(() => {
      if (!cancelled && !element?.open) setPresent(false);
    });
    return () => {
      cancelled = true;
    };
  });
  const toggle = () => {
    const isOpen = !!element?.open;
    if (isOpen) setPresent(true);
    setOpen(isOpen);
  };
  const close = () => {
    if (!element?.open) return;
    element.open = false;
    element.querySelector("summary")?.focus();
  };
  onSettled(() => {
    const dismiss = (event: PointerEvent | KeyboardEvent) => {
      if (event.cancelBubble) return;
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape" && element?.open) {
          event.preventDefault();
          close();
        }
      } else if (element && !element.contains(event.target as Node))
        element.open = false;
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  });
  return {
    ref: (node: HTMLDetailsElement) => {
      element = node;
    },
    element: () => element,
    close,
    open,
    present,
    toggle,
  };
}
