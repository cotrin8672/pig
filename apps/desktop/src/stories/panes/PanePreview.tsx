/** @jsxImportSource @solidjs/web */

import ArrowUp from "@lucide/solid/icons/arrow-up";
import Bell from "@lucide/solid/icons/bell";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import ChevronRight from "@lucide/solid/icons/chevron-right";
import Columns2 from "@lucide/solid/icons/columns-2";
import Folder from "@lucide/solid/icons/folder";
import Grid2X2 from "@lucide/solid/icons/grid-2x2";
import Maximize2 from "@lucide/solid/icons/maximize-2";
import Minimize2 from "@lucide/solid/icons/minimize-2";
import PanelLeft from "@lucide/solid/icons/panel-left";
import PanelsTopLeft from "@lucide/solid/icons/panels-top-left";
import Plus from "@lucide/solid/icons/plus";
import Puzzle from "@lucide/solid/icons/puzzle";
import Rows2 from "@lucide/solid/icons/rows-2";
import Rows3 from "@lucide/solid/icons/rows-3";
import Settings from "@lucide/solid/icons/settings";
import Settings2 from "@lucide/solid/icons/settings-2";
import X from "@lucide/solid/icons/x";
import { Dynamic } from "@solidjs/web";
import {
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
  untrack,
} from "solid-js";
import appIcon from "../../../assets/icon.svg";
import { attributeValue } from "../../mainview/element-attributes";
import { IndicatorDot } from "../../mainview/IndicatorDot";
import { ProviderUsageView } from "../../mainview/ProviderUsageView";
import "../../mainview/notifications.css";
import { usageFixtures, usageFixtureTime } from "../providers/usage-fixtures";
import "./panes.css";
import { ChatTextArea } from "../../mainview/ChatTextArea";
import {
  initialPaneTree,
  type PaneLayout,
  paneGeometry,
  removePane,
  replacePane,
  type SplitAxis,
  splitPane,
} from "../../mainview/pane-layout";
import { MessageBubble } from "../../mainview/patterns/MessageBubble";
import { ResizeDivider } from "../../mainview/ResizeDivider";
import "../../mainview/panes.css";
import "../../mainview/patterns/chat-list-row.css";

const layoutNames: readonly PaneLayout[] = [
  "single",
  "stacked",
  "weighted",
  "triple",
  "columns",
  "bottomSplit",
  "grid",
];

export const paneLayouts = {
  single: {
    label: "分割なし",
    icon: PanelsTopLeft,
    count: 1,
  },
  stacked: {
    label: "上下 · 1:1",
    icon: Rows2,
    count: 2,
  },
  weighted: {
    label: "上下 · 2:1",
    icon: Rows2,
    count: 2,
  },
  triple: {
    label: "上下 · 3段",
    icon: Rows3,
    count: 3,
  },
  columns: {
    label: "左右 · 1:1",
    icon: Columns2,
    count: 2,
  },
  bottomSplit: {
    label: "上1枚＋下2枚",
    icon: PanelsTopLeft,
    count: 3,
  },
  grid: {
    label: "4分割",
    icon: Grid2X2,
    count: 4,
  },
} as const;
export type { PaneLayout } from "../../mainview/pane-layout";

type Session = {
  id: number;
  project: string;
  title: string;
  model: string;
  status?: "running" | "completed";
  prompt?: string;
  response?: string;
};
const sessions: Session[] = [
  { id: 1, project: "piris", title: "New chat", model: "GPT-6.1 Sol" },
  {
    id: 2,
    project: "piris",
    title: "pane機能のレイアウトを検討",
    model: "Claude Opus 4.6",
    status: "running",
    prompt: "上下に分割して、別のセッションも同時に見たい。",
    response:
      "サイドバーは共有し、会話と入力欄はpaneごとに分けます。境界はDividerだけにし、入力先はヘッダーで示します。",
  },
  {
    id: 3,
    project: "LLEs",
    title: "DualPumpLLEのコードを確認",
    model: "GPT-6.1 Sol",
    status: "completed",
    prompt: "計算結果の保存処理を確認して。",
    response:
      "保存処理を確認しました。結果の出力先とファイル名の規則は揃っています。次に境界条件のテストを追加できます。",
  },
  {
    id: 4,
    project: "piris",
    title: "変更内容のレビューとテストの確認",
    model: "Mistral Vibe",
    status: "completed",
    prompt: "今回の変更でレイアウトが崩れていないかレビューして。",
    response:
      "通常幅と狭い幅を比較します。各paneの履歴は独立してスクロールし、入力欄はそれぞれの下端に固定します。",
  },
];
const usage = usageFixtures.filter((entry) =>
  ["anthropic", "mistral", "codex-work"].includes(entry.key),
);

