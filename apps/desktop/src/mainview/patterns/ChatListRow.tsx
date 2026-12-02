import type { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import "../primitives/button.css";
import "./chat-list-row.css";
export function ChatListRow(
  props: Omit<
    ComponentProps<"button">,
    "aria-current" | "children" | "class" | "title" | "type"
  > & {
    label: string;
    active?: boolean;
    indicator?: JSX.Element;
    trailing?: JSX.Element;
    editor?: JSX.Element;
    actions?: JSX.Element;
    rowRef?: JSX.IntrinsicElements["div"]["ref"];
  },
) {
  const button = omit(
    props,
    "label",
    "active",
    "indicator",
    "trailing",
    "editor",
    "actions",
    "rowRef",
  );
  return (
    <div
      ref={props.rowRef}
      class={`thread-row ${props.active ? "active" : ""}`}
      data-actions={props.actions ? "" : undefined}
    >
      {props.editor ?? (
        <button
          {...button}
          type="button"
          class="thread"
          aria-current={props.active ? "page" : undefined}
        >
          <span class="session-status-slot">{props.indicator}</span>
          <span class="thread-title">{props.label}</span>
          {props.trailing}
        </button>
      )}
      {props.actions}
    </div>
  );
}
