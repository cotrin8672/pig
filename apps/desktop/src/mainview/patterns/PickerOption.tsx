import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import Check from "@lucide/solid/icons/check";
import "../primitives/button.css";
import "./picker-option.css";

type PickerOptionProps = Omit<
  JSX.IntrinsicElements["button"],
  "children" | "class" | "type" | "role" | "aria-selected"
> & {
  label: JSX.Element;
  icon?: JSX.Element;
  detail?: JSX.Element;
  selected: boolean;
  highlighted?: boolean;
};
export function PickerOption(props: PickerOptionProps) {
  const button = omit(
    props,
    "label",
    "icon",
    "detail",
    "selected",
    "highlighted",
  );
  return (
    <button
      {...button}
      type="button"
      role="option"
      class="model-option"
      aria-selected={props.selected ? "true" : "false"}
      data-highlighted={props.highlighted ? "true" : undefined}
    >
      {props.icon}
      <span class="model-option-name">{props.label}</span>
      {props.detail && <span class="model-capabilities">{props.detail}</span>}
      <span class="model-selected-mark" aria-hidden="true">
        {props.selected && <Check size={13} />}
      </span>
    </button>
  );
}
