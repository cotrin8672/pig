import Check from "@lucide/solid/icons/check";
import CircleAlert from "@lucide/solid/icons/circle-exclamation-point";
import Link2 from "@lucide/solid/icons/link-2";
import Trash2 from "@lucide/solid/icons/trash";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { attributeValue } from "./element-attributes";
import { IndicatorDot } from "./IndicatorDot";
import { CopyButton } from "./patterns/CopyButton";
import { ErrorAlert } from "./patterns/ErrorAlert";
import { IconConfirmButton } from "./patterns/IconConfirmButton";
import { Button } from "./primitives/Button";
import { Spinner } from "./primitives/Spinner";
import { TextField } from "./primitives/TextField";
import "./pairing-dialogs.css";
function SpinnerCheck(props: { done: boolean }) {
  return (
    <Show when={props.done} fallback={<Spinner />}>
      <Check size={16} />
    </Show>
  );
}
const clock = (seconds: number) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
};
export const CONNECT_STEPS = [
  "コードを確認",
  "接続先のPCを探す",
  "暗号化した接続を確立",
  "このPCを登録",
];
export type ConnectState = "input" | "connecting" | "connected" | "error";
export function RemoveButton(props: { name: string; onRemove: () => void }) {
  return (
    <IconConfirmButton
      class="mac-remove"
      aria-label="削除"
      aria-description={props.name}
      icon={<Trash2 size={14} aria-hidden="true" />}
      onConfirm={props.onRemove}
    />
  );
}

/** Connected / offline line shared by every layout. */
export function Presence(props: { online: boolean; children?: JSX.Element }) {
  return (
    <>
      {props.online && <IndicatorDot state="completed" />}
      {props.online ? "接続中" : "オフライン"}
      {props.children}
    </>
  );
}
function InviteCodeCopy(props: { text: string; onCopy: () => void }) {
  const [failed, setFailed] = createSignal(false);
  let alive = true;
  onCleanup(() => {
    alive = false;
  });
  return (
    <span class="mac-copy">
      {failed() && (
        <span class="mac-row-detail">選択してコピーしてください</span>
      )}
      <CopyButton
        variant="icon"
        label="招待コードをコピー"
        copiedLabel="コピー済み"
        persistent
        copy={async () => {
          const text = props.text,
            onCopy = props.onCopy;
          await navigator.clipboard.writeText(text);
          if (!alive || props.text !== text) return;
          setFailed(false);
          onCopy();
        }}
        onError={() => {
          if (alive) setFailed(true);
        }}
      />
    </span>
  );
}
export type InviteStage = "idle" | "waiting" | "paired";
/** Adopted invite sheet: the status line changes, the code row stays put. */
export function InviteBody(props: {
  code: string;
  peer?: string;
  left: number;
  stage: InviteStage;
  onCopy: () => void;
}) {
  const paired = createMemo(() => props.stage === "paired");
  return (
    <>
      <div class="mac-invite-status" role="status">
        <span class="mac-invite-glyph" aria-hidden="true">
          {props.stage === "idle" ? (
            <Link2 size={16} />
          ) : (
            <SpinnerCheck done={paired()} />
          )}
        </span>
        <strong>
          {paired()
            ? `${props.peer} を追加しました`
            : props.stage === "waiting"
              ? "追加するPCを待っています…"
              : "招待の準備ができました"}
        </strong>
      </div>
      <p class="mac-note">別のPCの「PCに接続…」に招待コードを貼り付けます。</p>
      <div class="mac-invite-token">
        <div class="mac-invite-token-head">
          <strong>招待コード</strong>
          <span class="mac-row-detail" role="timer">
            {paired() ? "使用済み" : `残り ${clock(props.left)} · 1回限り`}
          </span>
        </div>
        <div class="mac-invite-code-line">
          {paired() ? (
            <span class="mac-row-detail">この招待はもう使えません</span>
          ) : (
            <>
              <code>{props.code}</code>
              <Show when={`invite:${props.code}`} keyed>
                {(_boundary) => (
                  <InviteCodeCopy text={props.code} onCopy={props.onCopy} />
                )}
              </Show>
            </>
          )}
        </div>
      </div>
      <p class="mac-note">
        追加したPCはチャットを開き、このPCでモデルやツールを実行できます。
      </p>
    </>
  );
}
interface Connect {
  value: string;
  step: number;
  state: ConnectState;
  setValue: (code: string) => void;
  host?: string;
  errorText?: string;
}
function connectStatus(c: Connect) {
  if (c.state === "connected") return `${c.host || "相手のPC"} に接続しました`;
  if (c.state === "connecting") return `${CONNECT_STEPS[c.step]}…`;
  if (c.state === "error") return `${CONNECT_STEPS[c.step]}に失敗`;
  return "招待コードを入力してください";
}
function ConnectProgressLine(props: { c: Connect }) {
  return (
    <div class="mac-connect-status" data-state={props.c.state}>
      <span aria-hidden="true">
        {props.c.state === "error" ? (
          <CircleAlert size={16} />
        ) : props.c.state === "input" ? (
          <Link2 size={16} />
        ) : (
          <SpinnerCheck done={props.c.state === "connected"} />
        )}
      </span>
      {props.c.state === "connected"
        ? "すべての手順が完了"
        : connectStatus(props.c)}
    </div>
  );
}
function ConnectSegmentedProgress(props: { c: Connect }) {
  return (
    <div class="mac-connect-progress">
      <div class="mac-connect-progress-heading">
        <ConnectProgressLine c={props.c} />
        <span class="mac-connect-count">
          {Math.max(0, props.c.step)} / {CONNECT_STEPS.length} 完了
        </span>
      </div>
      <div class="mac-connect-segments" aria-hidden="true">
        <For each={CONNECT_STEPS}>
          {(item, index) => (
            <span
              data-done={attributeValue(index() < props.c.step || undefined)}
              data-current={
                index() === props.c.step ? props.c.state : undefined
              }
            />
          )}
        </For>
      </div>
    </div>
  );
}

/** Code input with the segmented connection progress. */
export function ConnectBody(props: { c: Connect; submit: () => void }) {
  const locked = createMemo(
    () => props.c.state === "connecting" || props.c.state === "connected",
  );
  return (
    <>
      <form
        class="input-row"
        onSubmit={(event) => {
          event.preventDefault();
          props.submit();
        }}
      >
        <TextField
          class="mac-code-input"
          aria-label="招待コード"
          placeholder="pig-pair:1:…"
          autocomplete="off"
          spellcheck="false"
          value={props.c.value}
          disabled={locked()}
          aria-invalid={attributeValue(props.c.state === "error" || undefined)}
          onInput={(event) => props.c.setValue(event.currentTarget.value)}
        />
        <Button
          type="submit"
          variant="primary"
          disabled={!props.c.value.trim() || locked()}
        >
          接続
        </Button>
      </form>
      <ConnectSegmentedProgress c={props.c} />
      <span
        class={props.c.state === "connected" ? "mac-row-detail" : "sr-only"}
        role="status"
      >
        {locked() ? connectStatus(props.c) : ""}
      </span>
      {props.c.state === "error" && (
        <ErrorAlert>
          {props.c.errorText ??
            "このコードは使用済みか期限切れです。接続先のPCで新しいコードを作ってください。"}
        </ErrorAlert>
      )}
    </>
  );
}
