/** @jsxImportSource @solidjs/web */

import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  Show,
  Switch,
  untrack,
} from "solid-js";
import { attributeValue } from "../../mainview/element-attributes";
import Bell from "@lucide/solid/icons/bell";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import CircleAlert from "@lucide/solid/icons/circle-exclamation-point";
import Puzzle from "@lucide/solid/icons/puzzle";
import RefreshCw from "@lucide/solid/icons/refresh-cw";
import Settings2 from "@lucide/solid/icons/settings-2";
import SettingsIcon from "@lucide/solid/icons/settings";
import { ProviderIcon } from "../../mainview/ProviderIcon";
import { SettingsCard } from "../../mainview/patterns/SettingsCard";
import { SettingsRow } from "../../mainview/patterns/SettingsRow";
import { SegmentedControl } from "../../mainview/primitives/SegmentedControl";
import {
  byUrgency,
  fetchable,
  formatDate,
  formatDateTime,
  formatReset,
  levelOf,
  lowestRemaining,
  shown,
  timeLeft,
  type UsageDisplay,
  type UsageEntry,
  type UsageMetric,
  usage,
} from "./usage-data";
import "../../mainview/notifications.css";
import "../../mainview/settings.css";
import "./usage-dock.css";
import { Spinner } from "../../mainview/primitives/Spinner";

/** Remaining share (0–100) of a metric that has one. */
const share = (m: UsageMetric) =>
  m.kind === "window"
    ? m.remaining
    : m.kind === "rate"
      ? Math.round((m.remaining / m.limit) * 100)
      : undefined;

const percent = (remaining: number, display: UsageDisplay) =>
  `${display === "remaining" ? "残り" : "使用"}${shown(remaining, display)}%`;

/** Full figures for the row tooltip; the row itself only shows the most urgent one. */
function describe(entry: UsageEntry, display: UsageDisplay) {
  const head = `${entry.name}${entry.account ? ` ${entry.account}` : ""}`;
  if (entry.status === "loading") return `${head}: 取得中`;
  if (entry.status === "error") return `${head}: ${entry.message}`;
  if (entry.status === "unsupported") return `${head}: ${entry.reason}`;
  const lines = entry.metrics.map((m): string => {
    switch (m.kind) {
      case "window":
        return `${m.label} ${percent(m.remaining, display)}${m.resetsAt ? ` · ${formatDateTime(m.resetsAt)}にリセット` : ""}`;
      case "rate":
        return `${m.label} ${m.remaining.toLocaleString()} / ${m.limit.toLocaleString()}`;
      case "balance":
        return `${m.label} ${m.amount}`;
      case "spend":
        return `${m.label} ${m.amount}（使用額）`;
      case "tickets":
        return `${m.label} ${m.count}枚${m.expiresAt ? ` · ${formatDate(m.expiresAt)}まで` : ""}`;
      default:
        return "";
    }
  });
  return [head, ...lines].join("\n");
}

/** Balance-only entries show an amount instead of a share. */
function balanceOnly(entry: UsageEntry) {
  if (entry.status !== "ok") return undefined;
  if (entry.metrics.some((m) => share(m) !== undefined)) return undefined;
  const balance = entry.metrics.find((m) => m.kind === "balance");
  return balance?.kind === "balance" ? balance : undefined;
}

/**
 * Ways to fit "time left until reset" into the same 30px bar column:
 * - bars:   quota only (current)
 * - nested: faint outer fill = time left, inner line = quota
 * - tick:   quota line + a tick where the time left is (fill short of the tick = running out early)
 * - ring:   small double ring per window, outer = time, inner = quota
 */
export type DockVariant = "bars" | "nested" | "tick" | "ring";

type Window = { remaining: number; time?: number };

function windowsOf(metrics: UsageMetric[]): Window[] {
  return metrics
    .flatMap((m) => {
      const remaining = share(m);
      if (remaining === undefined) return [];
      const time =
        m.kind === "window" || m.kind === "rate"
          ? timeLeft(m.resetsAt, m.windowMins)
          : undefined;
      return [{ remaining, time }];
    })
    .slice(0, 2);
}

function Ring(props: Window & { display: UsageDisplay }) {
  const quota = createMemo(() => shown(props.remaining, props.display));
  return (
    <svg
      class="ud-ring"
      data-level={levelOf(props.remaining)}
      width="13"
      height="13"
      viewBox="0 0 13 13"
      aria-hidden="true"
    >
      <circle class="ud-ring-track" cx="6.5" cy="6.5" r="5.5" />
      {props.time !== undefined && (
        <circle
          class="ud-ring-time"
          cx="6.5"
          cy="6.5"
          r="5.5"
          pathLength="100"
          stroke-dasharray={`${props.time} 100`}
          transform="rotate(-90 6.5 6.5)"
        />
      )}
      <circle
        class="ud-ring-track"
        cx="6.5"
        cy="6.5"
        r="2.75"
        data-inner="true"
      />
      <circle
        class="ud-ring-quota"
        cx="6.5"
        cy="6.5"
        r="2.75"
        pathLength="100"
        stroke-dasharray={`${quota()} 100`}
        transform="rotate(-90 6.5 6.5)"
      />
    </svg>
  );
}

