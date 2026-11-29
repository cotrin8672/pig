import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { attributeValue } from "../element-attributes";
import "./switch.css";

/** The surrounding label names the control and makes its track clickable. */
export function Switch(
  props: Omit<
    JSX.IntrinsicElements["input"],
    "type" | "role" | "class" | "prop:indeterminate"
  > & { mixed?: boolean },
) {
  const input = omit(props, "mixed");
  return (
    <>
      <input
        {...input}
        type="checkbox"
        class="ui-switch-input"
        role={props.mixed ? "checkbox" : "switch"}
        aria-checked={props.mixed ? "mixed" : attributeValue(props.checked)}
        prop:indeterminate={props.mixed ?? false}
      />
      <span
        class="model-switch"
        data-mixed={props.mixed ? "true" : undefined}
        aria-hidden="true"
      />
    </>
  );
}
