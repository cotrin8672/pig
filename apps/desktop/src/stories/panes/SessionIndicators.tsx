/** @jsxImportSource @solidjs/web */

import type { LucideIcon } from "@lucide/solid";
import ArrowUp from "@lucide/solid/icons/arrow-up";
import Bot from "@lucide/solid/icons/bot";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import Info from "@lucide/solid/icons/info";
import PanelRightClose from "@lucide/solid/icons/panel-right-close";
import PanelRightOpen from "@lucide/solid/icons/panel-right-open";
import PanelTop from "@lucide/solid/icons/panel-top";
import Terminal from "@lucide/solid/icons/terminal";
import X from "@lucide/solid/icons/x";
import type { JSX } from "@solidjs/web";
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onSettled,
  Show,
  untrack,
} from "solid-js";
import { attributeValue } from "../../mainview/element-attributes";
import "../../mainview/panes.css";
import { ChatTextArea } from "../../mainview/ChatTextArea";
import { IndicatorDot } from "../../mainview/IndicatorDot";
import { MessageBubble } from "../../mainview/patterns/MessageBubble";
import {
  dotClass,
  headline,
  isEmpty,
  needsUser,
  paneFixtures,
  type RunState,
  type SectionKey,
  type SessionInfo,
  sectionCount,
  sectionState,
} from "./indicator-data";
import "./indicators.css";

export type IndicatorVariant =
  | "dock"
  | "rail"
  | "island"
  | "inline"
  | "inspector";

const sectionMeta: Record<SectionKey, { label: string; icon: LucideIcon }> = {
  status: { label: "ステータス", icon: Info },
  widgets: { label: "ウィジェット", icon: PanelTop },
  tasks: { label: "バックグラウンド", icon: Terminal },
  agents: { label: "サブエージェント", icon: Bot },
};
const allSections: SectionKey[] = ["status", "widgets", "tasks", "agents"];
const presentSections = (info: SessionInfo, keys = allSections) =>
  keys.filter((key) => sectionCount(info, key) > 0);

function Dot(props: { state?: RunState }) {
  return (
    <Show when={props.state}>
      {(state) => <IndicatorDot state={dotClass[state()]} />}
    </Show>
  );
}

/* ---------------- shared content ---------------- */

/** The same rows are reused by every proposal; only the entry point differs. */
export function Sections(props: { info: SessionInfo; only?: SectionKey }) {
  const keys = createMemo(() => {
    const only = props.only;
    return presentSections(props.info, only ? [only] : allSections);
  });
  return (
    <div class="si-sections">
      <For each={keys()}>
        {(key) => {
          const { label, icon: Icon } = sectionMeta[key];
          return (
            <section class="si-section">
              <h3>
                <Icon size={13} aria-hidden="true" />
                {label}
                <span class="si-count">{sectionCount(props.info, key)}</span>
              </h3>
              {key === "status" && (
                <dl class="si-status-list">
                  <For
                    each={props.info.statuses}
                    keyed={(status) => status.key}
                  >
                    {(status) => (
                      <div>
                        <dt>{status().key}</dt>
                        <dd>{status().text}</dd>
                      </div>
                    )}
                  </For>
                </dl>
              )}
              {key === "widgets" && (
                <For each={props.info.widgets} keyed={(widget) => widget.key}>
                  {(widget) => (
                    <figure class="si-widget">
                      <figcaption>{widget().key}</figcaption>
                      <pre>{widget().lines.join("\n")}</pre>
                    </figure>
                  )}
                </For>
              )}
              {key === "tasks" && (
                <ul class="si-rows">
                  <For each={props.info.tasks} keyed={(task) => task.id}>
                    {(task) => (
                      <li class="si-row" data-state={task().state}>
                        <Dot state={task().state} />
                        <code class="si-row-name" title={task().command}>
                          {task().command}
                        </code>
                        <small class="si-row-meta">
                          {task().exit !== undefined &&
                          task().state !== "running"
                            ? `exit ${task().exit} · `
                            : ""}
                          {task().elapsed}
                        </small>
                        <span
                          class="si-row-detail"
                          title={task().output.join("\n")}
                        >
                          {task().output.at(-1)}
                        </span>
                      </li>
                    )}
                  </For>
                </ul>
              )}
              {key === "agents" && (
                <ul class="si-rows">
                  <For each={props.info.agents} keyed={(agent) => agent.id}>
                    {(agent) => (
                      <li class="si-row" data-state={agent().state}>
                        <Dot state={agent().state} />
                        <span class="si-row-name">
                          <strong>{agent().name}</strong> {agent().task}
                        </span>
                        <small class="si-row-meta">{agent().elapsed}</small>
                        <span class="si-row-detail">
                          {agent().step ?? agent().model}
                        </span>
                      </li>
                    )}
                  </For>
                </ul>
              )}
            </section>
          );
        }}
      </For>
    </div>
  );
}

