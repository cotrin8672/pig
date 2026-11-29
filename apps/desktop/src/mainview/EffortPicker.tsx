/** @jsxImportSource @solidjs/web */
import { createMemo } from "solid-js";
import type { Effort } from "../shared/rpc-schema";
import { EffortSlider } from "./EffortSlider";
import type { ModelPickerSnapshot } from "./model-picker-view";
import { changeSelection } from "./Picker";
import { requestSelection, rpc } from "./rpc";
import { useStore } from "./store";
export function EffortPicker(_props: { snapshot: ModelPickerSnapshot }) {
  const id = createMemo(() => _props.snapshot.info.id);
  return (
    <EffortSlider
      levels={_props.snapshot.effortLevels}
      value={_props.snapshot.effort}
      onCommit={async (effort: Effort) => {
        // changeSelection reports errors itself; reject so the slider snaps back.
        await changeSelection(
          _props.snapshot.address,
          {
            ..._props.snapshot,
            effort,
          },
          () =>
            requestSelection(_props.snapshot.address, () =>
              rpc.request.setEffort({
                ..._props.snapshot.address,
                effort,
              }),
            ),
        );
        if (useStore.getState().snapshots[id()]?.effort !== effort)
          throw new Error("Effort not applied");
      }}
    />
  );
}
