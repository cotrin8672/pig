import { createMemo } from "solid-js";
import type { ContextSummary } from "../shared/context";
import type { Settings } from "../shared/settings";
import { type TipContent, useTooltip } from "./Tooltip";

/** Heading + detail line when usage is known; otherwise the plain title. */
export const contextTip = ({
  title,
  heading,
  detail,
}: ContextSummary): TipContent =>
  heading && detail
    ? { tier: "detail", label: heading, description: detail }
    : { tier: "label", label: title };
export function ContextMeter(props: {
  summary: ContextSummary;
  mode: Settings["contextDisplay"];
  action?: TipContent["action"];
}) {
  const title = createMemo(() => props.summary.title);
  const percent = createMemo(
    () => props.summary.percent ?? (props.mode === "used" ? 0 : 100),
  );
  const tooltip = useTooltip();
  return (
    <span
      class="context-indicator"
      role="img"
      aria-label={title()}
      {...tooltip(() => ({
        ...contextTip(props.summary),
        action: props.action,
        side: "top",
      }))}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <circle
          cx="7"
          cy="7"
          r="5"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          opacity="0.2"
        />
        <circle
          cx="7"
          cy="7"
          r="5"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          pathLength="100"
          opacity={percent() ? 1 : 0}
          stroke-dasharray={`${percent()} 100`}
          stroke-linecap="round"
          transform="rotate(-90 7 7)"
        />
      </svg>
      <span aria-hidden="true">{percent()}%</span>
    </span>
  );
}
