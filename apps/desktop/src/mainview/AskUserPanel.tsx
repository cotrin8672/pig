import { createEffect, createMemo, createSignal, For } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";

// biome-ignore-all lint/suspicious/noArrayIndexKey: Questions and options keep their order.

import type { AskAnswer, AskQuestion } from "../shared/ask-user";
import type { UIReply, UIRequest } from "../shared/extension-ui";
import type { SessionAddress } from "../shared/runtime-contract";
import { sameAddress } from "./chat-snapshot";
import { useTranslationDictionary } from "./i18n";
import { Check, MessageCircleQuestion } from "./lucide";
import { Button } from "./primitives/Button";
import { TextField } from "./primitives/TextField";
import { rpc } from "./rpc";
import { SolidBlurFilter } from "./SolidBlurFilter";
import { showError, useStore } from "./store";
import { uiKey, validReply } from "./ui-request-state";
import "./agent-tools.css";
type Ask = Extract<
  UIRequest,
  {
    kind: "ask";
  }
>;
/** `text` is the free answer, or the comment once an option is picked. */
type Draft = {
  picked: string[];
  text: string;
};
const empty: Draft = {
  picked: [],
  text: "",
};
function answerOf(
  entry: AskQuestion,
  draft: Draft,
  allowComment: boolean,
): AskAnswer | undefined {
  const text = draft.text.trim();
  if (draft.picked.length)
    return {
      kind: "selection",
      selections: draft.picked,
      ...(allowComment && text
        ? {
            comment: text,
          }
        : {}),
    };
  if (text && (entry.allowFreeform || !entry.options.length))
    return {
      kind: "freeform",
      text,
    };
}

/**
 * pi-ask-user's prompt as a panel above this chat's Composer. Clicking a
 * single-choice option answers at once; one text field takes the free answer
 * or the comment. Absolutely placed, so it never moves the Composer or the
 * conversation.
 */
