import type { LucideIcon } from "@lucide/solid";
import { type ComponentProps, Dynamic } from "@solidjs/web";
import { omit } from "solid-js";
import { attributeValue } from "./element-attributes";
import "./primitives/button.css";
import "./composer-count-button.css";
export function ComposerCountButton(
  props: Omit<ComponentProps<"button">, "children" | "class" | "type"> & {
    icon: LucideIcon;
    count: number | string;
    "aria-label": string;
    warning?: boolean;
    live?: boolean;
  },
) {
  const button = omit(props, "icon", "count", "warning", "live");
  return (
    <button
      {...button}
      class="session-indicator"
      type="button"
      data-warning={attributeValue(props.warning)}
      data-live={attributeValue(props.live)}
    >
      <Dynamic component={props.icon} size={13} aria-hidden="true" />
      <span>{props.count}</span>
    </button>
  );
}
