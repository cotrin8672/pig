/** @jsxImportSource @solidjs/web */

import type { ChatRendererProps } from "@pig/chat-renderers";
import { Dynamic } from "@solidjs/web";
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  Show,
} from "solid-js";
import { responseErrorKind } from "../shared/response-error";
import { ChatContent } from "./ChatContent";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { Check, CircleAlert, CircleStop, RotateCw } from "./lucide";
import { LazyDetails } from "./patterns/LazyDetails";
import "./transcript-notices.css";
export function BuiltinResponseError(_props: ChatRendererProps<"error">) {
  const translationDictionary = useTranslationDictionary();
  const reason = createMemo(() =>
    responseErrorKind(_props.data.message, _props.data.stopReason),
  );
  const stopped = createMemo(() => reason() === "stopped");
  const Icon = createMemo(() => (stopped() ? CircleStop : CircleAlert));
  const _value = createMemo(() =>
    translationDictionary().responseFailure(reason()),
  );
  return (
    <section
      class="response-error"
      data-reason={attributeValue(reason())}
      role={stopped() ? "status" : "alert"}
    >
      <div class="response-error-heading">
        <Dynamic component={Icon()} size={16} aria-hidden="true" />
        <strong>{_value().title}</strong>
      </div>
      <p>{_value().detail}</p>
      {!stopped() && _props.data.message && (
        <LazyDetails
          summary={translationDictionary().responseErrorDetails}
          name="error"
        >
          {() => <pre>{_props.data.message}</pre>}
        </LazyDetails>
      )}
    </section>
  );
}
function useSecondsUntil(at: Accessor<number | undefined>) {
  const deadline = createMemo(at);
  const [now, setNow] = createSignal(Date.now());
  createEffect(deadline, (value) => {
    if (!value) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  });
  return createMemo(() => {
    const value = deadline();
    return value ? Math.max(0, Math.ceil((value - now()) / 1000)) : 0;
  });
}
export function BuiltinRetryNotice(_props2: ChatRendererProps<"retry">) {
  const translationDictionary = useTranslationDictionary();
  const seconds = useSecondsUntil(() => _props2.data.waiting?.retryAt);
  return (
    <span
      class="response-retry"
      data-waiting={attributeValue(_props2.data.waiting ? "" : undefined)}
      role="status"
      aria-description={attributeValue(_props2.data.message)}
    >
      <Show
        when={_props2.data.waiting}
        fallback={
          <>
            <Check size={12} aria-hidden="true" />
            {translationDictionary().retryDone(_props2.data.attempt)}
          </>
        }
      >
        {(waiting) => (
          <>
            <RotateCw size={12} aria-hidden="true" />
            {translationDictionary().retryWaiting(
              _props2.data.attempt,
              waiting().maxAttempts,
              seconds(),
            )}
          </>
        )}
      </Show>
    </span>
  );
}
export function RetryNotice(data: ChatRendererProps<"retry">["data"]) {
  return (
    <ChatContent
      kind="retry"
      contentKey={`retry:${data.attempt}:${data.message}`}
      builtin={BuiltinRetryNotice}
      data={data}
    />
  );
}
export function ResponseError(_props3: {
  message: string;
  stopReason?: string;
}) {
  return (
    <ChatContent
      kind="error"
      contentKey={`${_props3.stopReason ?? "error"}:${_props3.message}`}
      builtin={BuiltinResponseError}
      data={{
        message: _props3.message,
        stopReason: _props3.stopReason,
      }}
    />
  );
}
