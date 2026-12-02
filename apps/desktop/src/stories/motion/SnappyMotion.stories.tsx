import Check from "@lucide/solid/icons/check";
import ChevronRight from "@lucide/solid/icons/chevron-right";
import ListEnd from "@lucide/solid/icons/list-end";
import MessageSquare from "@lucide/solid/icons/message-square";
import SendHorizontal from "@lucide/solid/icons/send-horizontal";
import Settings from "@lucide/solid/icons/settings";
import type { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onSettled,
  Show,
} from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { shallow } from "zustand/vanilla/shallow";
import { attributeValue } from "../../mainview/element-attributes";
import { CopyButton } from "../../mainview/patterns/CopyButton";
import { Button } from "../../mainview/primitives/Button";
import { Checkbox } from "../../mainview/primitives/Checkbox";
import { IconButton } from "../../mainview/primitives/IconButton";
import { SegmentedControl } from "../../mainview/primitives/SegmentedControl";
import { Select } from "../../mainview/primitives/Select";
import { Spinner } from "../../mainview/primitives/Spinner";
import { Switch } from "../../mainview/primitives/Switch";
import "./snappy-motion.css";
import { SpinnerCheck } from "./SpinnerCheck";

function Demo(props: { title: string; rule: string; children: JSX.Element }) {
  return (
    <section class="snappy-card">
      <h3>{props.title}</h3>
      <p>{props.rule}</p>
      <div class="snappy-demo">{props.children}</div>
    </section>
  );
}

function Press() {
  return (
    <Demo
      title="押下"
      rule="ホバーで1px浮き、押すと150msで96%へ押し込まれる（影も縮む）。離すと浮いた位置へ戻る。拡縮中も文字を1枚の画像として扱い、にじみやピクつきを防ぐ。"
    >
      <Button variant="primary">送信</Button>
      <Button>キャンセル</Button>
      <IconButton aria-label="設定">
        <Settings size={16} />
      </IconButton>
    </Demo>
  );
}

function Hover() {
  return (
    <Demo
      title="ホバー"
      rule="入るときは即時、出るときは100msで消す。持ち上げ・拡大はしない。"
    >
      <ul class="snappy-rows">
        <For each={["設計メモ", "バグ調査", "リリース準備", "依存の更新"]}>
          {(name) => (
            <li>
              <button type="button" class="snappy-row">
                <MessageSquare size={14} />
                {name}
              </button>
            </li>
          )}
        </For>
      </ul>
    </Demo>
  );
}

function Disclosure() {
  const [open, setOpen] = createSignal(true);
  return (
    <Demo
      title="開閉"
      rule="見出しの位置は固定。中身の高さを120msで伸縮し、シェブロンも同じ時間で回す。連打しても途中から戻る。"
    >
      <div class="snappy-rows">
        <button
          type="button"
          class="snappy-row"
          aria-expanded={attributeValue(open())}
          onClick={() => setOpen((value) => !value)}
        >
          <ChevronRight size={14} class="snappy-chevron" />
          pig
        </button>
        <div
          class="snappy-collapse"
          data-open={attributeValue(open() || undefined)}
          inert={!open()}
        >
          <ul class="snappy-rows snappy-indent">
            <li class="snappy-row">モーション調査</li>
            <li class="snappy-row">スクロールバー修正</li>
          </ul>
        </div>
        <span class="snappy-row snappy-muted">次のプロジェクト</span>
      </div>
    </Demo>
  );
}

function Dropdown() {
  const [model, setModel] = createSignal("Opus");
  return (
    <Demo
      title="ドロップダウン"
      rule="本番のSelect。開くときは140msで透明度と拡大（0.97→1）、閉じるときは80msの透明度だけ。"
    >
      <Select
        aria-label="モデル"
        value={model()}
        onInput={(event) => setModel(event.currentTarget.value)}
      >
        <option>Opus</option>
        <option>Sonnet</option>
        <option>Haiku</option>
      </Select>
    </Demo>
  );
}

const tabs = [
  { value: "general", label: "一般" },
  { value: "models", label: "モデル" },
  { value: "keys", label: "ショートカット" },
] as const;
type Tab = (typeof tabs)[number]["value"];
const tabIndex = (tab: Tab) => tabs.findIndex((entry) => entry.value === tab);

