import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import "./button.css";
import "./icon-button.css";

export function IconButton(
  props: Omit<JSX.IntrinsicElements["button"], "class"> & {
    "aria-label": string;
  },
) {
  const button = omit(props, "type");
  return (
    <button
      {...button}
      type={props.type ?? "button"}
      class="settings-icon-button"
    />
  );
}