export function AskUserPanel(_props: { address: SessionAddress }) {
  const request = useStore((s) =>
    s.pendingUI.find(
      (item): item is Ask =>
        item.kind === "ask" && sameAddress(item, _props.address),
    ),
  );
  const requests = createMemo(() => {
    const currentRequest = request();
    return currentRequest ? [currentRequest] : [];
  });
  return (
    <For each={requests()} keyed={uiKey}>
      {(currentRequest) => <AskForm request={currentRequest()} />}
    </For>
  );
}
export function AskForm(_props2: { request: Ask }) {
  const translationDictionary = useTranslationDictionary();
  const agentToolTranslations = createMemo(
    () => translationDictionary().agentTools,
  );
  const [drafts, setDrafts] = createSignal<Draft[]>(
    (() => _props2.request.questions.map(() => empty))(),
  );
  const [step, setStep] = createSignal(0);
  const [submitting, setSubmitting] = createSignal(false);
  const sent = {
    current: false,
  };
  const total = createMemo(() => _props2.request.questions.length);
  const answersOf = (list: Draft[]) =>
    _props2.request.questions.map((entry, i) =>
      answerOf(entry, list[i] ?? empty, _props2.request.allowComment),
    );
  const answers = createMemo(() => answersOf(drafts()));
  const entry = createMemo(() => _props2.request.questions[step()]);
  const draft = createMemo(() => drafts()[step()] ?? empty);
  const free = createMemo(
    () => entry().allowFreeform || !entry().options.length,
  );
  const complete = createMemo(() => answers().every(Boolean));
  async function reply(answer: UIReply) {
    if (sent.current || !validReply(_props2.request, answer)) return;
    sent.current = true;
    setSubmitting(true);
    try {
      await rpc.request.resolveExtensionUI(answer);
    } catch (failure) {
      sent.current = false;
      setSubmitting(false);
      showError(failure);
    }
  }
  const submit = (value: (AskAnswer | undefined)[]) =>
    void reply({
      ..._props2.request,
      kind: "ask",
      value: value as AskAnswer[],
    });
  const cancel = () =>
    void reply({
      ..._props2.request,
      kind: "cancel",
    });
  createEffect(
    createMemo(() => [_props2.request], {
      equals: shallow,
    }),
    () => {
      const _current = _props2.request;
      if (_current.expiresAt === undefined) return;
      // Deadline is cancellation, as for every other extension dialog.
      const timer = setTimeout(
        () => {
          if (sent.current) return;
          sent.current = true;
          void rpc.request
            .resolveExtensionUI({
              ..._current,
              kind: "cancel",
            })
            .catch(showError);
        },
        Math.max(0, _current.expiresAt - Date.now()),
      );
      return () => clearTimeout(timer);
    },
  );
  const edit = (index: number, change: (draft: Draft) => Draft) => {
    const next = drafts().map((draft, i) =>
      i === index ? change(draft) : draft,
    );
    setDrafts(next);
    return next;
  };
  /** Send once every question has an answer, else go to the next open one. */
  function advance(list: Draft[]) {
    const value = answersOf(list);
    if (value.every(Boolean)) return submit(value);
    const order = [...value.keys()].map((i) => (step() + 1 + i) % total());
    setStep(order.find((i) => !value[i]) ?? step());
  }
  function pick(index: number, entry: AskQuestion, title: string) {
    if (!entry.allowMultiple)
      return advance(
        edit(index, (draft) => ({
          picked: [title],
          text: _props2.request.allowComment ? draft.text : "",
        })),
      );
    edit(index, (draft) => ({
      ...draft,
      picked: draft.picked.includes(title)
        ? draft.picked.filter((item) => item !== title)
        : [...draft.picked, title],
    }));
  }
  return (
    <form
      class="ask-panel"
      aria-label={attributeValue(_props2.request.title)}
      onSubmit={(event) => {
        event.preventDefault();
        if (answers()[step()]) advance(drafts());
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.isComposing) {
          event.preventDefault();
          cancel();
        }
      }}
    >
      {/* Panels in other panes repeat the same filter; any copy resolves. */}
      <SolidBlurFilter id="ask-panel-solid" />
      <For
        each={[
          {
            key: step(),
          },
        ]}
        keyed={(_identity2) => _identity2.key}
      >
        {() => (
          <fieldset disabled={submitting()}>
            {/* The question is the header: no separate title row. */}
            <legend>
              <MessageCircleQuestion size={13} aria-hidden="true" />
              <span>{entry().question}</span>
              {total() > 1 && (
                <small>
                  {step() + 1}/{total()}
                </small>
              )}
            </legend>
            <div class="ask-panel-body">
              {total() > 1 && _props2.request.title && (
                <p class="agent-context">{_props2.request.title}</p>
              )}
              {entry().context && (
                <p class="agent-context">{entry().context}</p>
              )}
              {entry().options.length > 0 && (
                <ul class="agent-options">
                  {
                    <For each={entry().options} keyed={false}>
                      {(_item, _index) => {
                        const picked = createMemo(() =>
                          draft().picked.includes(_item().title),
                        );
                        return (
                          <li data-picked={attributeValue(picked())}>
                            <button
                              type="button"
                              aria-pressed={attributeValue(picked())}
                              onClick={() =>
                                pick(step(), entry(), _item().title)
                              }
                            >
                              <span class="agent-key" aria-hidden="true">
                                {picked() ? <Check size={11} /> : _index + 1}
                              </span>
                              <strong>{_item().title}</strong>
                              {_item().description && (
                                <small>{_item().description}</small>
                              )}
                            </button>
                          </li>
                        );
                      }}
                    </For>
                  }
                </ul>
              )}
            </div>
          </fieldset>
        )}
      </For>
      {/* Text field and actions share one row. */}
      <div class="ask-panel-actions">
        {(free() || _props2.request.allowComment) && (
          <TextField
            aria-label={attributeValue(
              free()
                ? agentToolTranslations().answer
                : agentToolTranslations().comment,
            )}
            placeholder={
              free()
                ? agentToolTranslations().answer
                : agentToolTranslations().comment
            }
            value={draft().text}
            disabled={submitting()}
            onInput={(event) => {
              const text = event.currentTarget.value;
              // Without comments, typing switches to a free answer.
              edit(step(), (current) => ({
                picked: _props2.request.allowComment ? current.picked : [],
                text,
              }));
            }}
          />
        )}
        <button type="button" onClick={cancel} disabled={submitting()}>
          {translationDictionary().cancel}
        </button>
        {step() > 0 && (
          <button
            type="button"
            onClick={() => setStep(step() - 1)}
            disabled={submitting()}
          >
            {translationDictionary().Back}
          </button>
        )}
        <Button
          type="submit"
          variant="primary"
          disabled={submitting() || !answers()[step()]}
        >
          {complete()
            ? translationDictionary().Send
            : agentToolTranslations().nextQuestion}
        </Button>
      </div>
    </form>
  );
}
