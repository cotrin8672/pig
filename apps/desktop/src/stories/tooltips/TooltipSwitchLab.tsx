import { createSignal, For, onCleanup } from "solid-js";
import { attributeValue } from "../../mainview/element-attributes";
import { TooltipBody, tooltipClass } from "../../mainview/Tooltip";

/**
 * Storybook-only mock: how a tooltip should move between gapless rows
 * (sidebar sessions). Production Tooltip.tsx is untouched; each lane here
 * re-implements only the row-to-row switch so the proposals can be compared.
 */
export type SwitchMode = "current" | "A" | "B" | "C" | "D";

export const switchModes: Record<SwitchMode, { name: string; note: string }> = {
  current: {
    name: "以前",
    note: "1枚を使い回し、中身と位置だけ差し替える",
  },
  A: {
    name: "A. 毎回フェード",
    note: "行が変わるたびに出現アニメーションを再生",
  },
  B: {
    name: "B. クロスフェード",
    note: "旧は元の位置で消え、新は新しい位置で出る（2枚重ね）",
  },
  C: {
    name: "C. スライド追従（採用）",
    note: "1枚が新しい行へ滑り、中身だけクロスフェード",
  },
  D: {
    name: "D. 一度閉じて開き直す",
    note: "旧はすぐ消え、移動が落ち着いて90ms後に出る",
  },
};

// Same timings as mainview/Tooltip.tsx.
const OPEN_DELAY = 500;
const WARM_FOR = 400;
const GAP = 6;
const SETTLE = 90;

const sessions = [
  ["拡張機能の再読み込みで応答が止まる", "piris · 2分前"],
  ["ツールチップの見た目を統一", "piris · 18分前"],
  ["Paneの分割と閉じるボタン", "piris · 1時間前"],
  ["使用量バーの枠線の意味", "piris · 3時間前"],
  ["履歴の取り込み（Codex / Claude Code）", "piris · 昨日"],
  ["Windowsのタイトルバー透過", "pig · 昨日"],
  ["Markdownの表の折り返し", "pig · 2日前"],
  ["検索パレットの索引作成", "pig · 3日前"],
  ["Composerの送信ボタン切り替え", "pig · 4日前"],
  ["ターミナル出力のプレビュー8行", "pig · 先週"],
] as const;

interface Tip {
  id: number;
  row: number;
  x: number;
  y: number;
  leaving?: boolean;
}

export function TooltipSwitchLane(props: { mode: SwitchMode }) {
  let lane: HTMLDivElement | undefined;
  const [tips, setTips] = createSignal<Tip[]>([]);
  let sequence = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let openRow: number | null = null;
  let closedAt = 0;
  onCleanup(() => {
    clearTimeout(timer);
    lane = undefined;
  });

  const fresh = (row: number, el: HTMLElement): Tip => {
    const box = el.getBoundingClientRect();
    const origin = lane?.getBoundingClientRect() ?? box;
    return {
      id: ++sequence,
      row,
      x: box.right - origin.left + GAP,
      y: box.top - origin.top + box.height / 2,
    };
  };
  const fadeAll = (cur: Tip[]) => cur.map((t) => ({ ...t, leaving: true }));

  function enter(row: number, el: HTMLElement) {
    clearTimeout(timer);
    const next = fresh(row, el);
    if (openRow === null) {
      const show = () => {
        openRow = row;
        setTips((cur) => [...fadeAll(cur), next]);
      };
      if (Date.now() - closedAt < WARM_FOR) show();
      else timer = setTimeout(show, OPEN_DELAY);
      return;
    }
    openRow = row;
    if (props.mode === "current" || props.mode === "C")
      // Keep the element (same key): no replayed entry; C transitions it.
      setTips((cur) => [{ ...next, id: cur.at(-1)?.id ?? next.id }]);
    else if (props.mode === "A") setTips([next]);
    else if (props.mode === "B") setTips((cur) => [...fadeAll(cur), next]);
    else {
      setTips(fadeAll);
      timer = setTimeout(
        () => setTips((cur) => [...fadeAll(cur), next]),
        SETTLE,
      );
    }
  }
  function leave() {
    clearTimeout(timer);
    if (openRow !== null) closedAt = Date.now();
    openRow = null;
    // Current/A/C close instantly like production; B/D fade out.
    setTips((cur) =>
      props.mode === "B" || props.mode === "D" ? fadeAll(cur) : [],
    );
  }

  return (
    <div
      ref={(element) => {
        lane = element;
      }}
      class="tt-lab-lane"
      data-mode={props.mode}
    >
      <ul class="tt-lab-list" onPointerLeave={leave}>
        <For each={sessions}>
          {(session, row) => (
            <li
              class="tt-lab-row"
              onPointerEnter={(event) => enter(row(), event.currentTarget)}
            >
              {session[0]}
            </li>
          )}
        </For>
      </ul>
      <For each={tips()} keyed={(tip) => tip.id}>
        {(tip) => (
          <div
            class={`${tooltipClass("detail")} tt-lab-tip`}
            data-side="right"
            data-leaving={attributeValue(tip().leaving || undefined)}
            style={{ left: `${tip().x}px`, top: `${tip().y}px` }}
            onAnimationEnd={(event) => {
              if (event.animationName === "tt-lab-out")
                setTips((cur) =>
                  cur.filter((current) => current.id !== tip().id),
                );
            }}
          >
            {/* C: content is keyed by row so only the text cross-fades. */}
            <For each={[props.mode === "C" ? tip().row : 0]}>
              {(bodyKey) => (
                <div class="tt-lab-body">
                  <TooltipBody
                    content={{
                      tier: "detail",
                      label: sessions[tip().row][0],
                      description: sessions[tip().row][1],
                    }}
                  />
                </div>
              )}
            </For>
          </div>
        )}
      </For>
    </div>
  );
}

export function TooltipSwitchLab() {
  return (
    <div class="tt-lab">
      <For each={["current", "A", "B", "C", "D"] satisfies SwitchMode[]}>
        {(mode) => (
          <figure>
            <figcaption>
              <strong>{switchModes[mode].name}</strong>
              <span>{switchModes[mode].note}</span>
            </figcaption>
            <TooltipSwitchLane mode={mode} />
          </figure>
        )}
      </For>
    </div>
  );
}
