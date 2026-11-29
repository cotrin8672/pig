import type { JSX } from "@solidjs/web";
import { createMemo, For, Show } from "solid-js";
import type { TranscriptRecord } from "../shared/transcript";
import { customPresentation, dataText } from "./custom-data";

type RecordBlock = { kind: "text" | "data"; text: string };
export function RecordData(props: {
  record: TranscriptRecord;
  images?: JSX.Element;
}) {
  const view = createMemo(() => customPresentation(props.record));
  return (
    <Show when={!view().hidden}>
      {(_visible) => {
        const blocks = createMemo(() => {
          const content = view().content,
            values: readonly unknown[] = Array.isArray(content)
              ? content
              : [content];
          // Keep hidden slots so remaining blocks retain their original index owners.
          return values.map((block): RecordBlock | undefined => {
            if (block == null) return undefined;
            if (typeof block === "string") return { kind: "text", text: block };
            if (typeof block === "object" && "type" in block) {
              if (block.type === "image") return undefined;
              if (
                block.type === "text" &&
                "text" in block &&
                typeof block.text === "string"
              )
                return { kind: "text", text: block.text };
            }
            return { kind: "data", text: dataText(block, true) };
          });
        });
        return (
          <section class="custom-record">
            <small>{view().label}</small>
            {props.images}
            <For each={blocks()} keyed={false}>
              {(block) => (
                <Show when={block()}>
                  {(current) => (
                    <>
                      {current().kind === "text" ? (
                        <p style={{ "white-space": "pre-wrap" }}>
                          {current().text}
                        </p>
                      ) : (
                        <pre>{current().text}</pre>
                      )}
                    </>
                  )}
                </Show>
              )}
            </For>
          </section>
        );
      }}
    </Show>
  );
}
