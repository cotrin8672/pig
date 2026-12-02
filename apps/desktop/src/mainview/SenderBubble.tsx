import type { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  Show,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { TranscriptRecord } from "../shared/transcript";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { inboundMessage } from "./inbound-message";
import Bot from "@lucide/solid/icons/bot";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import ChevronUp from "@lucide/solid/icons/chevron-up";
import Puzzle from "@lucide/solid/icons/puzzle";
import { MessageBubble } from "./patterns/MessageBubble";
import "./sender-bubble.css";

/** The label riding on top of a bubble the user did not type. */
export function SenderHead(_props: {
  icon: JSX.Element;
  label?: string;
  name: string;
  detail?: string;
  failed?: boolean;
}) {
  return (
    <span
      class="sender-head"
      data-failed={attributeValue(_props.failed || undefined)}
    >
      {_props.icon}
      {_props.label && <span>{_props.label}</span>}
      <strong>{_props.name}</strong>
      {_props.detail && <span class="sender-detail">{_props.detail}</span>}
    </span>
  );
}

/** An extension message to the agent: drawn as someone else's message, not as a tool card. */
export function InboundMessage(_props2: {
  record: TranscriptRecord;
  images?: JSX.Element;
}) {
  const translationDictionary = useTranslationDictionary();
  const agentToolTranslations = () => translationDictionary().agentTools;
  const [open, setOpen] = createSignal(false);
  const [long, setLong] = createSignal(false);
  const inbound = createMemo(() => inboundMessage(_props2.record));
  return (
    <Show when={inbound()}>
      {(message) => {
        const [body, setBody] = createSignal<HTMLDivElement | null>(null);
        const detail = createMemo(() => {
          const status = message().status;
          return status
            ? (agentToolTranslations().statuses[status] ?? status)
            : undefined;
        });
        createEffect(
          createMemo(() => [open(), body(), message().text] as const, {
            equals: shallow,
          }),
          ([expanded, element, text]) => {
            if (!element || !text) {
              setLong(false);
              return;
            }
            if (expanded) return;
            const measure = () =>
              setLong(element.scrollHeight > element.clientHeight + 1);
            measure();
            const observer = new ResizeObserver(measure);
            observer.observe(element);
            return () => observer.disconnect();
          },
        );
        const head = (
          <SenderHead
            icon={
              message().subagent ? (
                <Bot size={12} aria-hidden="true" />
              ) : (
                <Puzzle size={12} aria-hidden="true" />
              )
            }
            name={message().sender}
            detail={detail()}
            failed={message().status === "failed"}
          />
        );
        return (
          <div class="response-turn" data-record-id={_props2.record.id}>
            <article class="message user">
              <div class="user-turn">
                {_props2.images}
                <MessageBubble sender={head}>
                  <Show when={!!message().text}>
                    {(_text) => {
                      let ownedBody: HTMLDivElement | null = null;
                      onCleanup(() =>
                        setBody((current) =>
                          current === ownedBody ? null : current,
                        ),
                      );
                      return (
                        <div
                          ref={(element) => {
                            ownedBody = element;
                            setBody(element);
                          }}
                          class="sender-body"
                          data-long={attributeValue(long() || undefined)}
                          data-open={attributeValue(open() || undefined)}
                        >
                          {message().text}
                        </div>
                      );
                    }}
                  </Show>
                  {(long() || open()) && (
                    <button
                      type="button"
                      class="sender-toggle"
                      aria-expanded={attributeValue(open())}
                      onClick={() => setOpen((value) => !value)}
                    >
                      {open()
                        ? agentToolTranslations().collapse
                        : agentToolTranslations().expand}
                      {open() ? (
                        <ChevronUp size={13} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={13} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </MessageBubble>
              </div>
            </article>
          </div>
        );
      }}
    </Show>
  );
}
