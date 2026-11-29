import type { JSX } from "@solidjs/web";
import "./settings-card.css";

export function SettingsRow(props: {
  label: JSX.Element;
  setting?: string;
  class?: JSX.IntrinsicElements["div"]["class"];
  children?: JSX.Element;
}) {
  return (
    <div class={["settings-row", props.class]} data-setting={props.setting}>
      <div class="settings-label">{props.label}</div>
      {props.children}
    </div>
  );
}
