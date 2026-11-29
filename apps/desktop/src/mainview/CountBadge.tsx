import { Show } from "solid-js";
import { attributeValue } from "./element-attributes";
import "./count-badge.css";

export function CountBadge(props: { count: number; decorative?: boolean }) {
  return (
    <Show when={!(props.count <= 0)}>
      <span
        class="notification-badge"
        aria-hidden={attributeValue(props.decorative)}
      >
        {props.count > 99 ? "99+" : props.count}
      </span>
    </Show>
  );
}
