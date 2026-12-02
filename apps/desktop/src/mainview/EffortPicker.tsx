import { createMemo } from "solid-js";
import type { Effort } from "../shared/rpc-schema";
import { EffortSlider } from "./EffortSlider";
import type { ModelPickerSnapshot } from "./model-picker-view";
import { changeSelection } from "./Picker";
import { requestSelection, rpc } from "./rpc";
import { useStore } from "./store";
export function EffortPicker(props: { snapshot: ModelPickerSnapshot }) {
  const id = createMemo(() => props.snapshot.info.id);
  return (
    <EffortSlider
      levels={props.snapshot.effortLevels}
      value={props.snapshot.effort}
      onCommit={async (effort: Effort) => {
        // changeSelection reports errors itself; reject so the slider snaps back.
        await changeSelection(
          props.snapshot.address,
          { ...props.snapshot, effort },
          () =>
            requestSelection(props.snapshot.address, () =>
              rpc.request.setEffort({ ...props.snapshot.address, effort }),
            ),
        );
        if (useStore.getState().snapshots[id()]?.effort !== effort)
          throw new Error("Effort not applied");
      }}
    />
  );
}
