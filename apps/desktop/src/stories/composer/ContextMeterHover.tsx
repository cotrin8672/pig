import ArrowUp from "@lucide/solid/icons/arrow-up";
import { ContextIndicator } from "../../mainview/ContextIndicator";
import { TooltipLayer } from "../../mainview/Tooltip";
import { type HoverArgs, states } from "./context-meter-fixtures";

/** Composer shell with the shipped ring; hover it. */
export function ContextMeterHover(props: HoverArgs) {
  return (
    <TooltipLayer>
      <div class="composer cm-composer">
        <div class="mt-text">メッセージを入力…</div>
        <div class="composer-toolbar">
          <div class="composer-pickers">
            <ContextIndicator usage={states[props.state]} />
          </div>
          <div class="send-controls">
            <button type="button" class="send-button" aria-label="送信">
              <ArrowUp size={16} />
            </button>
          </div>
        </div>
      </div>
    </TooltipLayer>
  );
}