/** Closes on Escape and outside pointer; returns focus to the trigger. */
function useDismiss(open: Accessor<boolean>, close: () => void) {
  let root: HTMLElement | undefined;
  createEffect(open, (expanded) => {
    if (!expanded) return;
    const onPointer = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !root?.contains(event.target))
        close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const trigger = root?.querySelector<HTMLElement>("[aria-expanded=true]");
      close();
      trigger?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  });
  return (element: HTMLElement) => {
    root = element;
    onCleanup(() => {
      if (root === element) root = undefined;
    });
  };
}

function useWidth() {
  const [width, setWidth] = createSignal(0);
  return {
    width,
    ref(element: HTMLElement) {
      let active = true;
      const measure = () => {
        if (active) setWidth(element.clientWidth);
      };
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      onSettled(measure);
      onCleanup(() => {
        active = false;
        observer.disconnect();
      });
    },
  };
}

/** One button per non-empty section: icon, count, and a state dot when live. */
function Counters(props: {
  info: SessionInfo;
  keys: SectionKey[];
  open: SectionKey | null;
  onToggle(key: SectionKey): void;
  shape: "pill" | "square";
}) {
  return (
    <For each={presentSections(props.info, props.keys)}>
      {(key) => {
        const { label, icon: Icon } = sectionMeta[key];
        const count = createMemo(() => sectionCount(props.info, key));
        const state = createMemo(() => sectionState(props.info, key));
        return (
          <button
            type="button"
            class={`si-counter si-counter-${props.shape}`}
            data-state={state()}
            aria-expanded={attributeValue(props.open === key)}
            aria-label={`${label} ${count()}件`}
            title={label}
            onClick={() => props.onToggle(key)}
          >
            <Icon
              size={props.shape === "square" ? 15 : 13}
              aria-hidden="true"
            />
            <span class="si-counter-count">{count()}</span>
            <Dot state={state()} />
          </button>
        );
      }}
    </For>
  );
}

/* ---------------- proposals ---------------- */

/** A: a one-line strip riding on top of the composer, expanding upwards. */
type EntryProps = { info: SessionInfo; initial?: SectionKey | null };
function DockStrip(props: EntryProps) {
  const [open, setOpen] = createSignal<SectionKey | null>(
    untrack(() => props.initial ?? null),
  );
  const dismiss = useDismiss(
    () => open() !== null,
    () => setOpen(null),
  );
  const top = createMemo(() => headline(props.info));
  return (
    <Show when={!isEmpty(props.info)}>
      <div class="si-dock" ref={dismiss}>
        <Show when={open()}>
          {(section) => (
            <div class="si-flyout si-dock-flyout">
              <Sections info={props.info} only={section()} />
            </div>
          )}
        </Show>
        <div class="si-dock-strip">
          <span class="si-dock-lead">
            <Dot state={top()?.state} />
            <For each={props.info.statuses} keyed={(status) => status.key}>
              {(status) => (
                <span class="si-status-text" title={status().key}>
                  {status().text}
                </span>
              )}
            </For>
          </span>
          <span class="si-counter-group">
            <Counters
              info={props.info}
              keys={["widgets", "tasks", "agents"]}
              open={open()}
              onToggle={(key) =>
                setOpen((current) => (current === key ? null : key))
              }
              shape="pill"
            />
          </span>
        </div>
      </div>
    </Show>
  );
}

/** B: a vertical icon rail under the pane close button. */
function Rail(props: EntryProps & { extra?: JSX.Element }) {
  const [open, setOpen] = createSignal<SectionKey | null>(
    untrack(() => props.initial ?? null),
  );
  const dismiss = useDismiss(
    () => open() !== null,
    () => setOpen(null),
  );
  return (
    <Show when={!isEmpty(props.info)}>
      <nav class="si-rail" ref={dismiss} aria-label="セッション情報">
        <Counters
          info={props.info}
          keys={allSections}
          open={open()}
          onToggle={(key) =>
            setOpen((current) => (current === key ? null : key))
          }
          shape="square"
        />
        {props.extra}
        <Show when={open()}>
          {(section) => (
            <div class="si-flyout si-rail-flyout">
              <Sections info={props.info} only={section()} />
            </div>
          )}
        </Show>
      </nav>
    </Show>
  );
}

