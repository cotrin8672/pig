/** @jsxImportSource @solidjs/web */

import { ComponentProps, JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { attributeValue } from "../element-attributes";
import "../primitives/button.css";
import "./chat-list-row.css";
export function ChatListRow(
  _props: Omit<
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
    _props,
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
      ref={_props.rowRef}
      class={`thread-row ${_props.active ? "active" : ""}`}
      data-actions={attributeValue(_props.actions ? "" : undefined)}
    >
      {_props.editor ?? (
        <button
          {...button}
          type="button"
          class="thread"
          aria-current={attributeValue(_props.active ? "page" : undefined)}
        >
          <span class="session-status-slot">{_props.indicator}</span>
          <span class="thread-title">{_props.label}</span>
          {_props.trailing}
        </button>
      )}
      {_props.actions}
    </div>
  );
}
