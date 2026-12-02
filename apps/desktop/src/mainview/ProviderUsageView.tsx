import ChevronDown from "@lucide/solid/icons/chevron-down";
import CircleAlert from "@lucide/solid/icons/circle-exclamation-point";
import Clock3 from "@lucide/solid/icons/clock-3";
import RefreshCw from "@lucide/solid/icons/refresh-cw";
import type { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onSettled,
  Show,
} from "solid-js";
import {
  balanceText,
  type ProviderUsage,
  resetCountdown,
  shortUsageLabels,
  sortUsage,
  timeRemaining,
  USAGE_REFRESH_COOLDOWN_MS,
  type UsageDisplay,
  type UsageWindow,
  usageLevel,
  usagePercent,
  validResetTime,
} from "../shared/provider-usage";
import { useAccountColor } from "./account-color";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { ProviderIcon } from "./ProviderIcon";
import { createCollapse } from "./patterns/Collapse";
import { Spinner } from "./primitives/Spinner";
import { useTooltip } from "./Tooltip";
import { UsageMeter } from "./UsageMeter";
import "./provider-usage.css";

/** Each sidebar line shows only a meter and its percentage. */
function UsageLine(props: {
  window: UsageWindow;
  display: UsageDisplay;
  now: number;
}) {
  const percent = createMemo(() =>
    usagePercent(props.window.usedPercent, props.display),
  );
  const level = createMemo(() => usageLevel(props.window.usedPercent));
  return (
    <span class="provider-usage-window" data-level={level()}>
      <UsageMeter
        quotaPercent={percent()}
        timePercent={timeRemaining(props.window, props.now)}
        tone={level()}
      />
      <span class="provider-usage-percent">{Math.round(percent())}%</span>
    </span>
  );
}
/** Shortest window first so line order means the same on every row. */
function usageWindows(entry: ProviderUsage) {
  return [...(entry.data?.windows ?? [])]
    .sort(
      (a, b) =>
        (a.durationMs ?? Number.POSITIVE_INFINITY) -
        (b.durationMs ?? Number.POSITIVE_INFINITY),
    )
    .slice(0, 2);
}
/**
 * One details popover per dock (docs/ui-guidelines.md 「情報量の多いホバー表示」):
 * moving between rows keeps it open, glides it to the new row and cross-fades
 * only the content (same motion as the shared Tooltip). Top layer
 * so the sidebar's overflow can't clip it; a short close delay lets the pointer
 * cross into it. Like ActionsMenu, list scroll and window resize close it.
 */
