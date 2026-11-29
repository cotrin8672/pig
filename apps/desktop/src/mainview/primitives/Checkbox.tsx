import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import "./checkbox.css";

export function Checkbox(
  props: Omit<
    JSX.IntrinsicElements["input"],
    "type" | "class" | "prop:indeterminate"
  > & { mixed?: boolean },
) {
  const input = omit(props, "mixed");
  return (
    <input
      {...input}
      type="checkbox"
      class="ui-checkbox"
      prop:indeterminate={props.mixed ?? false}
    />
  );
}
