/** @jsxImportSource @solidjs/web */

import type { LucideIcon } from "@lucide/solid";
import ArrowUp from "@lucide/solid/icons/arrow-up";
import Bell from "@lucide/solid/icons/bell";
import Copy from "@lucide/solid/icons/copy";
import Gauge from "@lucide/solid/icons/gauge";
import GitBranch from "@lucide/solid/icons/git-branch";
import PanelLeft from "@lucide/solid/icons/panel-left";
import Paperclip from "@lucide/solid/icons/paperclip";
import Puzzle from "@lucide/solid/icons/puzzle";
import RefreshCw from "@lucide/solid/icons/refresh-cw";
import Settings from "@lucide/solid/icons/settings";
import SquarePen from "@lucide/solid/icons/square-pen";
import { For, Show } from "solid-js";
import {
  type TipContent,
  type TooltipAnchor,
  TooltipBody,
  TooltipLayer,
  type TooltipTier,
  tooltipClass,
  useTooltip,
} from "../../mainview/Tooltip";
import "./tooltips.css";

/** Storybook preview of the shared Tooltip (mainview/Tooltip.tsx). */
export type Backdrop = "text" | "code" | "image" | "plain";
type Anchor = TooltipAnchor & {
  icon: LucideIcon;
};
export const tierNames: Record<TooltipTier, string> = {
  label: "1行",
  shortcut: "1行（キー付き）",
  detail: "見出し＋説明",
  rich: "見出し＋値の一覧",
};
const allTiers = Object.keys(tierNames) as TooltipTier[];
export const samples: Record<TooltipTier, TipContent> = {
  label: {
    tier: "label",
    label: "拡張機能",
  },
  shortcut: {
    tier: "shortcut",
    label: "新しいチャット",
    keys: ["Ctrl", "N"],
  },
  detail: {
    tier: "detail",
    label: "新しいチャットに分岐",
    description: "この応答までの履歴をコピーして、新しいチャットを作る",
  },
  rich: {
    tier: "rich",
    label: "OpenAI Codex の使用量",
    rows: [
      ["5時間", "62% · 1時間12分後にリセット"],
      ["週", "18% · 4日後にリセット"],
      ["アカウント", "work@example.com"],
    ],
  },
};
const titlebar: Anchor[] = [
  {
    icon: PanelLeft,
    side: "bottom",
    ...samples.shortcut,
    label: "サイドバーを切り替え",
    keys: ["Ctrl", "B"],
  },
  {
    icon: Gauge,
    side: "bottom",
    ...samples.rich,
  },
  {
    icon: Bell,
    side: "bottom",
    tier: "detail",
    label: "通知",
    description: "未読 2件 · 最新: リロードに失敗しました",
  },
];
const rail: Anchor[] = [
  {
    icon: SquarePen,
    side: "right",
    ...samples.shortcut,
  },
  {
    icon: Puzzle,
    side: "right",
    ...samples.label,
  },
  {
    icon: Settings,
    side: "right",
    tier: "shortcut",
    label: "設定",
    keys: ["Ctrl", ","],
  },
];
const footer: Anchor[] = [
  {
    icon: Copy,
    side: "top",
    tier: "shortcut",
    label: "応答をコピー",
    keys: ["Ctrl", "Shift", "C"],
  },
  {
    icon: GitBranch,
    side: "top",
    ...samples.detail,
  },
  {
    icon: RefreshCw,
    side: "top",
    tier: "label",
    label: "再生成",
  },
];
const composer: Anchor[] = [
  {
    icon: Paperclip,
    side: "top",
    tier: "detail",
    label: "ファイルを添付",
    description: "画像・テキストファイルはドラッグでも追加できる",
  },
  {
    icon: ArrowUp,
    side: "top",
    tier: "shortcut",
    label: "送信",
    keys: ["Enter"],
  },
];

/** Busy content to judge translucency and blur against. */
function BackdropFill(props: { backdrop: Backdrop }) {
  return (
    <Show
      when={props.backdrop === "plain"}
      fallback={
        props.backdrop === "image" ? (
          <div class="tt-bg tt-bg-image" aria-hidden="true" />
        ) : props.backdrop === "code" ? (
          <pre class="tt-bg tt-bg-code" aria-hidden="true">
            {codeSample}
          </pre>
        ) : (
          <p class="tt-bg tt-bg-text" aria-hidden="true">
            {textSample}
          </p>
        )
      }
    >
      {null}
    </Show>
  );
}
const textSample =
  "拡張機能のイベント処理で起きた例外は pi 側で捕まえられ、onError に渡される。デスクトップ側はそれを応答の失敗として表示するため、リロード中に拡張機能が UI に書き込むと、表示だけの処理でも応答が止まる。一時停止中の setStatus や notify は例外にせず捨てる。".repeat(
    2,
  );
const codeSample = `const live = () => {
  if (unavailable())
    throw new DOMException("Extension UI host unavailable", "AbortError");
};
setStatus: (key, text) => {
  if (unavailable()) return;
  checkText(key, 256);
  status.statuses = status.statuses.filter((e) => e.key !== key);
  publish();
},`;

/** Every content shape, statically open over the chosen backdrop. */
export function TooltipShapes(props: { backdrop: Backdrop }) {
  return (
    <div class="tt-matrix">
      <For each={allTiers}>
        {(item) => (
          <figure>
            <figcaption class="tt-matrix-head">{tierNames[item]}</figcaption>
            <div class="tt-cell">
              <BackdropFill backdrop={props.backdrop} />
              <div class={tooltipClass(item)}>
                <TooltipBody content={samples[item]} />
              </div>
            </div>
          </figure>
        )}
      </For>
    </div>
  );
}

/** A miniature window to hover tooltips in place. */
export function TooltipStage(props: { backdrop: Backdrop }) {
  return (
    <TooltipLayer>
      <Stage backdrop={props.backdrop} />
    </TooltipLayer>
  );
}
function Stage(props: { backdrop: Backdrop }) {
  const tooltip = useTooltip();
  const button = (anchor: Anchor, size = 15) => {
    const { icon: Icon, ...content } = anchor;
    return (
      <For each={[anchor.label]}>
        {() => (
          <button
            type="button"
            class="tt-icon"
            aria-label={anchor.label}
            {...tooltip(content)}
          >
            <Icon size={size} />
          </button>
        )}
      </For>
    );
  };
  return (
    <div class="tt-app">
      <div class="tt-titlebar">{titlebar.map((a) => button(a, 14))}</div>
      <aside class="tt-rail">{rail.map((a) => button(a))}</aside>
      <main class="tt-chat">
        <div class="tt-chat-body">
          <BackdropFill backdrop={props.backdrop} />
        </div>
        <div class="tt-row">{footer.map((a) => button(a, 14))}</div>
        <div class="tt-composer">
          <span class="tt-placeholder">メッセージを入力</span>
          <span class="tt-row">{composer.map((a) => button(a, 14))}</span>
        </div>
      </main>
    </div>
  );
}
