/** @jsxImportSource @solidjs/web */
import { ComponentProps } from "@solidjs/web";
import { merge, omit } from "solid-js";
import "./chat-text-area.css";
export function ChatTextArea(_props: ComponentProps<"textarea">) {
  _props = merge(
    {
      rows: 1,
    },
    _props,
  );
  const props = omit(_props, "class", "rows");
  return (
    <textarea
      {...props}
      rows={_props.rows}
      class={_props.class ? `chat-text-area ${_props.class}` : "chat-text-area"}
    />
  );
}
