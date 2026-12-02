/** @jsxImportSource @solidjs/web */

import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  Show,
  Switch,
  useContext,
} from "solid-js";
import { attributeValue } from "../../mainview/element-attributes";
import CircleAlert from "@lucide/solid/icons/circle-exclamation-point";
import ExternalLink from "@lucide/solid/icons/external-link";
import RefreshCw from "@lucide/solid/icons/refresh-cw";
import Ticket from "@lucide/solid/icons/ticket";
import { ProviderIcon } from "../../mainview/ProviderIcon";
import {
  byUrgency,
  fetchable,
  formatDate,
  formatReset,
  levelOf,
  lowestRemaining,
  shown,
  sourceLabel,
  type UsageDisplay,
  type UsageEntry,
  type UsageMetric,
  usage,
} from "./usage-data";
import "../../mainview/notifications.css";
import "./usage.css";
import { Spinner } from "../../mainview/primitives/Spinner";

const number = new Intl.NumberFormat("ja-JP");
const Display = createContext<Accessor<UsageDisplay>>(() => "remaining");

/**
 * Bar shows what is left, like a battery; colour only changes near the limit.
 * Decorative: the value next to it carries the number for screen readers.
 */
function Bar(props: { remaining: number; label?: string }) {
  const display = useContext(Display);
  return (
    <span
      class="usage-bar"
      aria-hidden="true"
      data-level={levelOf(props.remaining)}
    >
      <span style={{ width: `${shown(props.remaining, display())}%` }} />
    </span>
  );
}

function Metric(props: { metric: UsageMetric }) {
  const display = useContext(Display);
  return (
    <Switch>
      <Match when={props.metric.kind === "window" && props.metric}>
        {(metric) => (
          <div class="usage-metric">
            <span class="usage-metric-label">{metric().label}</span>
            <Bar
              remaining={metric().remaining}
              label={`${metric().label}の残り`}
            />
            <span
              class="usage-metric-value"
              data-level={levelOf(metric().remaining)}
            >
              {display() === "remaining" ? "残り" : "使用"}
              {shown(metric().remaining, display())}%
            </span>
            <Show when={metric().resetsAt}>
              {(resetsAt) => (
                <span class="usage-metric-note">
                  リセット {formatReset(resetsAt())}
                </span>
              )}
            </Show>
          </div>
        )}
      </Match>
      <Match when={props.metric.kind === "rate" && props.metric}>
        {(metric) => {
          const remainingShare = createMemo(() =>
            Math.round((metric().remaining / metric().limit) * 100),
          );
          return (
            <div class="usage-metric">
              <span class="usage-metric-label">{metric().label}</span>
              <Bar
                remaining={remainingShare()}
                label={`${metric().label}の残り`}
              />
              <span
                class="usage-metric-value"
                data-level={levelOf(remainingShare())}
              >
                {number.format(metric().remaining)} /{" "}
                {number.format(metric().limit)}
              </span>
              <Show when={metric().resetsAt}>
                {(resetsAt) => (
                  <span class="usage-metric-note">
                    回復 {formatReset(resetsAt())}
                  </span>
                )}
              </Show>
            </div>
          );
        }}
      </Match>
      <Match when={props.metric.kind === "balance" && props.metric}>
        {(metric) => (
          <div class="usage-metric" data-wide="true">
            <span class="usage-metric-label">{metric().label}</span>
            <strong
              class="usage-amount"
              data-level={metric().low ? "critical" : "ok"}
            >
              {metric().amount}
            </strong>
            {metric().low && (
              <span class="usage-metric-note">残高が少なくなっています</span>
            )}
          </div>
        )}
      </Match>
      <Match when={props.metric.kind === "spend" && props.metric}>
        {(metric) => (
          <div class="usage-metric" data-wide="true">
            <span class="usage-metric-label">{metric().label}</span>
            <span class="usage-amount" data-spend="true">
              {metric().amount}
            </span>
            <span class="usage-metric-note">使用額（残高ではありません）</span>
          </div>
        )}
      </Match>
      <Match when={props.metric.kind === "tickets" && props.metric}>
        {(metric) => (
          <div class="usage-metric" data-wide="true">
            <span class="usage-metric-label">
              <Ticket size={11} aria-hidden="true" />
              {metric().label}
            </span>
            <span class="usage-amount">{metric().count}枚</span>
            <Show when={metric().expiresAt}>
              {(expiresAt) => (
                <span class="usage-metric-note">
                  {formatDate(expiresAt())}まで
                </span>
              )}
            </Show>
          </div>
        )}
      </Match>
    </Switch>
  );
}

