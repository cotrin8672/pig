import type { JSX } from "@solidjs/web";
import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onCleanup,
  Show,
  useContext,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { Keycap } from "./primitives/Keycap";

/**
 * App-wide Tooltip on the shared `ui-tooltip` surface (tooltip.css,
 * docs/ui-guidelines.md「ツールチップ」). One top-layer popover per
 * `TooltipLayer` swaps content/position; delayed open, then instant while
 * moving across neighbours. Gapless neighbours (session rows) keep it open:
 * it glides to the new anchor and only the content cross-fades. Keyboard focus-visible opens it; Escape, scroll of
 * an anchor's container, resize and pointer-down close it.
 */
export type TooltipTier = "label" | "shortcut" | "detail" | "rich";
export type TooltipSide = "right" | "top" | "bottom";
export type TipContent = {
  tier: TooltipTier;
  label: string;
  keys?: string[];
  description?: string;
  /** Full monospace text (e.g. a clipped shell command), up to 8 lines. */
  code?: string;
  rows?: [string, JSX.Element][];
  /** One small command inside the surface. Makes this tooltip hoverable: it
   * stays open while the pointer crosses the gap into it. Keep a keyboard
   * route elsewhere, since the anchor itself need not be focusable. */
  action?: {
    label: string;
    run: () => void;
    disabled?: boolean;
  };
};
export type TooltipAnchor = TipContent & {
  side: TooltipSide;
};
type Source = TooltipAnchor | (() => TooltipAnchor | undefined);
/** `shown` re-keys the content so a switch replays its cross-fade. */
type ShownTip = TooltipAnchor & {
  shown: number;
};
type TipModel = { element: HTMLElement; source: Source; shown: number };
type Schedule = (el: HTMLElement, source: Source) => void;
const OPEN_DELAY = 500;
const WARM_FOR = 400;
/** Time to cross the gap from an anchor into a hoverable tooltip. */
const LEAVE_GRACE = 200;
const GAP = 6;
/** Long titles must not grow the tooltip into a wall of text. */
export const TOOLTIP_TEXT_LIMIT = 80;
export const clipTooltipText = (text: string, limit = TOOLTIP_TEXT_LIMIT) => {
  const chars = [...text.replace(/\s+/g, " ").trim()];
  return chars.length > limit
    ? `${chars.slice(0, limit - 1).join("")}…`
    : chars.join("");
};
const TooltipContext = createContext<
  Accessor<{
    schedule: Schedule;
    close: () => void;
    leave: () => void;
  } | null>
>(() => null);
function Keys(_props: { keys?: string[] }) {
  return (
    <>
      {!_props.keys ? null : (
        <span class="tooltip-keys">
          {
            <For each={_props.keys} keyed={(key) => key}>
              {(_item, _index) => <Keycap>{_item()}</Keycap>}
            </For>
          }
        </span>
      )}
    </>
  );
}
export function TooltipBody(_props2: { content: TipContent }) {
  const _value = createMemo(() => _props2.content);
  const action = createMemo(() => _value().action);
  return (
    <>
      {_value().tier === "label" ? (
        <span class="tooltip-label ui-tooltip-title">{_value().label}</span>
      ) : _value().tier === "shortcut" ? (
        <>
          <span class="tooltip-label ui-tooltip-title">{_value().label}</span>
          <Keys keys={_value().keys} />
        </>
      ) : (
        <>
          {(_value().label || _value().keys) && (
            <span class="tooltip-head ui-tooltip-title">
              <span class="tooltip-label">{_value().label}</span>
              <Keys keys={_value().keys} />
            </span>
          )}
          {_value().description && (
            <span class="tooltip-desc">{_value().description}</span>
          )}
          {_value().code && <code class="tooltip-code">{_value().code}</code>}
          {_value().rows && (
            <dl class="tooltip-rows">
              {
                <For each={_value().rows} keyed={([key, value]) => key}>
                  {(_item2, _index2) => (
                    <div>
                      <dt>{_item2()[0]}</dt>
                      <dd>{_item2()[1]}</dd>
                    </div>
                  )}
                </For>
              }
            </dl>
          )}
          <Show when={action()}>
            {(current) => (
              <button
                type="button"
                class="tooltip-action"
                disabled={current().disabled}
                onClick={() => {
                  const selectedAction = current();
                  if (!selectedAction.disabled) selectedAction.run();
                }}
              >
                {current().label}
              </button>
            )}
          </Show>
        </>
      )}
    </>
  );
}
export const tooltipClass = (tier: TooltipTier) =>
  `tooltip ui-tooltip tooltip-tier-${tier}`;

