import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import "./select.css";

/** The chevron replaces the native icon without changing the control. */
export function Select(props: JSX.IntrinsicElements["select"]) {
  const select = omit(props, "class");
  return (
    <div class={["ui-select", props.class]}>
      <select {...select} />
      <ChevronDown size={14} aria-hidden="true" />
    </div>
  );
}
