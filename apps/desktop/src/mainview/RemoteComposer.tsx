import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { ChatTextArea } from "./ChatTextArea";
import { ComposerFrame } from "./ComposerFrame";
import { ComposerForm } from "./patterns/ComposerForm";
import { Button } from "./primitives/Button";
import {
  acceptRemoteSend,
  type RemotePending,
  readRemoteDraft,
  refreshRemoteChat,
  remote,
  remoteDraftKey,
  remoteSendAccepted,
  saveRemoteDraft,
} from "./remote-workspace";
import { type RemoteChat, showError, useStore } from "./store";
import { usePathTooltip } from "./Tooltip";
import "./remote-workspace.css";

/** Text-only sends to a paired PC; the chat above is the shared one. */
export function RemoteComposer(props: { sessionId: string; chat: RemoteChat }) {
  const { host, chat: chatKey, firstSend } = props.chat;
  const id = props.sessionId;
  const storageKey = remoteDraftKey(host, chatKey),
    saved = readRemoteDraft(storageKey);
  const state = useStore((s) => s.remoteChats[id]);
  const view = () => state()?.view ?? props.chat.view;
  const projectPath = useStore((s) => s.snapshots[id]?.info.cwd);
  const [draft, setDraft] = createSignal(saved.text ?? "");
  const [pending, setPending] = createSignal(saved.pending);
  const [busy, setBusy] = createSignal(!!firstSend);
  let alive = true,
    sending = false;
  onCleanup(() => {
    alive = false;
  });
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
    if (!alive) return;
    const savedDraft = readRemoteDraft(storageKey);
    setDraft(savedDraft.text ?? "");
    setPending(savedDraft.pending);
    refreshRemoteChat(id);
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
      if (!alive) return;
      setBusy(false);
      if (accepted) refreshDraft();
    });
  async function send() {
    const text = draft(),
      requestedView = view();
    if (
      !alive ||
      sending ||
      busy() ||
      pending() ||
      !text.trim() ||
      /^[!/]/.test(text.trimStart())
    )
      return;
    const requestId = crypto.randomUUID();
    sending = true;
    setBusy(true);
    try {
      save(text, { view: requestedView, id: requestId });
      await remote(host, {
        op: "send",
        view: requestedView,
        id: requestId,
        text,
      });
      acceptRemoteSend(storageKey, requestId);
      refreshDraft();
    } catch (error) {
      if (alive) showError(error);
    } finally {
      sending = false;
      if (alive) setBusy(false);
    }
  }
  async function receipt() {
    const pendingRequest = pending(),
      text = draft(),
      requestedView = view();
    if (!alive || !pendingRequest || busy()) return;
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
        !alive ||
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
      if (alive) showError(error);
    } finally {
      if (alive) setBusy(false);
    }
  }
  const blocked = createMemo(() => /^[!/]/.test(draft().trimStart()));
  // Running, failure and replies are shown by the shared chat itself.
  const status = () =>
    pending() && !busy()
      ? "受付不明です。自動再送はしません。"
      : state()?.offline
        ? "接続できません。ホストを確認し、必要なら会話を開き直してください。"
        : state()?.waitingForHost
          ? "接続先で承認を待っています。"
          : blocked()
            ? "通常のテキストのみ送信できます。"
            : "";
  const pathTip = usePathTooltip("top");
  return (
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
              !!state()?.offline ||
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
            {props.chat.hostName} · {props.chat.projectName}
          </strong>
          {status() && <span role="status">{status()}</span>}
          {pending() && !busy() && (
            <div class="remote-receipt-actions">
              <Button onClick={() => void receipt()}>受付を確認</Button>
              <Button
                onClick={() => {
                  if (alive && !busy()) save(draft());
                }}
              >
                再送せず下書きに戻す
              </Button>
            </div>
          )}
        </div>
        <ChatTextArea
          aria-label={`${props.chat.hostName}へのメッセージ`}
          placeholder="メッセージ"
          rows={2}
          maxlength={16000}
          value={draft()}
          disabled={busy() || !!pending()}
          onInput={(event) => save(event.currentTarget.value)}
        />
      </ComposerForm>
    </ComposerFrame>
  );
}