function Body(props: { entry: UsageEntry }) {
  return (
    <Switch>
      <Match when={props.entry.status === "ok" && props.entry}>
        {(entry) => (
          <div class="usage-metrics">
            <For each={entry().metrics} keyed={(metric) => metric.label}>
              {(metric) => <Metric metric={metric()} />}
            </For>
          </div>
        )}
      </Match>
      <Match when={props.entry.status === "loading"}>
        <div class="usage-state" role="status">
          <Spinner size={12} />
          取得中…
        </div>
      </Match>
      <Match when={props.entry.status === "error" && props.entry}>
        {(entry) => (
          <div class="usage-state" data-level="critical">
            <CircleAlert size={12} aria-hidden="true" />
            <span>{entry().message}</span>
            <button type="button" class="usage-link">
              再試行
            </button>
          </div>
        )}
      </Match>
      <Match when={props.entry.status === "unsupported" && props.entry}>
        {(entry) => (
          <div class="usage-state">
            <span>{entry().reason}</span>
            <button type="button" class="usage-link" title={entry().dashboard}>
              公式の使用量ページ <ExternalLink size={11} aria-hidden="true" />
            </button>
          </div>
        )}
      </Match>
    </Switch>
  );
}

function Entry(props: { entry: UsageEntry; detailed?: boolean }) {
  const level = createMemo(() => levelOf(lowestRemaining(props.entry)));
  return (
    <article
      class="usage-card"
      data-ui-surface="card"
      data-detailed={attributeValue(props.detailed || undefined)}
      aria-label={`${props.entry.name}${props.entry.account ? ` ${props.entry.account}` : ""}`}
    >
      <header class="usage-card-heading">
        <ProviderIcon provider={props.entry.provider} size={14} />
        <span class="usage-card-name">
          {props.entry.name}
          {props.entry.account && <small>{props.entry.account}</small>}
        </span>
        {level() !== "ok" && (
          <span
            class="usage-level-dot"
            data-level={level()}
            role="img"
            aria-label={level() === "critical" ? "上限間近" : "残りわずか"}
          />
        )}
        <small class="usage-plan">
          {props.entry.plan === "subscription" ? "サブスク" : "API"}
        </small>
      </header>
      <Body entry={props.entry} />
      {props.detailed && (props.entry.source || props.entry.updated) && (
        <footer class="usage-card-footer">
          <Show when={props.entry.source}>
            {(source) => (
              <span
                data-private={attributeValue(
                  source() === "private" || undefined,
                )}
              >
                {sourceLabel[source()]}
              </span>
            )}
          </Show>
          {props.entry.updated && <span>{props.entry.updated}に更新</span>}
        </footer>
      )}
    </article>
  );
}

function Refresh(props: { updated?: string }) {
  const [busy, setBusy] = createSignal(false);
  createEffect(busy, (refreshing) => {
    if (!refreshing) return;
    const timer = setTimeout(() => setBusy(false), 1200);
    return () => clearTimeout(timer);
  });
  return (
    <>
      <small class="usage-updated">
        {busy() ? "更新中…" : `${props.updated ?? "1分前"}に更新`}
      </small>
      <button
        type="button"
        class="usage-icon-button"
        aria-label="すべて更新"
        title="すべて更新"
        disabled={busy()}
        onClick={() => setBusy(true)}
      >
        <RefreshCw size={14} class={busy() ? "spinner" : undefined} />
      </button>
    </>
  );
}

/** Detailed page (Providers → 使用量): all Providers as cards with their source. */
export function UsagePage(props: {
  entries?: UsageEntry[];
  display?: UsageDisplay;
}) {
  const display = createMemo<UsageDisplay>(() => props.display ?? "remaining");
  const entries = createMemo(() =>
    byUrgency(fetchable(props.entries ?? usage)),
  );
  return (
    <Display value={display}>
      <div class="usage-page">
        <div class="usage-page-heading">
          <div>
            <h1>使用量</h1>
            <p class="muted page-description">
              接続中のProviderから取得できる残量・残高を表示します。取得経路がないProviderは表示しません。
            </p>
          </div>
          <Refresh />
        </div>
        <div class="usage-grid">
          <For each={entries()} keyed={(entry) => entry.key}>
            {(entry) => <Entry entry={entry()} detailed />}
          </For>
        </div>
      </div>
    </Display>
  );
}
