/** @jsxImportSource @solidjs/web */

import { For } from "solid-js";
import { effortLabels } from "../shared/effort";
import type { Effort } from "../shared/rpc-schema";
import { attributeValue } from "./element-attributes";

/** Keep the widest supported label's width when the selected effort changes. */
export function EffortChip(_props: {
  levels: readonly Effort[];
  effort: Effort;
}) {
  return (
    <>
      {_props.levels.length < 2 ? null : (
        <span class="picker-effort-label">
          {
            <For each={_props.levels} keyed={(level) => level}>
              {(_item, _index) => (
                <span
                  data-active={attributeValue(
                    _item() === _props.effort || undefined,
                  )}
                  aria-hidden={attributeValue(
                    _item() !== _props.effort || undefined,
                  )}
                >
                  {effortLabels[_item()]}
                </span>
              )}
            </For>
          }
        </span>
      )}
    </>
  );
}
