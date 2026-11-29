import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  untrack,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { RemoteTranscript } from "../shared/remote-workspace";
import { ChatLayout } from "./ChatLayout";
import { ChatTextArea } from "./ChatTextArea";
import { ComposerFrame } from "./ComposerFrame";
import { MarkdownImageOrigin } from "./MarkdownImage";
import { AnswerMarkdown } from "./MessageContent";
import { navigate } from "./navigation";
import { ComposerForm } from "./patterns/ComposerForm";
import { MessageBubble } from "./patterns/MessageBubble";
import { Button } from "./primitives/Button";
import {
  acceptRemoteSend,
  type RemotePending,
  readRemoteDraft,
  remote,
  remoteDraftKey,
  remoteSendAccepted,
  saveRemoteDraft,
} from "./remote-workspace";
import { showError, useStore } from "./store";
import { usePathTooltip } from "./Tooltip";
import { findRemoteProject } from "./ui-selectors";
import "./remote-workspace.css";

type Target = NonNullable<ReturnType<typeof useStore.getState>["remoteThread"]>;
export function RemoteConversation() {
  const target = useStore((state) => state.remoteThread);
  const targets = createMemo(() => {
    const current = target();
    return current ? [current] : [];
  });
  return (
    <For
      each={targets()}
      keyed={(current) => JSON.stringify([current.host, current.view])}
      fallback={
        <Button onClick={() => navigate("pairing")}>接続先を選ぶ</Button>
      }
    >
      {(current) => <Thread target={current()} />}
    </For>
  );
}
function Thread(props: { target: Target }) {
  const initialTarget = untrack(() => props.target),
    host = initialTarget.host;
  const storageKey = remoteDraftKey(host, initialTarget.chat),
    saved = readRemoteDraft(storageKey);
  const [view, setView] = createSignal(initialTarget.view);
  const [page, setPage] = createSignal<RemoteTranscript>();
  const [past, setPast] = createSignal<RemoteTranscript[]>([]);
  const [draft, setDraft] = createSignal(saved.text ?? "");
  const [pending, setPending] = createSignal(saved.pending);
  const firstSend = initialTarget.firstSend;
  const [busy, setBusy] = createSignal(!!firstSend);
  const [olderBusy, setOlderBusy] = createSignal(false);
  const [offline, setOffline] = createSignal(false);
  const [refresh, setRefresh] = createSignal(0);
  let alive = true,
    sending = false;
  const thread: { current: HTMLElement | null } = { current: null };
  onCleanup(() => {
    alive = false;
  });
  const currentThread = () =>
    alive &&
    props.target.host === host &&
    props.target.view === initialTarget.view;
  function save(
    text: string,
    unresolved?: RemotePending,
    settled = pending()?.id,
  ) {
    saveRemoteDraft(storageKey, text, unresolved, settled);
    setDraft(text);
    setPending(unresolved);
  }
  const refreshDraft = () => {
    if (!currentThread()) return;
    const savedDraft = readRemoteDraft(storageKey);
    setDraft(savedDraft.text ?? "");
    setPending(savedDraft.pending);
    setRefresh((revision) => revision + 1);
  };
  createEffect(
    createMemo(() => [pending(), busy()] as const, { equals: shallow }),
    ([pendingRequest, isBusy]) => {
      if (!pendingRequest || isBusy) return;
      if (readRemoteDraft(storageKey).pending?.id !== pendingRequest.id) {
        refreshDraft();
        return;
      }
      const accepted = (event: Event) => {
        if (event instanceof CustomEvent && event.detail === pendingRequest.id)
          refreshDraft();
      };
      remoteSendAccepted.addEventListener(storageKey, accepted);
      return () => remoteSendAccepted.removeEventListener(storageKey, accepted);
    },
  );
  if (firstSend)
    void firstSend.then((accepted) => {
      if (!currentThread()) return;
      setBusy(false);
      if (accepted) refreshDraft();
    });
  createEffect(
    createMemo(() => [view(), refresh()] as const, { equals: shallow }),
    ([requestedView]) => {
      let active = true,
        timer: ReturnType<typeof setTimeout> | undefined;
      const currentRequest = () =>
        active && currentThread() && view() === requestedView;
      async function poll() {
        let delay = 5000;
        try {
          const next = await remote(host, { op: "read", view: requestedView });
          if (!currentRequest()) return;
          setPage(next);
          if (next.view && next.view !== requestedView) {
            setPast([]);
            setView(next.view);
          }
          setOffline(false);
          delay = next.running ? 1500 : 5000;
        } catch {
          if (currentRequest()) setOffline(true);
        }
        if (currentRequest()) timer = setTimeout(poll, delay);
      }
      void poll();
      return () => {
        active = false;
        clearTimeout(timer);
      };
    },
  );
  async function send() {
    const text = draft(),
      requestedView = view();
    if (
      !currentThread() ||
      sending ||
      busy() ||
      pending() ||
      !text.trim() ||
      /^[!/]/.test(text.trimStart())
    )
      return;
    const id = crypto.randomUUID();
    sending = true;
    setBusy(true);
    try {
      save(text, { view: requestedView, id });
      await remote(host, { op: "send", view: requestedView, id, text });
      acceptRemoteSend(storageKey, id);
      refreshDraft();
    } catch (error) {
      if (currentThread()) showError(error);
    } finally {
      sending = false;
      if (currentThread()) setBusy(false);
    }
  }
  async function receipt() {
    const pendingRequest = pending(),
      text = draft(),
      requestedView = view();
    if (!currentThread() || !pendingRequest || busy()) return;
    setBusy(true);
    try {
      const result = await remote(host, {
        op: "receipt",
        view: requestedView,
        id: pendingRequest.id,
      });
      if (result.state === "accepted")
        acceptRemoteSend(storageKey, pendingRequest.id);
      if (
        !currentThread() ||
        view() !== requestedView ||
        pending()?.id !== pendingRequest.id
      )
        return;
      if (result.state === "accepted") refreshDraft();
      else if (readRemoteDraft(storageKey).pending?.id !== pendingRequest.id)
        refreshDraft();
      else if (result.state === "rejected") {
        save(text, undefined, pendingRequest.id);
        showError("送信は受け付けられませんでした。");
      } else showError("受付はまだ確認できません。会話を確認してください。");
    } catch (error) {
      if (currentThread()) showError(error);
    } finally {
      if (currentThread()) setBusy(false);
    }
  }
  const cursor = createMemo(() => {
    const history = past();
    return history.length ? history[0].history : page()?.history;
  });
  async function earlier() {
    const requestedCursor = cursor(),
      requestedView = view();
    if (!currentThread() || !requestedCursor?.before || olderBusy()) return;
    setOlderBusy(true);
    try {
      const result = await remote(host, {
        op: "history",
        view: requestedView,
        before: requestedCursor.before,
        revision: requestedCursor.revision,
      });
      if (
        currentThread() &&
        view() === requestedView &&
        cursor()?.before === requestedCursor.before &&
        cursor()?.revision === requestedCursor.revision
      ) {
        setPast((previous) => [result, ...previous]);
      }
    } catch (error) {
      if (currentThread() && view() === requestedView) showError(error);
    } finally {
      if (currentThread()) setOlderBusy(false);
    }
  }
  const blocked = createMemo(() => /^[!/]/.test(draft().trimStart()));
  const status = createMemo(() =>
    pending() && !busy()
      ? "受付不明です。自動再送はしません。"
      : offline()
        ? "接続できません。ホストを確認し、必要なら会話を開き直してください。"
        : page()?.waitingForHost
          ? "接続先で承認を待っています。"
          : page()?.failed
            ? "接続先で処理に失敗しました。"
            : page()?.running
              ? "接続先で応答中…"
              : blocked()
                ? "通常のテキストのみ送信できます。"
                : "",
  );
  const pathTip = usePathTooltip("top");
  const projectPath = useStore(
    (s) => findRemoteProject(s, props.target.host, props.target.project)?.path,
  );
  const groups = createMemo(() => {
    const currentPage = page();
    return [
      ...past().map((transcript, index) => ({
        key: `past:${transcript.history?.before ?? transcript.messages[0]?.id ?? index}`,
        transcript,
      })),
      ...(currentPage ? [{ key: "live", transcript: currentPage }] : []),
    ];
  });
  return (
    <ChatLayout
      threadRef={thread}
      onContentResize={(atBottom) => {
        if (atBottom && thread.current)
          thread.current.scrollTop = thread.current.scrollHeight;
      }}
      composer={
        <ComposerFrame>
          <ComposerForm
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
            submit={
              <Button
                type="submit"
                variant="primary"
                disabled={
                  !page() ||
                  offline() ||
                  busy() ||
                  !!pending() ||
                  blocked() ||
                  !draft().trim()
                }
              >
                送信
              </Button>
            }
          >
            <div class="remote-composer-meta">
              <strong {...pathTip(projectPath)}>
                {props.target.hostName} · {props.target.projectName}
              </strong>
              {status() && <span role="status">{status()}</span>}
              {pending() && !busy() && (
                <div class="remote-receipt-actions">
                  <Button onClick={() => void receipt()}>受付を確認</Button>
                  <Button
                    onClick={() => {
                      if (currentThread() && !busy()) save(draft());
                    }}
                  >
                    再送せず下書きに戻す
                  </Button>
                </div>
              )}
            </div>
            <ChatTextArea
              aria-label={`${props.target.hostName}へのメッセージ`}
              placeholder="メッセージ"
              rows={2}
              maxlength={16000}
              value={draft()}
              disabled={busy() || !!pending()}
              onInput={(event) => save(event.currentTarget.value)}
            />
          </ComposerForm>
        </ComposerFrame>
      }
    >
      <h2>{props.target.title}</h2>
      {cursor()?.before && (
        <Button disabled={olderBusy()} onClick={() => void earlier()}>
          以前の履歴を読む
        </Button>
      )}
      <For each={groups()} keyed={(group) => group.key}>
        {(group) => (
          <div>
            <For
              each={group().transcript.messages}
              keyed={(message) => message.id}
            >
              {(message) => (
                <>
                  {message().role === "user" ? (
                    <article class="message user" aria-label="あなた">
                      <MessageBubble>{message().text}</MessageBubble>
                    </article>
                  ) : (
                    <article class="message remote-message">
                      <strong>{props.target.hostName}</strong>
                      <MarkdownImageOrigin
                        value={() => ({ host, view: view() })}
                      >
                        <div class="prose">
                          <AnswerMarkdown text={message().text} />
                        </div>
                      </MarkdownImageOrigin>
                    </article>
                  )}
                </>
              )}
            </For>
            {group().transcript.truncated && (
              <span>一部の本文は省略されています。</span>
            )}
          </div>
        )}
      </For>
    </ChatLayout>
  );
}
