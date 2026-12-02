/** @jsxImportSource @solidjs/web */
import { createMemo, For } from "solid-js";
import { ContextMeter, contextTip } from "../../mainview/ContextMeter";
import { useStore } from "../../mainview/store";
import { TooltipBody, tooltipClass } from "../../mainview/Tooltip";
import { contextSummary } from "../../shared/context";
import { states } from "./context-meter-fixtures";
export function ContextMeterStates() {
  const language = useStore((s) => s.settings.language);
  return (
    <div class="cm-row">
      <For each={Object.entries(states)}>
        {([name, usage]) => (
          <For
            each={["used", "remaining"] as const}
            keyed={(mode) => `${name}-${mode}`}
          >
            {(item) => {
              const summary = createMemo(() =>
                contextSummary(usage, item(), language()),
              );
              const content = createMemo(() => contextTip(summary()));
              return (
                <figure>
                  <figcaption>
                    {name} · {item() === "used" ? "使用済み" : "残り"}
                  </figcaption>
                  <div class="cm-cell">
                    <div class={`${tooltipClass(content().tier)} cm-static`}>
                      <TooltipBody content={content()} />
                    </div>
                    <ContextMeter summary={summary()} mode={item()} />
                  </div>
                </figure>
              );
            }}
          </For>
        )}
      </For>
    </div>
  );
}