/** Provides the single tooltip popover for everything rendered inside. */
export function TooltipLayer(_props3: { children: JSX.Element }) {
  const id = createUniqueId();
  const panel: { current: HTMLDivElement | null } = {
    current: null,
  };
  const anchor: { current: HTMLElement | null } = {
    current: null,
  };
  const timer: { current: ReturnType<typeof setTimeout> | undefined } = {
    current: undefined,
  };
  const closedAt = {
    current: 0,
  };
  const shown = {
    current: 0,
  };
  let disposed = false;
  const [model, setModel] = createSignal<TipModel>();
  const tip = createMemo<ShownTip | undefined>(() => {
    const selected = model();
    if (!selected || !selected.element.isConnected) return undefined;
    const content =
      typeof selected.source === "function"
        ? selected.source()
        : selected.source;
    return content && { ...content, shown: selected.shown };
  });
  const close = () => {
    clearTimeout(timer.current);
    if (anchor.current) closedAt.current = Date.now();
    anchor.current = null;
    setModel(undefined);
  };
  const leave = () => {
    if (!tip()?.action) return close();
    clearTimeout(timer.current);
    timer.current = setTimeout(close, LEAVE_GRACE);
  };
  const schedule: Schedule = (el, source) => {
    if (disposed) return;
    clearTimeout(timer.current);
    // Back from a hoverable tooltip to its own anchor: keep it as it is.
    if (anchor.current === el) return;
    // An open menu/popover already explains itself; don't cover it.
    if (el.matches('[aria-expanded="true"], details[open] > summary')) return;
    const show = () => {
      if (disposed || !el.isConnected) return;
      anchor.current = el;
      setModel({
        element: el,
        source,
        shown: ++shown.current,
      });
    };
    if (anchor.current || Date.now() - closedAt.current < WARM_FOR) show();
    else timer.current = setTimeout(show, OPEN_DELAY);
  };
  onCleanup(() => {
    disposed = true;
    clearTimeout(timer.current);
    anchor.current = null;
  });
  createEffect(
    createMemo(() => [tip(), model()?.element] as const, {
      equals: shallow,
    }),
    ([_current, el]) => {
      if (el && !el.isConnected) {
        close();
        return;
      }
      const popup = panel.current;
      if (!_current || !popup || !el) return;
      if (!popup.matches(":popover-open")) popup.showPopover();
      const box = el.getBoundingClientRect();
      const { width, height } = popup.getBoundingClientRect();
      let side: TooltipSide | "left" = _current.side;
      let left = box.left + box.width / 2 - width / 2;
      let top: number;
      if (side === "right") {
        left = box.right + GAP;
        top = box.top + box.height / 2 - height / 2;
        if (left + width > innerWidth - GAP) {
          left = box.left - width - GAP;
          side = "left";
        }
      } else if (side === "top") {
        top = box.top - height - GAP;
        if (top < GAP) [top, side] = [box.bottom + GAP, "bottom"];
      } else {
        top = box.bottom + GAP;
        if (top + height > innerHeight - GAP)
          [top, side] = [box.top - height - GAP, "top"];
      }
      popup.style.left = `${Math.max(GAP, Math.min(left, innerWidth - width - GAP))}px`;
      popup.style.top = `${Math.max(GAP, Math.min(top, innerHeight - height - GAP))}px`;
      popup.dataset.side = side;
      const described = el.getAttribute("aria-describedby");
      el.setAttribute("aria-describedby", id);
      const dismiss = (event: KeyboardEvent) => {
        if (event.key === "Escape") close();
      };
      // Only scrolling that moves the anchor closes it (not a streaming chat).
      const scroll = (event: Event) => {
        if (event.target instanceof Node && event.target.contains(el)) close();
      };
      // A tool can collapse under a stationary pointer without a leave event.
      const visibility = new IntersectionObserver(([entry]) => {
        if (anchor.current === el && entry && !entry.isIntersecting) close();
      });
      visibility.observe(el);
      // An anchor removed before its first intersection check may never be reported.
      const removal = new MutationObserver(() => {
        if (anchor.current === el && !el.isConnected) close();
      });
      removal.observe(document.body, {
        childList: true,
        subtree: true,
      });
      document.addEventListener("keydown", dismiss);
      document.addEventListener("scroll", scroll, true);
      window.addEventListener("resize", close);
      return () => {
        visibility.disconnect();
        removal.disconnect();
        if (el.getAttribute("aria-describedby") === id) {
          if (described === null) el.removeAttribute("aria-describedby");
          else el.setAttribute("aria-describedby", described);
        }
        document.removeEventListener("keydown", dismiss);
        document.removeEventListener("scroll", scroll, true);
        window.removeEventListener("resize", close);
        if (!anchor.current && popup.matches(":popover-open"))
          popup.hidePopover();
      };
    },
  );
  const api = createMemo(() => ({
    schedule,
    close,
    leave,
  }));
  const withAction = (content: TipContent): TipContent => {
    const action = content.action;
    return action
      ? {
          ...content,
          action: {
            ...action,
            run: () => {
              const run = action.run;
              close();
              run();
            },
          },
        }
      : content;
  };
  return (
    <TooltipContext value={() => api()}>
      {_props3.children}
      <Show when={tip()}>
        {(currentTip) => (
          <div
            ref={(_element) => (panel.current = _element)}
            id={id}
            // A tooltip may not hold controls; a hoverable one is a plain group.
            role={currentTip().action ? "group" : "tooltip"}
            popover="manual"
            class={`${tooltipClass(currentTip().tier)} ui-tooltip-follow`}
            data-interactive={currentTip().action ? "" : undefined}
            onPointerEnter={() => clearTimeout(timer.current)}
            onPointerLeave={currentTip().action ? leave : undefined}
          >
            <For
              each={[
                {
                  key: currentTip().shown,
                },
              ]}
              keyed={(_identity) => _identity.key}
            >
              {() => (
                <div class="tooltip-content ui-tooltip-swap">
                  <TooltipBody content={withAction(currentTip())} />
                </div>
              )}
            </For>
          </div>
        )}
      </Show>
    </TooltipContext>
  );
}

