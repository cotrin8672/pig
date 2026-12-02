import type { DraftContent } from "../shared/runtime-contract";
import { expandedDraft } from "./draft-store";
import { UserMessage } from "./MessageContent";
export function PendingUserMessage(props: {
  content: DraftContent;
  sessionId: string;
  timestamp: number;
  arrivalRef?: (node: HTMLElement) => void;
}) {
  return (
    <div class="response-turn">
      <article ref={props.arrivalRef} class="message user">
        <UserMessage
          sessionId={props.sessionId}
          disabled
          message={{
            role: "user",
            timestamp: props.timestamp,
            content: [
              { type: "text", text: expandedDraft(props.content) },
              ...props.content.images.map(({ image }) => image),
            ],
          }}
        />
      </article>
    </div>
  );
}
