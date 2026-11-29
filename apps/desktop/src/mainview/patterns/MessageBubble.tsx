import type { JSX } from "@solidjs/web";
import "./message-bubble.css";
export function MessageBubble(props: {
  children: JSX.Element;
  sender?: JSX.Element;
  onSubmit?: JSX.EventHandler<HTMLFormElement, SubmitEvent>;
}) {
  return (
    <>
      {props.onSubmit ? (
        <form
          class="user-edit user-bubble"
          onSubmit={(event) => props.onSubmit?.(event)}
        >
          {props.children}
        </form>
      ) : (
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
      )}
    </>
  );
}