/** Full path of a project/folder, so same-named ones can be told apart. Nothing shows without a path. */
export function usePathTooltip(side: TooltipSide = "bottom") {
  const tooltip = useTooltip();
  return (path: () => string | undefined) =>
    tooltip(() => {
      const fullPath = path();
      return fullPath
        ? { tier: "detail", label: "", code: fullPath, side }
        : undefined;
    });
}

/**
 * Returns a props builder for anchors. Pass a function to compute content
 * lazily at hover time (e.g. relative dates). Outside a `TooltipLayer` it is a
 * no-op, so components still render standalone.
 */
export function useTooltip() {
  const layer = useContext(TooltipContext);
  return (source: Source) =>
    layer()
      ? {
          "data-tooltip-anchor": attributeValue(""),
          onPointerEnter: (
            event: PointerEvent & {
              currentTarget: HTMLElement;
            },
          ) => layer()?.schedule(event.currentTarget, source),
          onPointerLeave: () => layer()?.leave(),
          onPointerDown: () => layer()?.close(),
          onFocus: (
            event: FocusEvent & {
              currentTarget: HTMLElement;
            },
          ) => {
            if (event.currentTarget.matches(":focus-visible"))
              layer()?.schedule(event.currentTarget, source);
          },
          onBlur: () => layer()?.close(),
        }
      : {};
}
