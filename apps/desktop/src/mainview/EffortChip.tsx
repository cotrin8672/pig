import { For, Show } from "solid-js";
import { effortLabels } from "../shared/effort";
import type { Effort } from "../shared/rpc-schema";
import { attributeValue } from "./element-attributes";

/** Keep the widest supported label's width when the selected effort changes. */
export function EffortChip(props: {
  levels: readonly Effort[];
  effort: Effort;
}) {
  return (
    <Show
      when={props.levels.length < 2}
      fallback={
        <span class="picker-effort-label">
          <For each={props.levels}>
            {(item) => (
              <span
                data-active={attributeValue(item === props.effort || undefined)}
                aria-hidden={attributeValue(item !== props.effort || undefined)}
              >
                {effortLabels[item]}
              </span>
            )}
          </For>
        </span>
      }
    >
      {null}
    </Show>
  );
}
