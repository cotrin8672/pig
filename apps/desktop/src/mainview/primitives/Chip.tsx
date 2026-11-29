import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import "./chip.css";

export function Chip(
  props: Omit<JSX.IntrinsicElements["span"], "class"> & {
    variant?: "metadata" | "tag" | "accent-tag";
  },
) {
  const span = omit(props, "variant");
  const metadata = () => (props.variant ?? "metadata") === "metadata";
  return (
    <span
      {...span}
      class={{
        chip: metadata(),
        "ui-chip": metadata(),
        "ui-chip-tag": !metadata(),
      }}
      data-tone={props.variant === "accent-tag" ? "accent" : undefined}
    />
  );
}