/** SegmentedControl whose selection highlight slides between options. The highlight
 * is one layer positioned from the pressed option, so it moves instead of reappearing. */
function Segments<T extends string>(props: {
  "aria-label": string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const [root, setRoot] = createSignal<HTMLDivElement | null>(null);
  createEffect(
    createMemo(() => [root(), props.value, props.options] as const, {
      equals: shallow,
    }),
    ([element]) => {
      const field = element?.querySelector<HTMLElement>(".segmented-control");
      if (!field) return;
      const place = () => {
        const on = field.querySelector<HTMLElement>('[aria-pressed="true"]');
        if (!on) return;
        field.style.setProperty("--seg-x", `${on.offsetLeft}px`);
        field.style.setProperty("--seg-w", `${on.offsetWidth}px`);
      };
      place();
      // Enable the slide only after the first placement, so it never animates in.
      const frame = requestAnimationFrame(() =>
        field.setAttribute("data-slide", ""),
      );
      const observer = new ResizeObserver(place);
      for (const target of [field, ...field.children]) observer.observe(target);
      return () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
      };
    },
  );
  return (
    <div class="snappy-segments" ref={setRoot}>
      <SegmentedControl {...props} />
    </div>
  );
}

function Tabs() {
  const [tab, setTab] = createSignal<Tab>("general");
  return (
    <Demo
      title="画面切替"
      rule="選択中のハイライトが140msで次の項目へ滑る。中身は動かさず100msでフェードイン。"
    >
      <div class="snappy-column">
        <Segments
          aria-label="設定の分類"
          options={tabs}
          value={tab()}
          onChange={setTab}
        />
        <For each={[tab()]}>
          {(currentTab) => (
            <div class="snappy-page">
              {tabs[tabIndex(currentTab)].label}の設定がここに並びます。
            </div>
          )}
        </For>
      </div>
    </Demo>
  );
}

function Toggles() {
  const [on, setOn] = createSignal(true);
  const [checked, setChecked] = createSignal(false);
  return (
    <Demo title="切替" rule="スイッチのつまみ・色は100ms。チェックは即時。">
      <label class="snappy-inline">
        <Switch
          checked={on()}
          onInput={(event) => setOn(event.currentTarget.checked)}
        />
        自動承認
      </label>
      <label class="snappy-inline">
        <Checkbox
          checked={checked()}
          onInput={(event) => setChecked(event.currentTarget.checked)}
        />
        通知を受け取る
      </label>
    </Demo>
  );
}

function CopyFeedback() {
  return (
    <Demo
      title="完了の合図"
      rule="本番のCopyButton。成功時だけチェックを120msで拡大する。戻すときは動かさない。"
    >
      <CopyButton
        variant="icon"
        label="コピー"
        copiedLabel="コピーしました"
        copy={async () => {}}
        onError={() => {}}
      />
    </Demo>
  );
}

function SpinnerToCheck() {
  const [state, setState] = createSignal<"idle" | "busy" | "done">("idle");
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));
  function run() {
    clearTimeout(timer);
    setState("busy");
    timer = setTimeout(() => setState("done"), 1200);
  }
  return (
    <Demo
      title="処理中→完了"
      rule="スピナーの弧がその角度のまま閉じて輪になり、中にチェックを描く（各150ms）。別のアイコンに差し替えない。"
    >
      <div class="snappy-column">
        <Button onClick={run}>ツールを実行</Button>
        <div class="snappy-tool-row">
          <Show when={state() !== "idle"}>
            <SpinnerCheck done={state() === "done"} />
          </Show>
          <span>
            {state() === "done"
              ? "read src/app.ts"
              : state() === "busy"
                ? "read src/app.ts…"
                : "未実行"}
          </span>
        </div>
      </div>
    </Demo>
  );
}

type Msg = { id: number; text: string; acked?: boolean };
type Queued = Msg & { mode: "steer" | "queue" };

