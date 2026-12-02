import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import "./message-bubble.css";
export function MessageBubble(props: {
  children: JSX.Element;
  sender?: JSX.Element;
  onSubmit?: JSX.EventHandler<HTMLFormElement, SubmitEvent>;
}) {
  return (
    <Show
      when={props.onSubmit}
      fallback={
        <div
          class={[
            "user-bubble",
            {
              "sender-bubble": !!props.sender,
            },
          ]}
        >
          {props.sender}
          {props.children}
        </div>
      }
    >
      <form
        class="user-edit user-bubble"
        onSubmit={(event) => props.onSubmit?.(event)}
      >
        {props.children}
      </form>
    </Show>
  );
}
