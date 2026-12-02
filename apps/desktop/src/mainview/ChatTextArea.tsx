import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import "./chat-text-area.css";
export function ChatTextArea(props: ComponentProps<"textarea">) {
  const rest = omit(props, "class", "rows");
  return (
    <textarea
      {...rest}
      rows={props.rows ?? 1}
      class={props.class ? `chat-text-area ${props.class}` : "chat-text-area"}
    />
  );
}
