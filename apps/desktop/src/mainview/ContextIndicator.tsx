/** @jsxImportSource @solidjs/web */
import { contextSummary } from "../shared/context";
import type { ContextUsage } from "../shared/rpc-schema";
import { ContextMeter } from "./ContextMeter";
import { useStore } from "./store";
import type { TipContent } from "./Tooltip";
export function ContextIndicator(_props: {
  usage?: ContextUsage | null;
  action?: TipContent["action"];
}) {
  const _value = useStore((s) => s.settings);
  return (
    <ContextMeter
      summary={contextSummary(
        _props.usage,
        _value().contextDisplay,
        _value().language,
      )}
      mode={_value().contextDisplay}
      action={_props.action}
    />
  );
}
