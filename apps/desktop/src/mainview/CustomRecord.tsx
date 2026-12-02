import type { ChatRendererProps } from "@pig/chat-renderers";
import { createMemo, Show } from "solid-js";
import type { TranscriptRecord } from "../shared/transcript";
import { ChatContent } from "./ChatContent";
import { CompactionRecord } from "./CompactionRenderer";
import { customImageSources, customPresentation } from "./custom-data";
import { ImageGallery } from "./ImageGallery";
import { RecordData } from "./RecordData";
import { InboundMessage } from "./SenderBubble";
export function BuiltinCustomRecord(props: ChatRendererProps<"custom">) {
  const record = createMemo(() => props.data.raw as TranscriptRecord);
  const inbound = createMemo(() => {
    const currentRecord = record();
    return (
      currentRecord.kind === "message" &&
      currentRecord.message.role === "custom"
    );
  });
  const images = (
    <ImageGallery sources={customImageSources(props.data.content)} />
  );
  // Extension messages reach the agent like a prompt; draw them as one.
  return (
    <Show
      when={inbound()}
      fallback={<RecordData record={record()} images={images} />}
    >
      <InboundMessage record={record()} images={images} />
    </Show>
  );
}

/** Saved and live extension JSON use the same renderer contract. */
export function CustomRecord(props: { record: TranscriptRecord }) {
  const view = createMemo(() => customPresentation(props.record));
  return (
    <Show
      when={
        props.record.kind === "session-entry" &&
        props.record.entryType === "compaction"
      }
      fallback={
        <ChatContent
          kind="custom"
          contentKey={props.record.id}
          builtin={BuiltinCustomRecord}
          data={{
            id: props.record.id,
            entryId: props.record.entryId,
            customType: view().label,
            content: view().content,
            details: view().details,
            raw: props.record,
          }}
        />
      }
    >
      <CompactionRecord record={props.record} />
    </Show>
  );
}
