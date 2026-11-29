/** @jsxImportSource @solidjs/web */
import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { Check } from "../lucide";
import "../primitives/icon-button.css";
import { ConfirmButton } from "./ConfirmButton";
import "./icon-confirm-button.css";

/**
 * Icon-only ConfirmButton: a round button whose countdown ring runs around the
 * circle, and whose icon turns into a check while armed.
 */
export function IconConfirmButton(
  props: Omit<
    JSX.IntrinsicElements["button"],
    "onClick" | "type" | "class" | "children"
  > & {
    class?: string;
    "aria-label": string;
    icon: JSX.Element;
    onConfirm: () => void;
  },
) {
  const rest = omit(props, "icon");
  return (
    <ConfirmButton
      {...rest}
      class={`settings-icon-button icon-confirm-button ${props.class ?? ""}`}
      armedLabel={<Check size={14} aria-hidden="true" />}
    >
      {props.icon}
    </ConfirmButton>
  );
}
