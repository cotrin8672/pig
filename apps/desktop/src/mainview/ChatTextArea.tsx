import type { ComponentProps } from "@solidjs/web";
import { omit } from "solid-js";
import "./chat-text-area.css";
export function ChatTextArea(_props: ComponentProps<"textarea">) {
  const props = omit(_props, "class", "rows");
  return (
    <textarea
      {...props}
      rows={_props.rows ?? 1}
      class={_props.class ? `chat-text-area ${_props.class}` : "chat-text-area"}
    />
  );
}