function Bars(props: {
  metrics: UsageMetric[];
  display: UsageDisplay;
  variant?: DockVariant;
}) {
  const windows = createMemo(() => windowsOf(props.metrics));
  const variant = createMemo(() => props.variant ?? "bars");
  return (
    <span class="ud-bars" data-variant={variant()} aria-hidden="true">
      <Show
        when={variant() === "ring"}
        fallback={
          <For each={windows()} keyed={false}>
            {(window) => (
              <span class="ud-bar" data-level={levelOf(window().remaining)}>
                {variant() === "nested" && window().time !== undefined && (
                  <span
                    class="ud-bar-time"
                    style={{ width: `${window().time}%` }}
                  />
                )}
                <span
                  class="ud-bar-quota"
                  style={{
                    width: `${shown(window().remaining, props.display)}%`,
                  }}
                />
                {variant() === "tick" && window().time !== undefined && (
                  <span
                    class="ud-bar-tick"
                    style={{ left: `${window().time}%` }}
                  />
                )}
              </span>
            )}
          </For>
        }
      >
        <For each={windows()} keyed={false}>
          {(window) => (
            <Ring
              remaining={window().remaining}
              time={window().time}
              display={props.display}
            />
          )}
        </For>
      </Show>
    </span>
  );
}

/** Value + reset columns. Windows show the lowest share; balances show the amount. */
function Figures(props: { entry: UsageEntry; display: UsageDisplay }) {
  const balance = createMemo(() => balanceOnly(props.entry));
  const lowest = createMemo(() => {
    const entry = props.entry;
    if (entry.status !== "ok") return undefined;
    const metric = entry.metrics
      .filter((metric) => share(metric) !== undefined)
      .sort((left, right) => (share(left) ?? 0) - (share(right) ?? 0))[0];
    if (!metric) return undefined;
    const resetsAt = "resetsAt" in metric ? metric.resetsAt : undefined;
    return {
      remaining: share(metric) ?? 0,
      reset: resetsAt ? formatReset(resetsAt) : "",
    };
  });
  return (
    <Switch>
      <Match when={props.entry.status === "loading"}>
        <span class="ud-value" data-muted="true">
          <Spinner size={11} label="取得中" />
        </span>
      </Match>
      <Match when={props.entry.status === "error"}>
        <span class="ud-value" data-level="critical">
          <CircleAlert size={11} aria-label="取得エラー" />
        </span>
      </Match>
      <Match when={balance()}>
        {(amount) => (
          <span
            class="ud-value"
            data-wide="true"
            data-level={amount().low ? "critical" : undefined}
          >
            {amount().amount}
          </span>
        )}
      </Match>
      <Match when={lowest()}>
        {(metric) => (
          <>
            <span class="ud-value" data-level={levelOf(metric().remaining)}>
              {shown(metric().remaining, props.display)}%
            </span>
            <span class="ud-reset">{metric().reset}</span>
          </>
        )}
      </Match>
    </Switch>
  );
}

function Row(props: {
  entry: UsageEntry;
  display: UsageDisplay;
  variant: DockVariant;
}) {
  return (
    <li class="ud-row" title={describe(props.entry, props.display)}>
      <ProviderIcon provider={props.entry.provider} size={12} />
      <span class="ud-name">{props.entry.short}</span>
      <Show
        when={props.entry.status === "ok" && props.entry}
        fallback={<span class="ud-bars" />}
      >
        {(entry) => (
          <Bars
            metrics={entry().metrics}
            display={props.display}
            variant={props.variant}
          />
        )}
      </Show>
      <Figures entry={props.entry} display={props.display} />
    </li>
  );
}

/**
 * Always-on usage list between the chat list and the footer icons.
 * Rows are fixed-height, so refreshing never moves the sidebar.
 * Providers without a way to fetch usage are left out.
 */