function OptimisticSend() {
  const [draft, setDraft] = createSignal("");
  const [log, setLog] = createSignal<Msg[]>([]);
  const [queue, setQueue] = createSignal<Queued[]>([]);
  const [running, setRunning] = createSignal(false);
  const [mode, setMode] = createSignal<Queued["mode"]>("steer");
  const acknowledgements = new Set<ReturnType<typeof setTimeout>>();
  onCleanup(() => {
    for (const timer of acknowledgements) clearTimeout(timer);
    acknowledgements.clear();
  });
  function deliver(message: Queued) {
    setQueue((messages) => messages.filter((entry) => entry.id !== message.id));
    setLog((messages) => [
      ...messages,
      { id: message.id, text: message.text, acked: true },
    ]);
  }
  const deliveryState = createMemo(() => [queue(), running()] as const, {
    equals: shallow,
  });
  // Steering lands at the agent's next step, simulated as a fixed delay.
  createEffect(deliveryState, ([messages, isRunning]) => {
    const steer = messages.find((message) => message.mode === "steer");
    if (!steer) return;
    const id = setTimeout(() => deliver(steer), isRunning ? 900 : 0);
    return () => clearTimeout(id);
  });
  // A follow-up starts the next run as soon as the current one ends.
  createEffect(deliveryState, ([messages, isRunning]) => {
    const next = messages.find((message) => message.mode === "queue");
    if (
      isRunning ||
      !next ||
      messages.some((message) => message.mode === "steer")
    )
      return;
    deliver(next);
    setRunning(true);
  });
  function send() {
    const text = draft().trim();
    if (!text) return;
    const id = Date.now();
    const currentMode = mode();
    setDraft("");
    if (running()) {
      setQueue((messages) => [...messages, { id, text, mode: currentMode }]);
      return;
    }
    setLog((l) => [...l, { id, text }]);
    setRunning(true);
    // Stands in for the agent acknowledging the prompt.
    const timer = setTimeout(() => {
      acknowledgements.delete(timer);
      setLog((messages) =>
        messages.map((message) =>
          message.id === id ? { ...message, acked: true } : message,
        ),
      );
    }, 600);
    acknowledgements.add(timer);
  }
  return (
    <Demo
      title="楽観的な送信"
      rule="待機中: 会話へ即追加。実行中のSteer: 入力欄の上に即表示し、次のステップで会話へ移す。Queue: 実行が終わるまで入力欄の上で待ち、終わると次の依頼として会話へ移す。"
    >
      <div class="snappy-column">
        <ul class="snappy-messages">
          <For each={log()} keyed={(message) => message.id}>
            {(message) => (
              <li class="snappy-message">
                {message().text}
                {!message().acked && <small>送信中</small>}
              </li>
            )}
          </For>
          {running() && (
            <li class="snappy-working">
              <Spinner size={12} /> 作業中…
            </li>
          )}
        </ul>
        {queue().length > 0 && (
          <ol class="snappy-queue">
            <For each={queue()} keyed={(message) => message.id}>
              {(message) => (
                <li class="snappy-queued" data-mode={message().mode}>
                  {message().mode === "steer" ? (
                    <SendHorizontal
                      size={12}
                      aria-label="次のステップで割り込み"
                    />
                  ) : (
                    <ListEnd size={12} aria-label="実行完了後に送信" />
                  )}
                  {message().text}
                </li>
              )}
            </For>
          </ol>
        )}
        <form
          class="snappy-inline"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            value={draft()}
            onInput={(event) => setDraft(event.currentTarget.value)}
            placeholder="メッセージ"
          />
          <Button variant="primary" type="submit">
            {running() ? (mode() === "steer" ? "Steer" : "Queue") : "送信"}
          </Button>
        </form>
        <div class="snappy-inline">
          <label class="snappy-inline">
            <Switch
              checked={running()}
              onInput={(event) => setRunning(event.currentTarget.checked)}
            />
            実行中
          </label>
          <Segments
            aria-label="実行中の送信"
            options={[
              { value: "steer", label: "Steer" },
              { value: "queue", label: "Queue" },
            ]}
            value={mode()}
            onChange={setMode}
          />
        </div>
      </div>
    </Demo>
  );
}