function useUsagePopover() {
  const id = createUniqueId();
  const [popoverPanel, setPopoverPanel] = createSignal<HTMLDivElement>();
  const [popoverAnchor, setPopoverAnchor] = createSignal<{
    key: string;
    row: HTMLElement;
  }>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const activeKey = createMemo(() => popoverAnchor()?.key);
  const close = () => {
    clearTimeout(timer);
    setPopoverAnchor(undefined);
  };
  const open = (key: string, row: HTMLElement) => {
    clearTimeout(timer);
    setPopoverAnchor({ key, row });
  };
  const leave = () => {
    clearTimeout(timer);
    timer = setTimeout(close, 150);
  };
  onSettled(() => {
    return () => clearTimeout(timer);
  });
  createEffect(
    () => ({ target: popoverAnchor(), popup: popoverPanel() }),
    ({ target, popup }) => {
      if (!target || !popup || !popup.isConnected) return;
      const row = target.row;
      const position = () => {
        const box = row.getBoundingClientRect();
        const { width, height } = popup.getBoundingClientRect();
        const right = box.right + 8;
        const left =
          right + width <= innerWidth - 8 ? right : box.left - width - 8;
        popup.style.left = `${Math.max(8, Math.min(left, innerWidth - width - 8))}px`;
        popup.style.top = `${Math.max(8, Math.min(box.top, innerHeight - height - 8))}px`;
        popup.dataset.side = left === right ? "right" : "left";
      };
      if (!popup.matches(":popover-open")) popup.showPopover();
      position();
      // Pointer popovers close on scroll like ActionsMenu; a keyboard-focused
      // row scrolls itself into view, so its popover follows instead (at once:
      // the row-switch glide would lag behind the scroll).
      const follow = () => {
        popup.style.transition = "none";
        position();
        popup.getBoundingClientRect();
        popup.style.transition = "";
      };
      const scroll = () => (row.matches(":focus-visible") ? follow() : close());
      const dismiss = (event: KeyboardEvent) => {
        if (event.key === "Escape") close();
      };
      const list = row.closest(".provider-usage-list");
      list?.addEventListener("scroll", scroll);
      window.addEventListener("resize", close);
      document.addEventListener("keydown", dismiss);
      return () => {
        list?.removeEventListener("scroll", scroll);
        window.removeEventListener("resize", close);
        document.removeEventListener("keydown", dismiss);
      };
    },
  );
  return {
    get active() {
      return activeKey();
    },
    close,
    rowProps: (key: string) => ({
      "aria-describedby": activeKey() === key ? id : undefined,
      onPointerEnter: (
        event: PointerEvent & {
          currentTarget: HTMLElement;
        },
      ) => open(key, event.currentTarget),
      onPointerLeave: leave,
      // Keyboard focus only: a mouse click must not pin the popover open.
      onFocus: (
        event: FocusEvent & {
          currentTarget: HTMLElement;
        },
      ) => {
        if (event.currentTarget.matches(":focus-visible"))
          open(key, event.currentTarget);
      },
      onBlur: leave,
    }),
    render: (content: () => JSX.Element) => (
      <Show when={activeKey()}>
        {(key) => (
          <div
            ref={(element) => {
              setPopoverPanel(element);
            }}
            id={id}
            role="tooltip"
            popover="manual"
            class="usage-popover ui-tooltip ui-tooltip-follow"
            onPointerEnter={() => clearTimeout(timer)}
            onPointerLeave={leave}
          >
            {/* Keyed by row: live data updates must not replay the fade. */}
            <For each={[key()]}>
              {() => <div class="ui-tooltip-swap">{content()}</div>}
            </For>
          </div>
        )}
      </Show>
    ),
  };
}
function UsageDetails(props: {
  entry: ProviderUsage;
  display: UsageDisplay;
  mode: string;
  now: number;
  problem?: string;
}) {
  const translationDictionary = useTranslationDictionary();
  const accountColor = useAccountColor();
  return (
    <>
      <div class="usage-popover-heading">
        <ProviderIcon
          provider={props.entry.provider}
          size={14}
          accountColor={accountColor(
            props.entry.provider,
            props.entry.accountId,
          )}
        />
        <strong>{props.entry.label}</strong>
      </div>
      {props.entry.status === "loading" && !props.entry.data && (
        <p class="usage-popover-note">{translationDictionary().usageLoading}</p>
      )}
      {props.problem && (
        <p class="usage-popover-note" data-problem="true">
          <CircleAlert size={12} aria-hidden="true" />
          {props.problem}
        </p>
      )}

      <For
        each={usageWindows(props.entry).concat(
          props.entry.data?.windows.slice(2) ?? [],
        )}
        keyed={(window) => window.id}
      >
        {(item) => {
          const percent = createMemo(() =>
            usagePercent(item().usedPercent, props.display),
          );
          const level = createMemo(() => usageLevel(item().usedPercent));
          const resetInfo = createMemo(() => {
            const timestamp = validResetTime(item().resetsAt);
            return timestamp === undefined
              ? undefined
              : {
                  iso: new Date(timestamp).toISOString(),
                  label: new Date(timestamp).toLocaleString(undefined, {
                    month: "numeric",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  }),
                };
          });
          return (
            <div class="usage-popover-window" data-level={level()}>
              <div class="usage-popover-figures">
                <span>{item().label}</span>
                <span>
                  <small>{props.mode}</small>{" "}
                  <strong>{Math.round(percent())}%</strong>
                </span>
              </div>
              <UsageMeter
                class="usage-popover-track"
                quotaPercent={percent()}
                timePercent={timeRemaining(item(), props.now)}
                tone={level()}
              />
              <Show when={resetInfo()}>
                {(reset) => (
                  <div class="usage-popover-reset">
                    <Clock3 size={11} aria-hidden="true" />
                    <span>{translationDictionary().usageResets}</span>
                    <time datetime={reset().iso}>{reset().label}</time>
                  </div>
                )}
              </Show>
            </div>
          );
        }}
      </For>

      <For each={props.entry.data?.balances} keyed={(balance) => balance.label}>
        {(balance) => (
          <div class="usage-popover-figures">
            <span>{balance().label}</span>
            <strong>{balanceText(balance())}</strong>
          </div>
        )}
      </For>
      <For each={props.entry.data?.details}>
        {(detail) => <p class="usage-popover-note">{detail}</p>}
      </For>
    </>
  );
}
function usageLabel(
  entry: ProviderUsage,
  display: UsageDisplay,
  mode: string,
  now: number,
  problem?: string,
) {
  const lines = [entry.label];
  if (problem) lines.push(problem);
  // The row shows only the bar and its %; the reset countdown lives here.
  for (const window of entry.data?.windows ?? [])
    lines.push(
      `${window.label}: ${mode} ${Math.round(usagePercent(window.usedPercent, display))}%${window.resetsAt ? ` · ${resetCountdown(window.resetsAt, now)}` : ""}`,
    );
  for (const balance of entry.data?.balances ?? [])
    lines.push(`${balance.label}: ${balance.currency} ${balance.amount}`);
  lines.push(...(entry.data?.details ?? []));
  return lines.join("\n");
}
export function ProviderUsageView(props: {
  entries: ProviderUsage[];
  display?: UsageDisplay;
  now?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const usageDisplay = createMemo<UsageDisplay>(
    () => props.display ?? "remaining",
  );
  const currentTime = createMemo(() => props.now ?? Date.now());
  const isRefreshing = createMemo(() => props.refreshing ?? false);
  const translationDictionary = useTranslationDictionary();
  const accountColor = useAccountColor();
  const { motion, expanded, shown, expand, settle } = createCollapse(true);
  const listId = createUniqueId();
  const [coolingDown, setCoolingDown] = createSignal(false);
  const popover = useUsagePopover();
  const tip = useTooltip();
  createEffect(
    createMemo(() => coolingDown() && !isRefreshing()),
    (waitingForCooldown) => {
      if (!waitingForCooldown) return;
      const timer = setTimeout(
        () => setCoolingDown(false),
        USAGE_REFRESH_COOLDOWN_MS,
      );
      return () => clearTimeout(timer);
    },
  );
  createEffect(
    createMemo(() => {
      const activeKey = popover.active;
      return (
        !expanded() ||
        (activeKey !== undefined &&
          !props.entries.some((entry) => entry.key === activeKey))
      );
    }),
    (hidden) => {
      if (hidden) popover.close();
    },
  );
  return (
    <Show when={props.entries.length}>
      {(_visible) => {
        const displayModeLabel = createMemo(() =>
          usageDisplay() === "remaining"
            ? translationDictionary().Remaining
            : translationDictionary().Used,
        );
        const problemLabels = createMemo(() => ({
          auth: translationDictionary().usageAuth,
          permission: translationDictionary().usagePermission,
          "rate-limit": translationDictionary().usageRateLimit,
          network: translationDictionary().usageNetwork,
          format: translationDictionary().usageFormat,
          unavailable: translationDictionary().usageUnavailable,
        }));
        const sorted = createMemo(() => sortUsage(props.entries));
        const names = createMemo(() => shortUsageLabels(sorted()));
        const activeEntry = createMemo(() =>
          sorted().find((entry) => entry.key === popover.active),
        );
        const problemText = (entry: ProviderUsage) => {
          const problem = entry.problem;
          return problem ? problemLabels()[problem] : undefined;
        };
        return (
          <section
            class="provider-usage-card"
            aria-label={translationDictionary().usageTitle}
          >
            <div class="provider-usage-heading">
              <button
                type="button"
                class="provider-usage-toggle"
                aria-expanded={attributeValue(expanded())}
                aria-controls={listId}
                onClick={() => expand(!expanded())}
              >
                <ChevronDown size={11} aria-hidden="true" />
                <span>{translationDictionary().usageTitle}</span>
              </button>
              <button
                type="button"
                class="provider-usage-refresh"
                aria-label={translationDictionary().usageRefresh}
                {...tip({
                  tier: "label",
                  side: "top",
                  label: translationDictionary().usageRefresh,
                })}
                disabled={isRefreshing() || coolingDown() || !props.onRefresh}
                onClick={() => {
                  setCoolingDown(true);
                  props.onRefresh?.();
                }}
              >
                <RefreshCw
                  size={11}
                  class={isRefreshing() ? "spinner" : undefined}
                  aria-hidden="true"
                />
              </button>
            </div>
            <div
              id={listId}
              class="provider-usage-collapse ui-collapse"
              data-motion={motion()}
              inert={!expanded()}
              onTransitionEnd={settle}
            >
              {shown() && (
                <ul class="provider-usage-list">
                  <For each={sorted()} keyed={(entry) => entry.key}>
                    {(item) => {
                      const windows = createMemo(() => usageWindows(item()));
                      const balance = createMemo(
                        () => item().data?.balances[0],
                      );
                      const problem = createMemo(() => problemText(item()));
                      const detail = createMemo(() =>
                        usageLabel(
                          item(),
                          usageDisplay(),
                          displayModeLabel(),
                          currentTime(),
                          problem(),
                        ),
                      );
                      const stale = createMemo(() => {
                        const entry = item();
                        return (
                          entry.status === "error" ||
                          (entry.observedAt !== undefined &&
                            currentTime() - entry.observedAt > 600_000) ||
                          undefined
                        );
                      });
                      return (
                        <li
                          class="provider-usage-row"
                          data-stale={attributeValue(stale())}
                          data-active={attributeValue(
                            popover.active === item().key || undefined,
                          )}
                          // biome-ignore lint/a11y/noNoninteractiveTabindex: rows reveal details on keyboard focus
                          tabindex={0}
                          aria-label={detail()}
                          {...popover.rowProps(item().key)}
                        >
                          <ProviderIcon
                            provider={item().provider}
                            size={12}
                            accountColor={accountColor(
                              item().provider,
                              item().accountId,
                            )}
                          />
                          <span class="provider-usage-name">
                            {names().get(item().key)}
                          </span>
                          {windows().length ? (
                            <span class="provider-usage-windows">
                              <For each={windows()} keyed={(w) => w.id}>
                                {(item) => (
                                  <UsageLine
                                    window={item()}
                                    now={currentTime()}
                                    display={usageDisplay()}
                                  />
                                )}
                              </For>
                            </span>
                          ) : (
                            <span
                              class="provider-usage-value"
                              data-balance={attributeValue(
                                !!balance() || undefined,
                              )}
                            >
                              <Show
                                when={balance()}
                                fallback={
                                  item().status === "loading" ? (
                                    <Spinner
                                      size={11}
                                      label={
                                        translationDictionary().usageLoading
                                      }
                                    />
                                  ) : (
                                    <CircleAlert
                                      size={11}
                                      aria-label={problem()}
                                    />
                                  )
                                }
                              >
                                {(value) => balanceText(value())}
                              </Show>
                            </span>
                          )}
                        </li>
                      );
                    }}
                  </For>
                </ul>
              )}
            </div>
            {expanded() &&
              popover.render(() => (
                <Show when={activeEntry()}>
                  {(entry) => (
                    <UsageDetails
                      entry={entry()}
                      display={usageDisplay()}
                      mode={displayModeLabel()}
                      now={currentTime()}
                      problem={problemText(entry())}
                    />
                  )}
                </Show>
              ))}
          </section>
        );
      }}
    </Show>
  );
}