export function UsageDock(props: {
  entries?: UsageEntry[];
  collapsed?: boolean;
  display?: UsageDisplay;
  variant?: DockVariant;
  /** Ring diameter in px; the bar column and row height follow it. */
  ringSize?: number;
}) {
  const [collapsed, setCollapsed] = createSignal(
    untrack(() => props.collapsed ?? false),
  );
  const [busy, setBusy] = createSignal(false);
  const display = createMemo<UsageDisplay>(() => props.display ?? "remaining");
  const variant = createMemo<DockVariant>(() => props.variant ?? "bars");
  const sorted = createMemo(() => byUrgency(fetchable(props.entries ?? usage)));
  const summary = createMemo(() => {
    const top = sorted()[0];
    if (!top) return undefined;
    const remaining = lowestRemaining(top);
    if (remaining === undefined) return undefined;
    const balance = balanceOnly(top);
    return {
      name: top.short,
      remaining,
      value: balance ? balance.amount : `${shown(remaining, display())}%`,
    };
  });
  createEffect(busy, (refreshing) => {
    if (!refreshing) return;
    const timer = setTimeout(() => setBusy(false), 1200);
    return () => clearTimeout(timer);
  });
  return (
    <section
      class="ud"
      aria-label="使用量"
      data-variant={variant()}
      style={{ "--ud-ring": `${props.ringSize ?? 13}px` }}
    >
      <div class="ud-heading">
        <button
          type="button"
          class="ud-toggle"
          aria-expanded={attributeValue(!collapsed())}
          onClick={() => setCollapsed((previous) => !previous)}
        >
          <ChevronDown size={11} class="ud-chevron" aria-hidden="true" />
          使用量
          {collapsed() && (
            <Show when={summary()}>
              {(value) => (
                <span
                  class="ud-summary"
                  data-level={levelOf(value().remaining)}
                >
                  {value().name} {value().value}
                </span>
              )}
            </Show>
          )}
        </button>
        <small class="ud-updated">{busy() ? "更新中" : "1m"}</small>
        <button
          type="button"
          class="ud-refresh"
          aria-label="使用量を更新"
          title="使用量を更新"
          disabled={busy()}
          onClick={() => setBusy(true)}
        >
          <RefreshCw size={11} class={busy() ? "spinner" : undefined} />
        </button>
      </div>
      {!collapsed() && (
        <ul class="ud-list">
          <For each={sorted()} keyed={(entry) => entry.key}>
            {(entry) => (
              <Row entry={entry()} display={display()} variant={variant()} />
            )}
          </For>
        </ul>
      )}
    </section>
  );
}

/** Settings → 一般 row, same segmented control as "コンテキストの表示". */
export function UsageDisplaySetting(props: {
  value: UsageDisplay;
  onChange: (value: UsageDisplay) => void;
}) {
  return (
    <SettingsCard class="ud-settings">
      <SettingsRow label={<span id="usage-display-label">使用量の表示</span>}>
        <SegmentedControl
          aria-labelledby="usage-display-label"
          value={props.value}
          onChange={props.onChange}
          options={[
            { value: "remaining", label: "残り" },
            { value: "used", label: "使用済み" },
          ]}
        />
      </SettingsRow>
    </SettingsCard>
  );
}

const threads = [
  "このアプリに、Codex, Ant…",
  "既存の通知機能、Exten…",
  "このUIダサすぎる。どうにかして…",
  "たかさ変わるのやめて。C:\\Us…",
  "チャットが増えてくるとこうなっ…",
  "この謎の上方向の余白なん…",
  "多分前のpig-nightlyのチャ…",
  "チャットを上の方にスクロールし…",
  "いわゆるSteering(応答途中…",
  "今追加されたChatRenderer…",
  "CI失敗してる。多分piの実機…",
  "このアプリにアプリ内からの更…",
  "つぎはannotion機能を作り…",
  "不要なテストコードがないかを…",
];

/** A slice of the real sidebar (production classes) with the dock above the footer. */
export function SidebarWithDock(props: {
  entries?: UsageEntry[];
  collapsed?: boolean;
  display?: UsageDisplay;
  variant?: DockVariant;
}) {
  return (
    <aside class="sidebar ud-sidebar">
      <header>
        <strong class="sidebar-brand">pig</strong>
      </header>
      <div class="ud-threads">
        <For each={threads}>
          {(title) => <div class="ud-thread">{title}</div>}
        </For>
      </div>
      <UsageDock
        entries={props.entries}
        collapsed={props.collapsed}
        display={props.display}
        variant={props.variant}
      />
      <div class="sidebar-footer">
        <button type="button" class="sidebar-icon" aria-label="設定">
          <SettingsIcon size={16} aria-hidden="true" />
        </button>
        <button type="button" class="sidebar-icon" aria-label="Providers">
          <Settings2 size={16} aria-hidden="true" />
          <span class="sidebar-provider-dot connected" aria-hidden="true" />
        </button>
        <button type="button" class="sidebar-icon" aria-label="拡張機能">
          <Puzzle size={16} aria-hidden="true" />
        </button>
        <button type="button" class="sidebar-icon" aria-label="通知">
          <Bell size={16} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