/** C: a floating pill at the top of the pane with the single most urgent item. */
function Island(props: EntryProps) {
  const [open, setOpen] = createSignal(untrack(() => !!props.initial));
  const dismiss = useDismiss(open, () => setOpen(false));
  const top = createMemo(() => headline(props.info));
  const live = createMemo(
    () =>
      props.info.tasks.filter((task) => task.state === "running").length +
      props.info.agents.filter((agent) => agent.state === "running").length,
  );
  const attention = createMemo(
    () =>
      [...props.info.tasks, ...props.info.agents].filter((run) =>
        needsUser(run.state),
      ).length,
  );
  return (
    <Show when={!isEmpty(props.info) && top()}>
      {(leadingItem) => (
        <div class="si-island" ref={dismiss}>
          <button
            type="button"
            class="si-island-pill"
            data-state={leadingItem().state}
            aria-expanded={attributeValue(open())}
            onClick={() => setOpen((expanded) => !expanded)}
          >
            <Dot state={leadingItem().state} />
            <span class="si-island-text">{leadingItem().text}</span>
            {live() + attention() > 1 && (
              <span class="si-island-more">+{live() + attention() - 1}</span>
            )}
            <ChevronDown size={12} aria-hidden="true" />
          </button>
          <Show when={open()}>
            <div class="si-flyout si-island-flyout">
              <Sections info={props.info} />
            </div>
          </Show>
        </div>
      )}
    </Show>
  );
}

/** D: counters inside the composer toolbar, opening like the model picker. */
function InlineIndicators(props: EntryProps) {
  const [open, setOpen] = createSignal<SectionKey | null>(
    untrack(() => props.initial ?? null),
  );
  const dismiss = useDismiss(
    () => open() !== null,
    () => setOpen(null),
  );
  return (
    <Show when={!isEmpty(props.info)} fallback={<span class="si-inline" />}>
      <div class="si-inline" ref={dismiss}>
        <Counters
          info={props.info}
          keys={["tasks", "agents", "widgets", "status"]}
          open={open()}
          onToggle={(key) =>
            setOpen((current) => (current === key ? null : key))
          }
          shape="pill"
        />
        <For each={props.info.statuses} keyed={(status) => status.key}>
          {(status) => (
            <span class="si-status-text si-inline-status" title={status().key}>
              {status().text}
            </span>
          )}
        </For>
        <Show when={open()}>
          {(section) => (
            <div class="si-flyout si-inline-flyout">
              <Sections info={props.info} only={section()} />
            </div>
          )}
        </Show>
      </div>
    </Show>
  );
}

/** E: a collapsible inspector column for wide panes; falls back to the rail. */
function Inspector(props: {
  info: SessionInfo;
  open: boolean;
  onToggle(): void;
}) {
  return (
    <aside class="si-inspector" aria-label="セッション情報">
      <header>
        <button
          type="button"
          class="si-icon-button"
          aria-label="インスペクタを閉じる"
          title="インスペクタを閉じる"
          aria-expanded={attributeValue(props.open)}
          onClick={() => props.onToggle()}
        >
          <PanelRightClose size={15} />
        </button>
        <strong>セッション</strong>
      </header>
      <div class="si-inspector-scroll">
        <Sections info={props.info} />
      </div>
    </aside>
  );
}

/* ---------------- pane stage ---------------- */

