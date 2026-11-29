/** @jsxImportSource @solidjs/web */

import type { ChatRendererProps } from "@pig/chat-renderers";
import { createMemo } from "solid-js";
import type { TranscriptRecord } from "../shared/transcript";
import { ChatContent } from "./ChatContent";
import { CompactionRecord } from "./CompactionRenderer";
import { customImageSources, customPresentation } from "./custom-data";
import { ImageGallery } from "./ImageGallery";
import { RecordData } from "./RecordData";
import { InboundMessage } from "./SenderBubble";
export function BuiltinCustomRecord(_props: ChatRendererProps<"custom">) {
  const record = createMemo(() => _props.data.raw as TranscriptRecord);
  const inbound = createMemo(() => {
    const currentRecord = record();
    return (
      currentRecord.kind === "message" &&
      currentRecord.message.role === "custom"
    );
  });
  const images = (
    <ImageGallery sources={customImageSources(_props.data.content)} />
  );
  // Extension messages reach the agent like a prompt; draw them as one.
  return (
    <>
      {inbound() ? (
        <InboundMessage record={record()} images={images} />
      ) : (
        <RecordData record={record()} images={images} />
      )}
    </>
  );
}

/** Saved and live extension JSON use the same renderer contract. */
export function CustomRecord(_props2: { record: TranscriptRecord }) {
  const view = createMemo(() => customPresentation(_props2.record));
  return (
    <>
      {_props2.record.kind === "session-entry" &&
      _props2.record.entryType === "compaction" ? (
        <CompactionRecord record={_props2.record} />
      ) : (
        <ChatContent
          kind="custom"
          contentKey={_props2.record.id}
          builtin={BuiltinCustomRecord}
          data={{
            id: _props2.record.id,
            entryId: _props2.record.entryId,
            customType: view().label,
            content: view().content,
            details: view().details,
            raw: _props2.record,
          }}
        />
      )}
    </>
  );
}
