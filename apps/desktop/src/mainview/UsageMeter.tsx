import { clampPercent } from "../shared/provider-usage";
import { attributeValue } from "./element-attributes";
import "./usage-meter.css";

/** The fill shows quota; the outline recedes from the right as time runs out. */
export function UsageMeter(props: {
  quotaPercent: number;
  timePercent?: number;
  tone?: "normal" | "warning" | "critical";
  /** Include both values when they aren't already conveyed by the surrounding UI. */
  label?: string;
  class?: string;
}) {
  return (
    <span
      class={props.class ? `usage-meter ${props.class}` : "usage-meter"}
      data-tone={props.tone ?? "normal"}
      role="img"
      aria-label={props.label}
      aria-hidden={attributeValue(props.label ? undefined : true)}
      style={{
        "--usage-quota": `${clampPercent(props.quotaPercent)}%`,
        "--usage-time": `${clampPercent(props.timePercent ?? 0)}%`,
      }}
    >
      <span class="usage-meter-fill" />
      {props.timePercent !== undefined && <span class="usage-meter-frame" />}
    </span>
  );
}
