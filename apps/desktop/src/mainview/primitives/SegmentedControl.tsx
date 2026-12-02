import type { JSX } from "@solidjs/web";
import { createEffect, createMemo, For, omit } from "solid-js";
import { attributeValue } from "../element-attributes";
import "./segmented-control.css";
export type Segment<T> = {
  value: T;
  label: JSX.Element;
  id?: string;
  disabled?: boolean;
};

/** One choice out of a few, always visible. `className` is for placement only. */
export function SegmentedControl<T extends string | boolean>(
  props: {
    options: readonly Segment<T>[];
    value: T;
    onChange: (value: T) => void;
    class?: string;
  } & ({ "aria-label": string } | { "aria-labelledby": string }),
) {
  const name = omit(props, "options", "value", "onChange", "class");
  let root: HTMLFieldSetElement | null = null;
  let placed = false;
  // One highlight layer slides to the pressed option instead of reappearing.
  // Only a selection change slides; the first placement and resizes jump.
  createEffect(
    createMemo(() => props.value, { equals: Object.is }),
    () => {
      const field = root;
      if (!field) return;
      const place = (slide: boolean) => {
        const on = field.querySelector<HTMLElement>('[aria-pressed="true"]');
        const x = `${on?.offsetLeft ?? 0}px`,
          w = `${on?.offsetWidth ?? 0}px`;
        const { style } = field;
        if (
          style.getPropertyValue("--segment-x") === x &&
          style.getPropertyValue("--segment-w") === w
        )
          return;
        field.toggleAttribute("data-slide", slide);
        style.setProperty("--segment-x", x);
        style.setProperty("--segment-w", w);
      };
      place(placed);
      placed = true;
      const observer = new ResizeObserver(() => place(false));
      // Options can resize alone (fonts, labels) inside a full-width field.
      for (const node of [field, ...field.children]) observer.observe(node);
      return () => observer.disconnect();
    },
  );
  return (
    <fieldset
      {...name}
      ref={(_element) => (root = _element)}
      class={
        props.class ? `segmented-control ${props.class}` : "segmented-control"
      }
    >
      <For each={props.options} keyed={(option) => String(option.value)}>
        {(item) => (
          <button
            id={item().id}
            type="button"
            aria-pressed={attributeValue(item().value === props.value)}
            disabled={item().disabled}
            onClick={() =>
              item().value !== props.value && props.onChange(item().value)
            }
          >
            {item().label}
          </button>
        )}
      </For>
    </fieldset>
  );
}
