import { createSignal } from "solid-js";

export type CollapseMotion = "open" | "opening" | "closing" | "closed";

/**
 * State for a `.ui-collapse` body: height moves through grid rows, the body
 * stays mounted until it has closed, and is clipped only while it moves.
 */
export function createCollapse(initial: boolean) {
  const [motion, setMotion] = createSignal<CollapseMotion>(
    initial ? "open" : "closed",
  );
  const expanded = () => motion() === "open" || motion() === "opening";
  return {
    motion,
    expanded,
    /** Whether the body should be mounted. */
    shown: () => motion() !== "closed",
    expand(next: boolean) {
      // An unchanged target would wait forever for a transition that never runs.
      if (next === expanded()) return;
      setMotion(
        matchMedia("(prefers-reduced-motion: reduce)").matches
          ? next
            ? "open"
            : "closed"
          : next
            ? "opening"
            : "closing",
      );
    },
    settle(event: TransitionEvent) {
      if (
        event.target === event.currentTarget &&
        event.propertyName === "grid-template-rows"
      )
        setMotion((state) =>
          state === "opening" ? "open" : state === "closing" ? "closed" : state,
        );
    },
  };
}
