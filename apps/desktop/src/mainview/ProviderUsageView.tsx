import { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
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
} from "../shared/provider-usage";
import { useAccountColor } from "./account-color";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { ChevronDown, CircleAlert, Clock3, RefreshCw } from "./lucide";
import { ProviderIcon } from "./ProviderIcon";
import { Spinner } from "./primitives/Spinner";
import { useTooltip } from "./Tooltip";
import { UsageMeter } from "./UsageMeter";
import "./provider-usage.css";

/** Each sidebar line shows only a meter and its percentage. */
function UsageLine(_props: {
  window: UsageWindow;
  display: UsageDisplay;
  now: number;
}) {
  const percent = createMemo(() =>
    usagePercent(_props.window.usedPercent, _props.display),
  );
  const level = createMemo(() => usageLevel(_props.window.usedPercent));
  return (
    <span class="provider-usage-window" data-level={attributeValue(level())}>
      <UsageMeter
        quotaPercent={percent()}
        timePercent={timeRemaining(_props.window, _props.now)}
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
  const timer = {
    current: undefined,
  } as {
    current: ReturnType<typeof setTimeout> | undefined;
  };
  const activeKey = createMemo(() => popoverAnchor()?.key);
  const close = () => {
    clearTimeout(timer.current);
    setPopoverAnchor(undefined);
  };
  const open = (key: string, row: HTMLElement) => {
    clearTimeout(timer.current);
    setPopoverAnchor({ key, row });
  };
  const leave = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(close, 150);
  };
  createEffect(
    () => [],
    () => {
      return () => clearTimeout(timer.current);
    },
  );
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
      "aria-describedby": attributeValue(activeKey() === key ? id : undefined),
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
            onPointerEnter={() => clearTimeout(timer.current)}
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
function UsageDetails(_props2: {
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
          provider={_props2.entry.provider}
          size={14}
          accountColor={accountColor(
            _props2.entry.provider,
            _props2.entry.accountId,
          )}
        />
        <strong>{_props2.entry.label}</strong>
      </div>
      {_props2.entry.status === "loading" && !_props2.entry.data && (
        <p class="usage-popover-note">{translationDictionary().usageLoading}</p>
      )}
      {_props2.problem && (
        <p class="usage-popover-note" data-problem="true">
          <CircleAlert size={12} aria-hidden="true" />
          {_props2.problem}
        </p>
      )}
      {
        <For
          each={usageWindows(_props2.entry).concat(
            _props2.entry.data?.windows.slice(2) ?? [],
          )}
          keyed={(window) => window.id}
        >
          {(_item, _index) => {
            const percent = createMemo(() =>
              usagePercent(_item().usedPercent, _props2.display),
            );
            const level = createMemo(() => usageLevel(_item().usedPercent));
            const resetInfo = createMemo(() => {
              const timestamp = _item().resetsAt;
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
              <div
                class="usage-popover-window"
                data-level={attributeValue(level())}
              >
                <div class="usage-popover-figures">
                  <span>{_item().label}</span>
                  <span>
                    <small>{_props2.mode}</small>{" "}
                    <strong>{Math.round(percent())}%</strong>
                  </span>
                </div>
                <UsageMeter
                  class="usage-popover-track"
                  quotaPercent={percent()}
                  timePercent={timeRemaining(_item(), _props2.now)}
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
      }
      <For
        each={_props2.entry.data?.balances}
        keyed={(balance) => balance.label}
      >
        {(balance) => (
          <div class="usage-popover-figures">
            <span>{balance().label}</span>
            <strong>{balanceText(balance())}</strong>
          </div>
        )}
      </For>
      <For each={_props2.entry.data?.details}>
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
export function ProviderUsageView(_props3: {
  entries: ProviderUsage[];
  display?: UsageDisplay;
  now?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const usageDisplay = createMemo<UsageDisplay>(
    () => _props3.display ?? "remaining",
  );
  const currentTime = createMemo(() => _props3.now ?? Date.now());
  const isRefreshing = createMemo(() => _props3.refreshing ?? false);
  const translationDictionary = useTranslationDictionary();
  const accountColor = useAccountColor();
  const [collapsed, setCollapsed] = createSignal(false);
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
        collapsed() ||
        (activeKey !== undefined &&
          !_props3.entries.some((entry) => entry.key === activeKey))
      );
    }),
    (hidden) => {
      if (hidden) popover.close();
    },
  );
  return (
    <Show when={_props3.entries.length}>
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
        const sorted = createMemo(() => sortUsage(_props3.entries));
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
            aria-label={attributeValue(translationDictionary().usageTitle)}
          >
            <div class="provider-usage-heading">
              <button
                type="button"
                class="provider-usage-toggle"
                aria-expanded={attributeValue(!collapsed())}
                onClick={() => setCollapsed(!collapsed())}
              >
                <ChevronDown size={11} aria-hidden="true" />
                <span>{translationDictionary().usageTitle}</span>
              </button>
              <button
                type="button"
                class="provider-usage-refresh"
                aria-label={attributeValue(
                  translationDictionary().usageRefresh,
                )}
                {...tip({
                  tier: "label",
                  side: "top",
                  label: translationDictionary().usageRefresh,
                })}
                disabled={isRefreshing() || coolingDown() || !_props3.onRefresh}
                onClick={() => {
                  setCoolingDown(true);
                  _props3.onRefresh?.();
                }}
              >
                <RefreshCw
                  size={11}
                  class={isRefreshing() ? "spinner" : undefined}
                  aria-hidden="true"
                />
              </button>
            </div>
            {!collapsed() && (
              <ul class="provider-usage-list">
                {
                  <For each={sorted()} keyed={(entry) => entry.key}>
                    {(_item3, _index3) => {
                      const windows = createMemo(() => usageWindows(_item3()));
                      const balance = createMemo(
                        () => _item3().data?.balances[0],
                      );
                      const problem = createMemo(() => problemText(_item3()));
                      const detail = createMemo(() =>
                        usageLabel(
                          _item3(),
                          usageDisplay(),
                          displayModeLabel(),
                          currentTime(),
                          problem(),
                        ),
                      );
                      const stale = createMemo(() => {
                        const entry = _item3();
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
                            popover.active === _item3().key || undefined,
                          )}
                          // biome-ignore lint/a11y/noNoninteractiveTabindex: rows reveal details on keyboard focus
                          tabindex={0}
                          aria-label={attributeValue(detail())}
                          {...popover.rowProps(_item3().key)}
                        >
                          <ProviderIcon
                            provider={_item3().provider}
                            size={12}
                            accountColor={accountColor(
                              _item3().provider,
                              _item3().accountId,
                            )}
                          />
                          <span class="provider-usage-name">
                            {names().get(_item3().key)}
                          </span>
                          {windows().length ? (
                            <span class="provider-usage-windows">
                              {
                                <For each={windows()} keyed={(w) => w.id}>
                                  {(_item2, _index2) => (
                                    <UsageLine
                                      window={_item2()}
                                      now={currentTime()}
                                      display={usageDisplay()}
                                    />
                                  )}
                                </For>
                              }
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
                                  _item3().status === "loading" ? (
                                    <Spinner
                                      size={11}
                                      label={
                                        translationDictionary().usageLoading
                                      }
                                    />
                                  ) : (
                                    <CircleAlert
                                      size={11}
                                      aria-label={attributeValue(problem())}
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
                }
              </ul>
            )}
            {!collapsed() &&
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