function DelayedSpinner() {
  const [runs, setRuns] = createSignal<"idle" | "busy" | "done">("idle");
  const timers = new Set<ReturnType<typeof setTimeout>>();
  onCleanup(() => {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  });
  function run(ms: number) {
    setRuns("busy");
    const timer = setTimeout(() => {
      timers.delete(timer);
      setRuns("done");
    }, ms);
    timers.add(timer);
  }
  const status = (delayed: boolean) =>
    runs() === "busy" ? (
      <span class={delayed ? "snappy-late" : undefined}>
        <Spinner label="処理中" />
      </span>
    ) : runs() === "done" ? (
      <Check size={14} />
    ) : null;
  return (
    <Demo
      title="スピナーの遅延表示（保留）"
      rule="400ms以内に終わる処理では何も出さない。超えたら120msでフェードイン。左右で同じ処理を比較。"
    >
      <div class="snappy-column">
        <div class="snappy-inline">
          <Button onClick={() => run(150)}>速い処理 (150ms)</Button>
          <Button onClick={() => run(1500)}>遅い処理 (1.5秒)</Button>
        </div>
        <div class="snappy-compare">
          <span>即時に表示</span>
          <span class="snappy-slot">{status(false)}</span>
          <span>400ms後に表示</span>
          <span class="snappy-slot">{status(true)}</span>
        </div>
      </div>
    </Demo>
  );
}

const reply =
  "了解しました。まず該当するCSSを洗い出し、閉じる動きを短くしてから、押下の反応を即時にします。変更後に実描画で確認します。次に、ストリーミングの塊の大きさを実測して、平滑化が必要な範囲を決めます。";

/** Bursty chunks like a real provider: mostly small, sometimes a large burst. */
function chunks() {
  const out: { at: number; size: number }[] = [];
  let at = 0;
  for (let sent = 0; sent < reply.length; ) {
    at += 30 + Math.random() * 170;
    const size =
      Math.random() < 0.15 ? 30 + Math.random() * 40 : 2 + Math.random() * 12;
    sent += Math.round(size);
    out.push({ at, size: Math.min(sent, reply.length) });
  }
  return out;
}

function Streaming() {
  const [received, setReceived] = createSignal(0);
  const [shown, setShown] = createSignal(0);
  let target = 0;
  let timers: ReturnType<typeof setTimeout>[] = [];
  // Drain the backlog proportionally each frame: big bursts spread over ~100ms,
  // small ones appear at once, so smoothing never lags far behind.
  onSettled(() => {
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      setShown((s) => {
        const backlog = target - s;
        return backlog <= 0
          ? s
          : s + Math.max(1, Math.ceil(backlog * Math.min(1, dt / 100)));
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
    };
  });
  function start() {
    timers.forEach(clearTimeout);
    target = 0;
    setReceived(0);
    setShown(0);
    timers = chunks().map(({ at, size }) =>
      setTimeout(() => {
        target = size;
        setReceived(size);
      }, at),
    );
  }
  return (
    <Demo
      title="ストリーミング出力"
      rule="実際は不規則な塊で届く。左は届いたまま、右は塊を約100msかけて流し込む。フェード・カーソル点滅・スムーズスクロールは付けない。"
    >
      <div class="snappy-column">
        <Button onClick={start}>返答を流す</Button>
        <div class="snappy-stream-compare">
          <div>
            <small>届いたまま</small>
            <p class="snappy-stream">{reply.slice(0, received())}</p>
          </div>
          <div>
            <small>平滑化</small>
            <p class="snappy-stream">{reply.slice(0, shown())}</p>
          </div>
        </div>
      </div>
    </Demo>
  );
}

function SnappyMotion() {
  return (
    <div class="snappy-motion">
      <header>
        <strong>軽快プロファイル</strong>
        <p class="snappy-lead">
          反応は即時、押した・動いたという物理的な手応えを短く返す。イージングはease-outのみで、
          開閉はtransitionなので途中で割り込める。
        </p>
      </header>
      <div class="snappy-grid">
        <Press />
        <Hover />
        <Disclosure />
        <Dropdown />
        <Tabs />
        <Toggles />
        <CopyFeedback />
        <SpinnerToCheck />
        <OptimisticSend />
        <Streaming />
        <DelayedSpinner />
      </div>
    </div>
  );
}

const meta = {
  title: "Prototypes/Snappy Motion",
  component: SnappyMotion,
  parameters: { windowPreview: true },
} satisfies Meta<typeof SnappyMotion>;
export default meta;

export const Playground: StoryObj<typeof meta> = { name: "軽快" };