function MockPane(props: {
  info: SessionInfo;
  variant: IndicatorVariant;
  closable: boolean;
  style: JSX.CSSProperties;
  initial?: SectionKey | null;
}) {
  const paneWidth = useWidth();
  const [inspectorOpen, setInspectorOpen] = createSignal(true);
  const wide = createMemo(() => paneWidth.width() >= 760);
  const showInspector = createMemo(
    () =>
      props.variant === "inspector" &&
      wide() &&
      inspectorOpen() &&
      !isEmpty(props.info),
  );
  const railLike = createMemo(
    () =>
      props.variant === "rail" ||
      (props.variant === "inspector" && !showInspector()),
  );
  return (
    <section
      ref={paneWidth.ref}
      class="pane-view si-pane"
      data-variant={props.variant}
      aria-label={props.info.title}
      style={props.style}
    >
      <div class="si-pane-body">
        <div
          class="si-chat"
          data-rail={attributeValue(railLike() || undefined)}
        >
          <section
            class="thread-scroll si-thread"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: Independently scrollable history must be keyboard-accessible.
            tabindex={0}
            aria-label={`${props.info.title}の会話履歴`}
          >
            {props.info.prompt ? (
              <div class="transcript">
                <div class="message user">
                  <MessageBubble>{props.info.prompt}</MessageBubble>
                </div>
                <div class="message assistant">
                  <p>{props.info.response}</p>
                  <p class="muted">{props.info.model}</p>
                </div>
              </div>
            ) : (
              <div class="chat-empty">
                <h1>何を作りましょうか？</h1>
              </div>
            )}
          </section>
          {props.variant === "island" && (
            <Island info={props.info} initial={props.initial} />
          )}
          {railLike() && (
            <Rail
              info={props.info}
              initial={props.initial}
              extra={
                props.variant === "inspector" &&
                wide() && (
                  <button
                    type="button"
                    class="si-counter si-counter-square"
                    aria-label="インスペクタを開く"
                    title="インスペクタを開く"
                    onClick={() => setInspectorOpen(true)}
                  >
                    <PanelRightOpen size={15} />
                  </button>
                )
              }
            />
          )}
          <div class="composer-dock si-composer-dock">
            {props.variant === "dock" && (
              <DockStrip info={props.info} initial={props.initial} />
            )}
            <div class="composer">
              <ChatTextArea
                aria-label="メッセージ（プレビュー）"
                placeholder="メッセージを入力…"
              />
              <div class="composer-toolbar">
                {props.variant === "inline" && (
                  <InlineIndicators info={props.info} initial={props.initial} />
                )}
                <span class="muted si-model">
                  {props.info.model}
                  <ChevronDown size={12} aria-hidden="true" />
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
        </div>
        {showInspector() && (
          <Inspector
            info={props.info}
            open={inspectorOpen()}
            onToggle={() => setInspectorOpen(false)}
          />
        )}
      </div>
      {props.closable && (
        <button
          type="button"
          class="pane-close"
          aria-label="paneを閉じる"
          title="paneを閉じる"
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}

export type IndicatorLayout = "three" | "single" | "grid";
const layouts: Record<
  IndicatorLayout,
  { x: number; y: number; w: number; h: number }[]
> = {
  single: [{ x: 0, y: 0, w: 1, h: 1 }],
  three: [
    { x: 0, y: 0, w: 0.6, h: 1 },
    { x: 0.6, y: 0, w: 0.4, h: 0.55 },
    { x: 0.6, y: 0.55, w: 0.4, h: 0.45 },
  ],
  grid: [
    { x: 0, y: 0, w: 0.5, h: 0.5 },
    { x: 0.5, y: 0, w: 0.5, h: 0.5 },
    { x: 0, y: 0.5, w: 0.5, h: 0.5 },
    { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
  ],
};

/** Story-only: three panes with rich, light and empty session info. */
export function IndicatorStage(props: {
  variant: IndicatorVariant;
  title: string;
  fit: string;
  layout?: IndicatorLayout;
  attention?: boolean;
  /** Opens the first pane's task list, for reviewing the expanded surface. */
  expanded?: boolean;
}) {
  const fixtures = createMemo(() => paneFixtures(props.attention ?? false));
  const rectangles = createMemo(() => layouts[props.layout ?? "three"]);
  const panes = createMemo(() => {
    const layout = props.layout ?? "three";
    const expanded = props.expanded ?? false;
    const sessionFixtures = fixtures();
    return rectangles().map((rectangle, index) => ({
      identity: `${layout}-${index}-${expanded}`,
      rectangle,
      index,
      info: sessionFixtures[index % sessionFixtures.length],
    }));
  });
  return (
    <div class="si-window">
      <header class="si-caption">
        <strong>{props.title}</strong>
        <span>{props.fit}</span>
      </header>
      <div class="pane-workspace si-workspace">
        <For each={panes()} keyed={(pane) => pane.identity}>
          {(pane) => (
            <MockPane
              info={pane().info}
              variant={props.variant}
              closable={rectangles().length > 1}
              initial={props.expanded && pane().index === 0 ? "tasks" : null}
              style={{
                left: `${pane().rectangle.x * 100}%`,
                top: `${pane().rectangle.y * 100}%`,
                width: `${pane().rectangle.w * 100}%`,
                height: `${pane().rectangle.h * 100}%`,
              }}
            />
          )}
        </For>
        <For each={rectangles().slice(1)} keyed={false}>
          {(rectangle) => (
            <span
              class="si-divider"
              aria-hidden="true"
              style={
                rectangle().x > 0 && rectangle().y === 0
                  ? {
                      left: `${rectangle().x * 100}%`,
                      top: 0,
                      width: "1px",
                      height: "100%",
                    }
                  : {
                      left: `${rectangle().x * 100}%`,
                      top: `${rectangle().y * 100}%`,
                      width: `${rectangle().w * 100}%`,
                      height: "1px",
                    }
              }
            />
          )}
        </For>
      </div>
    </div>
  );
}
