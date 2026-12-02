import Check from "@lucide/solid/icons/check";
import CircleAlert from "@lucide/solid/icons/circle-exclamation-point";
import CircleStop from "@lucide/solid/icons/circle-stop";
import RotateCw from "@lucide/solid/icons/rotate-cw";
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
import { useTranslationDictionary } from "./i18n";
import { LazyDetails } from "./patterns/LazyDetails";
import "./transcript-notices.css";
export function BuiltinResponseError(props: ChatRendererProps<"error">) {
  const translationDictionary = useTranslationDictionary();
  const reason = createMemo(() =>
    responseErrorKind(props.data.message, props.data.stopReason),
  );
  const stopped = createMemo(() => reason() === "stopped");
  const Icon = createMemo(() => (stopped() ? CircleStop : CircleAlert));
  const failure = createMemo(() =>
    translationDictionary().responseFailure(reason()),
  );
  return (
    <section
      class="response-error"
      data-reason={reason()}
      role={stopped() ? "status" : "alert"}
    >
      <div class="response-error-heading">
        <Dynamic component={Icon()} size={16} aria-hidden="true" />
        <strong>{failure().title}</strong>
      </div>
      <p>{failure().detail}</p>
      {!stopped() && props.data.message && (
        <LazyDetails
          summary={translationDictionary().responseErrorDetails}
          name="error"
        >
          {() => <pre>{props.data.message}</pre>}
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
export function BuiltinRetryNotice(props: ChatRendererProps<"retry">) {
  const translationDictionary = useTranslationDictionary();
  const seconds = useSecondsUntil(() => props.data.waiting?.retryAt);
  return (
    <span
      class="response-retry"
      data-waiting={props.data.waiting ? "" : undefined}
      role="status"
      aria-description={props.data.message}
    >
      <Show
        when={props.data.waiting}
        fallback={
          <>
            <Check size={12} aria-hidden="true" />
            {translationDictionary().retryDone(props.data.attempt)}
          </>
        }
      >
        {(waiting) => (
          <>
            <RotateCw size={12} aria-hidden="true" />
            {translationDictionary().retryWaiting(
              props.data.attempt,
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
export function ResponseError(props: { message: string; stopReason?: string }) {
  return (
    <ChatContent
      kind="error"
      contentKey={`${props.stopReason ?? "error"}:${props.message}`}
      builtin={BuiltinResponseError}
      data={{ message: props.message, stopReason: props.stopReason }}
    />
  );
}
