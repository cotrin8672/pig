import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import "./settings-card.css";

export function SettingsCard(props: JSX.IntrinsicElements["section"]) {
  const section = omit(props, "class");
  return <section {...section} class={["settings-card", props.class]} />;
}
