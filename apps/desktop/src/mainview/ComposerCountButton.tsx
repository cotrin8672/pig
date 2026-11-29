/** @jsxImportSource @solidjs/web */

import { ComponentProps, Dynamic } from "@solidjs/web";
import { omit } from "solid-js";
import { attributeValue } from "./element-attributes";
import type { LucideIcon } from "./lucide";
import "./primitives/button.css";
import "./composer-count-button.css";
export function ComposerCountButton(
  _props: Omit<ComponentProps<"button">, "children" | "class" | "type"> & {
    icon: LucideIcon;
    count: number | string;
    "aria-label": string;
    warning?: boolean;
    live?: boolean;
  },
) {
  const button = omit(_props, "icon", "count", "warning", "live");
  return (
    <button
      {...button}
      class="session-indicator"
      type="button"
      data-warning={attributeValue(_props.warning)}
      data-live={attributeValue(_props.live)}
    >
      <Dynamic component={_props.icon} size={13} aria-hidden="true" />
      <span>{_props.count}</span>
    </button>
  );
}
