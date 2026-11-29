/** @jsxImportSource @solidjs/web */

import { clampPercent } from "../shared/provider-usage";
import { attributeValue } from "./element-attributes";
import "./usage-meter.css";

/** The fill shows quota; the outline recedes from the right as time runs out. */
export function UsageMeter(_props: {
  quotaPercent: number;
  timePercent?: number;
  tone?: "normal" | "warning" | "critical";
  /** Include both values when they aren't already conveyed by the surrounding UI. */
  label?: string;
  class?: string;
}) {
  return (
    <span
      class={_props.class ? `usage-meter ${_props.class}` : "usage-meter"}
      data-tone={_props.tone ?? "normal"}
      role="img"
      aria-label={attributeValue(_props.label)}
      aria-hidden={attributeValue(_props.label ? undefined : true)}
      style={{
        "--usage-quota": `${clampPercent(_props.quotaPercent)}%`,
        "--usage-time": `${clampPercent(_props.timePercent ?? 0)}%`,
      }}
    >
      <span class="usage-meter-fill" />
      {_props.timePercent !== undefined && <span class="usage-meter-frame" />}
    </span>
  );
}
