import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import "./button.css";

export function Button(
  props: Omit<JSX.IntrinsicElements["button"], "class"> & {
    variant?: "primary" | "secondary";
  },
) {
  const button = omit(props, "variant", "type");
  return (
    <button
      {...button}
      type={props.type ?? "button"}
      class={props.variant ?? "secondary"}
    />
  );
}
