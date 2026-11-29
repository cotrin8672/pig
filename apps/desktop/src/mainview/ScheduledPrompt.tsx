import type { ChatRenderer, ChatRendererProps } from "@pig/chat-renderers";
import { createMemo, Show } from "solid-js";
import type { TranscriptRecord } from "../shared/transcript";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { Bot, CalendarClock } from "./lucide";
import "./scheduled-prompt.css";
import { MessageBubble } from "./patterns/MessageBubble";
import { SenderHead } from "./SenderBubble";
import { scheduledMarker } from "./scheduled-prompt-model";

/** The label riding on top of a scheduled prompt's bubble. */
export function ScheduledHead(_props: { name: string; session?: string }) {
  const translationDictionary = useTranslationDictionary();
  const agentToolTranslations = createMemo(
    () => translationDictionary().agentTools,
  );
  return (
    <SenderHead
      icon={<CalendarClock size={12} aria-hidden="true" />}
      label={agentToolTranslations().scheduled}
      name={_props.name}
      detail={_props.session}
    />
  );
}

/** Separate-session jobs: the prompt as a scheduled bubble, then its result. */
export function ScheduledPromptRecord(_props2: ChatRendererProps<"custom">) {
  const translationDictionary = useTranslationDictionary();
  const agentToolTranslations = createMemo(
    () => translationDictionary().agentTools,
  );
  const marker = createMemo(() =>
    scheduledMarker(_props2.data.raw as TranscriptRecord),
  );
  return (
    <Show when={marker()}>
      {(marker) => {
        return (
          <Show
            when={!(marker().mode === "subagent_start")}
            fallback={
              <div class="response-turn">
                <article class="message user">
                  <div class="user-turn">
                    <MessageBubble
                      sender={
                        <ScheduledHead
                          name={marker().jobName}
                          session={marker().model}
                        />
                      }
                    >
                      {marker().prompt}
                    </MessageBubble>
                  </div>
                </article>
              </div>
            }
          >
            {(_visible) => {
              const failed = createMemo(
                () => marker().mode === "subagent_error",
              );
              return (
                <article
                  class="scheduled-result"
                  data-ui-surface="card"
                  data-failed={attributeValue(failed())}
                >
                  <header>
                    <Bot size={13} aria-hidden="true" />
                    <span>
                      {agentToolTranslations().scheduledSession(
                        marker().jobName,
                      )}
                    </span>
                    {marker().model && <small>{marker().model}</small>}
                  </header>
                  <p>
                    {(failed() ? marker().error : marker().output) ||
                      agentToolTranslations().noOutput}
                  </p>
                </article>
              );
            }}
          </Show>
        );
      }}
    </Show>
  );
}
export const scheduledPromptRenderer: ChatRenderer<"custom"> = {
  id: "builtin:pi-schedule-prompt-marker",
  kind: "custom",
  match: (data) => data.customType === "scheduled_prompt",
  component: ScheduledPromptRecord,
};