/** Story-only state. No runtime, session persistence or desktop RPC is connected. */
export function PanePreview(props: {
  initialLayout?: PaneLayout;
  sidebar?: boolean;
  /** "dimmed" recedes the composer of a pane without focus, as the app does; it stays typeable. */
  inactiveComposer?: "normal" | "dimmed";
}) {
  const [tree, setTree] = createSignal(
    untrack(() => initialPaneTree(props.initialLayout ?? "single")),
  );
  const geometry = createMemo(() => paneGeometry(tree()));
  const panes = createMemo(() =>
    geometry().panes.map((pane) => ({
      ...pane,
      session: sessions[pane.id - 1],
    })),
  );
  const [active, setActive] = createSignal(1);
  const [zoomed, setZoomed] = createSignal(false);
  const [sidebarOpen, setSidebarOpen] = createSignal(
    untrack(() => props.sidebar ?? true),
  );
  let menu: HTMLDetailsElement | undefined;
  onCleanup(() => {
    menu = undefined;
  });
  const current = createMemo(
    () =>
      panes().find((pane) => pane.id === active())?.session ??
      panes()[0].session,
  );
  function changeLayout(next: PaneLayout) {
    setTree(initialPaneTree(next));
    setActive(1);
    setZoomed(false);
    if (menu) menu.open = false;
  }
  function splitActive(axis: SplitAxis) {
    const next = sessions.find(
      (session) => !panes().some((pane) => pane.id === session.id),
    );
    if (!next) return;
    setTree(splitPane(tree(), active(), next.id, axis));
    setZoomed(false);
  }
  function selectSession(session: Session) {
    if (!panes().some((pane) => pane.id === session.id))
      setTree(replacePane(tree(), active(), session.id));
    setActive(session.id);
  }
  function closePane(id: number) {
    if (panes().length === 1) return;
    const remaining = removePane(tree(), id);
    if (!remaining) return;
    const firstRemainingPane = paneGeometry(remaining).panes[0];
    if (!firstRemainingPane) return;
    setTree(remaining);
    if (active() === id) setActive(firstRemainingPane.id);
    setZoomed(false);
  }
  return (
    <div
      class={`pane-preview-window${sidebarOpen() ? "" : " sidebar-collapsed"}`}
    >
      <button
        type="button"
        class="sidebar-toggle"
        aria-label="サイドバーを切り替え"
        aria-expanded={attributeValue(sidebarOpen())}
        onClick={() => setSidebarOpen((open) => !open)}
      >
        <PanelLeft size={16} />
      </button>
      <aside class="sidebar" inert={!sidebarOpen()}>
        <header>
          <strong class="sidebar-brand">
            <img src={appIcon} alt="" width={20} height={20} />
            pig
          </strong>
        </header>
        <div class="project-list">
          <section class="sidebar-section">
            <div class="sidebar-section-heading">
              <h2>チャット</h2>
              <Plus size={14} aria-hidden="true" />
            </div>
          </section>
          <section class="sidebar-section">
            <div class="sidebar-section-heading">
              <h2>プロジェクト</h2>
              <Plus size={14} aria-hidden="true" />
            </div>
            <For each={["LLEs", "piris"]}>
              {(project) => (
                <section class="project">
                  <div class="project-heading">
                    <ChevronDown size={12} />
                    <Folder size={13} />
                    {project}
                  </div>
                  <div class="project-threads">
                    <For
                      each={sessions.filter(
                        (session) => session.project === project,
                      )}
                    >
                      {(session) => (
                        <button
                          type="button"
                          class={`thread${current().id === session.id ? " active" : ""}`}
                          aria-pressed={attributeValue(
                            current().id === session.id,
                          )}
                          onClick={() => selectSession(session)}
                          title={session.title}
                        >
                          {session.title}
                          <span class="pane-preview-open-mark">
                            {panes().some((pane) => pane.id === session.id)
                              ? "•"
                              : ""}
                          </span>
                        </button>
                      )}
                    </For>
                    <div class="thread muted">…</div>
                  </div>
                </section>
              )}
            </For>
          </section>
        </div>
        <ProviderUsageView entries={usage} now={usageFixtureTime} />
        <div class="sidebar-footer" aria-hidden="true">
          <For each={[Settings, Settings2, Puzzle, Bell]}>
            {(Icon) => (
              <span class="sidebar-icon">
                <Icon size={16} />
              </span>
            )}
          </For>
        </div>
      </aside>
      <div class="pane-preview-workspace">
        <header class="pane-preview-toolbar">
          <span class="pane-preview-location">
            <Folder size={14} />
            {current().project}
            <ChevronRight size={12} />
            <span>{current().title}</span>
          </span>
          <div class="pane-preview-actions">
            <span class="pane-preview-count">
              {panes().length} pane{panes().length > 1 ? "s" : ""}
            </span>
            <button
              type="button"
              class="pane-preview-icon"
              title="上下に分割"
              aria-label="上下に分割"
              disabled={panes().length === sessions.length}
              onClick={() => splitActive("rows")}
            >
              <Rows2 size={16} />
            </button>
            <button
              type="button"
              class="pane-preview-icon"
              title="左右に分割"
              aria-label="左右に分割"
              disabled={panes().length === sessions.length}
              onClick={() => splitActive("columns")}
            >
              <Columns2 size={16} />
            </button>
            <details
              class="pane-preview-layout-menu"
              ref={(element) => {
                menu = element;
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary
                aria-label="paneレイアウトを選択"
                title="paneレイアウトを選択"
              >
                <PanelsTopLeft size={16} />
                <ChevronDown size={12} />
              </summary>
              <div class="pane-preview-layout-options">
                <strong>レイアウト</strong>
                <For each={layoutNames}>
                  {(layoutName) => (
                    <button
                      type="button"
                      aria-pressed={attributeValue(
                        JSON.stringify(tree()) ===
                          JSON.stringify(initialPaneTree(layoutName)) &&
                          !zoomed(),
                      )}
                      onClick={() => changeLayout(layoutName)}
                    >
                      <Dynamic
                        component={paneLayouts[layoutName].icon}
                        size={16}
                      />
                      {paneLayouts[layoutName].label}
                    </button>
                  )}
                </For>
              </div>
            </details>
          </div>
        </header>
        <div
          class={`pane-preview-grid${zoomed() ? " is-zoomed" : ""}`}
          data-inactive-composer={
            (props.inactiveComposer ?? "normal") === "normal"
              ? undefined
              : props.inactiveComposer
          }
        >
          <For each={panes()} keyed={(pane) => pane.id}>
            {(pane, index) => {
              let section: HTMLElement | undefined;
              const activate = () => setActive(pane().id);
              onCleanup(() => {
                section?.removeEventListener("focus", activate, true);
                section?.removeEventListener("pointerdown", activate, true);
              });
              return (
                <section
                  class="pane-preview-pane"
                  data-pane-id={pane().id}
                  aria-label={`pane ${index() + 1}: ${pane().session.title}`}
                  data-active={attributeValue(active() === pane().id)}
                  hidden={zoomed() && active() !== pane().id}
                  ref={(element) => {
                    section = element;
                    element.addEventListener("focus", activate, true);
                    element.addEventListener("pointerdown", activate, true);
                  }}
                  style={{
                    left: `${(zoomed() ? 0 : pane().bounds.x) * 100}%`,
                    top: `${(zoomed() ? 0 : pane().bounds.y) * 100}%`,
                    width: `${(zoomed() ? 1 : pane().bounds.width) * 100}%`,
                    height: `${(zoomed() ? 1 : pane().bounds.height) * 100}%`,
                  }}
                >
                  <header class="pane-preview-pane-header">
                    <button
                      type="button"
                      class="pane-preview-session"
                      aria-label={`pane ${index() + 1}を選択: ${pane().session.title}`}
                      aria-pressed={attributeValue(active() === pane().id)}
                      onClick={() => setActive(pane().id)}
                    >
                      <span class="pane-preview-number">{index() + 1}</span>
                      <span class="pane-preview-session-project">
                        {pane().session.project}
                      </span>
                      <span
                        class="pane-preview-session-title"
                        title={pane().session.title}
                      >
                        {pane().session.title}
                      </span>
                      <Show when={pane().session.status}>
                        {(state) => (
                          <IndicatorDot
                            state={state()}
                            label={state() === "running" ? "実行中" : "完了"}
                          />
                        )}
                      </Show>
                    </button>
                    <div class="pane-preview-actions">
                      <button
                        type="button"
                        class="pane-preview-icon"
                        aria-label={
                          zoomed()
                            ? "分割表示に戻す"
                            : `pane ${index() + 1}を拡大`
                        }
                        title={zoomed() ? "分割表示に戻す" : "このpaneを拡大"}
                        disabled={panes().length === 1}
                        onClick={() => {
                          setActive(pane().id);
                          setZoomed((expanded) => !expanded);
                        }}
                      >
                        {zoomed() ? (
                          <Minimize2 size={14} />
                        ) : (
                          <Maximize2 size={14} />
                        )}
                      </button>
                      <button
                        type="button"
                        class="pane-preview-icon"
                        aria-label={`pane ${index() + 1}を閉じる`}
                        title="paneを閉じる（セッションは削除しません）"
                        disabled={panes().length === 1}
                        onClick={() => closePane(pane().id)}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </header>
                  <section
                    class="pane-preview-history"
                    // biome-ignore lint/a11y/noNoninteractiveTabindex: Independently scrollable history must be keyboard-accessible.
                    tabindex={0}
                    aria-label={`${pane().session.title}の会話履歴`}
                  >
                    {pane().session.prompt ? (
                      <div class="transcript">
                        <div class="message user">
                          <MessageBubble>{pane().session.prompt}</MessageBubble>
                        </div>
                        <div class="message assistant">
                          <p>{pane().session.response}</p>
                          <p class="muted">{pane().session.model}</p>
                        </div>
                      </div>
                    ) : (
                      <div class="chat-empty">
                        <h1>何を作りましょうか？</h1>
                        <p
                          class="muted chat-empty-project"
                          title="作業場所: piris"
                        >
                          <Folder size={14} aria-hidden="true" />
                          <span>piris</span>
                        </p>
                        <p class="muted pane-preview-extension">
                          Ponytail loaded: full
                        </p>
                      </div>
                    )}
                  </section>
                  <div class="pane-preview-composer">
                    <div class="composer">
                      <ChatTextArea
                        aria-label={`pane ${index() + 1}へのメッセージ（プレビュー）`}
                        placeholder="メッセージを入力…"
                        ref={(element) => {
                          element.defaultValue = untrack(() =>
                            pane().id === 1
                              ? "次はpane機能を実装したい。複数のセッションを一つのWindowで管理できるようなもの。"
                              : "",
                          );
                        }}
                      />
                      <div class="composer-toolbar">
                        <span class="muted pane-preview-model">
                          ◯ {pane().session.prompt ? "12" : "0"}%　
                          {pane().session.model} <small>High</small>
                          <ChevronDown size={12} />
                        </span>
                        <button
                          type="button"
                          class="send-button"
                          aria-label="送信（プレビューでは無効）"
                          disabled
                        >
                          <ArrowUp size={18} />
                        </button>
                      </div>
                    </div>
                  </div>
                </section>
              );
            }}
          </For>
          <Show when={!zoomed()}>
            <For
              each={geometry().dividers}
              keyed={(divider) => `${divider.path.join(".")}:${divider.index}`}
            >
              {(divider) => (
                <ResizeDivider
                  divider={divider()}
                  tree={tree()}
                  onChange={(nextTree) => setTree(nextTree)}
                />
              )}
            </For>
          </Show>
        </div>
      </div>
    </div>
  );
}
