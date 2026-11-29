import { Show } from "solid-js";
import { Chat } from "../../mainview/App";
import { Notifications } from "../../mainview/Notifications";
import { useStore } from "../../mainview/store";

export default function ChatScreenPreview() {
  const snapshot = useStore((state) => state.snapshots[state.active ?? ""]);
  return (
    <div class="app-shell current-ui-screen">
      <Show when={snapshot()}>
        {(currentSnapshot) => <Chat snapshot={currentSnapshot()} />}
      </Show>
      <Notifications />
    </div>
  );
}
