import { contextSummary } from "../shared/context";
import type { ContextUsage } from "../shared/rpc-schema";
import { ContextMeter } from "./ContextMeter";
import { useStore } from "./store";
import type { TipContent } from "./Tooltip";
export function ContextIndicator(props: {
  usage?: ContextUsage | null;
  action?: TipContent["action"];
}) {
  const settings = useStore((s) => s.settings);
  return (
    <ContextMeter
      summary={contextSummary(
        props.usage,
        settings().contextDisplay,
        settings().language,
      )}
      mode={settings().contextDisplay}
      action={props.action}
    />
  );
}
