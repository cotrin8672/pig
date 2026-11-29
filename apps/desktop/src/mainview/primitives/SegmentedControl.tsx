import { JSX } from "@solidjs/web";
import { createEffect, createMemo, For, omit } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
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
  _props: {
    options: readonly Segment<T>[];
    value: T;
    onChange: (value: T) => void;
    class?: string;
  } & (
    | {
        "aria-label": string;
      }
    | {
        "aria-labelledby": string;
      }
  ),
) {
  const name = omit(_props, "options", "value", "onChange", "class");
  const root = {
    current: null,
  } as {
    current: HTMLFieldSetElement | null;
  };
  const placed = {
    current: false,
  };
  // One highlight layer slides to the pressed option instead of reappearing.
  // Only a selection change slides; the first placement and resizes jump.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure whenever the selection changes.
  createEffect(
    createMemo(() => [_props.value], {
      equals: shallow,
    }),
    () => {
      const field = root.current;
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
      place(placed.current);
      placed.current = true;
      const observer = new ResizeObserver(() => place(false));
      // Options can resize alone (fonts, labels) inside a full-width field.
      for (const node of [field, ...field.children]) observer.observe(node);
      return () => observer.disconnect();
    },
  );
  return (
    <fieldset
      {...name}
      ref={(_element) => (root.current = _element)}
      class={
        _props.class ? `segmented-control ${_props.class}` : "segmented-control"
      }
    >
      {
        <For each={_props.options} keyed={(option) => String(option.value)}>
          {(_item, _index) => (
            <button
              id={_item().id}
              type="button"
              aria-pressed={attributeValue(_item().value === _props.value)}
              disabled={_item().disabled}
              onClick={() =>
                _item().value !== _props.value && _props.onChange(_item().value)
              }
            >
              {_item().label}
            </button>
          )}
        </For>
      }
    </fieldset>
  );
}
