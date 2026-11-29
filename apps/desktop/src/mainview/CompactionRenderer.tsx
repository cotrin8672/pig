/** @jsxImportSource @solidjs/web */

import type { ChatRenderData, ChatRendererProps } from "@pig/chat-renderers";
import { Dynamic } from "@solidjs/web";
import { createMemo } from "solid-js";
import type { TranscriptRecord } from "../shared/transcript";
import { ChatContent } from "./ChatContent";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { FoldVertical, LoaderCircle } from "./lucide";
import { Markdown } from "./MessageContent";
import { LazyDetails } from "./patterns/LazyDetails";
import "./transcript-notices.css";
export function BuiltinCompaction(_props: ChatRendererProps<"compaction">) {
  const translationDictionary = useTranslationDictionary();
  const Icon = createMemo(() =>
    _props.data.active ? LoaderCircle : FoldVertical,
  );
  return (
    <section
      class="compaction-card"
      data-active={attributeValue(_props.data.active ? "" : undefined)}
      aria-label={attributeValue(
        _props.data.active
          ? translationDictionary().compactionWorking
          : translationDictionary().compactionDone,
      )}
    >
      <div class="compaction-heading" role="status">
        <Dynamic component={Icon()} size={16} aria-hidden="true" />
        <strong>
          {_props.data.active
            ? translationDictionary().compactionWorking
            : translationDictionary().compactionDone}
        </strong>
      </div>
      <p>
        {_props.data.active
          ? translationDictionary().compactionDescription
          : _props.data.tokensBefore !== undefined
            ? translationDictionary().compactionTokens(
                _props.data.tokensBefore.toLocaleString(),
              )
            : translationDictionary().compactionFinished}
      </p>
      {!_props.data.active && _props.data.summary && (
        <LazyDetails
          summary={translationDictionary().compactionSummary}
          name="compaction"
        >
          {() => (
            <div class="prose">
              <Markdown text={_props.data.summary ?? ""} />
            </div>
          )}
        </LazyDetails>
      )}
    </section>
  );
}
export function Compaction(data: ChatRenderData["compaction"]) {
  return (
    <ChatContent kind="compaction" data={data} builtin={BuiltinCompaction} />
  );
}
export function CompactionRecord(_props2: { record: TranscriptRecord }) {
  const entry = createMemo(() => {
    const record = _props2.record,
      data = record.kind === "session-entry" ? record.data : undefined;
    if (!data || typeof data !== "object")
      return { summary: undefined, tokensBefore: undefined };
    const summary = "summary" in data ? data.summary : undefined,
      tokens = "tokensBefore" in data ? data.tokensBefore : undefined;
    return {
      summary: typeof summary === "string" ? summary : undefined,
      tokensBefore:
        typeof tokens === "number" && Number.isFinite(tokens) && tokens >= 0
          ? tokens
          : undefined,
    };
  });
  return (
    <Compaction
      active={false}
      summary={entry().summary}
      tokensBefore={entry().tokensBefore}
    />
  );
}
