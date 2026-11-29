import { createEffect, createMemo, For } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { Snapshot } from "../shared/rpc-schema";
import { RESUME_REQUEST_PREFIX } from "../shared/runtime-contract";
import { createExternal } from "./external-state";
import { usePendingArrival } from "./MessageQueue";
import { PendingUserMessage } from "./PendingUserMessage";
import { sends } from "./rpc";
import { isPendingSteer } from "./send-controller";
import { transcriptRequestIds } from "./transcript-requests";

/** Reconcile by request identity, never by matching text or timestamps. */
export function OptimisticMessages(props: {
  snapshot: Snapshot;
  onChange?: () => void;
}) {
  const tick = createExternal(sends.subscribe, sends.getTick);
  const entries = createMemo(() => {
    tick();
    const snapshot = props.snapshot;
    return sends
      .optimistic(snapshot.address)
      .filter(
        (send) =>
          !send.key.requestId.startsWith(RESUME_REQUEST_PREFIX) &&
          !isPendingSteer(send, snapshot.transcript.running) &&
          !transcriptRequestIds(snapshot.transcript.records).has(
            send.key.requestId,
          ),
      )
      .flatMap((send) =>
        send.content
          ? [
              {
                id: send.key.requestId,
                content: send.content,
                timestamp: send.timestamp ?? 0,
              },
            ]
          : [],
      );
  });
  const arrival = usePendingArrival(
    entries,
    () => props.snapshot.ready !== false,
  );
  createEffect(
    createMemo(() => ({ tick: tick(), change: props.onChange }), {
      equals: shallow,
    }),
    ({ change }) => {
      if (!change) return;
      const frame = requestAnimationFrame(change);
      return () => cancelAnimationFrame(frame);
    },
  );
  return (
    <For each={entries()} keyed={(entry) => entry.id}>
      {(entry) => (
        <PendingUserMessage
          arrivalRef={arrival(entry().id, entry().content)}
          sessionId={props.snapshot.info.id}
          timestamp={entry().timestamp}
          content={entry().content}
        />
      )}
    </For>
  );
}
