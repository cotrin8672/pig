/** @jsxImportSource @solidjs/web */
import type { DraftContent } from "../shared/runtime-contract";
import { expandedDraft } from "./draft-store";
import { UserMessage } from "./MessageContent";
export function PendingUserMessage(_props: {
  content: DraftContent;
  sessionId: string;
  timestamp: number;
  arrivalRef?: (node: HTMLElement) => void;
}) {
  return (
    <div class="response-turn">
      <article ref={_props.arrivalRef} class="message user">
        <UserMessage
          sessionId={_props.sessionId}
          disabled
          message={{
            role: "user",
            timestamp: _props.timestamp,
            content: [
              {
                type: "text",
                text: expandedDraft(_props.content),
              },
              ..._props.content.images.map(({ image }) => image),
            ],
          }}
        />
      </article>
    </div>
  );
}
