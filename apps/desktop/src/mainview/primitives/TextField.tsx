import type { JSX } from "@solidjs/web";
import "./text-field.css";

export function TextField(
  props: Omit<JSX.IntrinsicElements["input"], "type"> & {
    type?: "text" | "search" | "email" | "url" | "password" | "tel" | "number";
  },
) {
  return <input {...props} />;
}
