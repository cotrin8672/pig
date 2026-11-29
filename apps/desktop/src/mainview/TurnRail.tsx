import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { TranscriptRecord } from "../shared/transcript";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { Split } from "./lucide";
import { forkChat } from "./rpc";
import { showError, useStore } from "./store";
import { collectTurns, type Turn } from "./turn-rail-model";
import "./turn-rail.css";

/** Marks the edges that still have ticks beyond them (fade mask). */
function markEdges(ticks: HTMLElement) {
  const { scrollTop, clientHeight, scrollHeight } = ticks;
  ticks.toggleAttribute("data-more-top", scrollTop > 1);
  ticks.toggleAttribute(
    "data-more-bottom",
    scrollTop + clientHeight < scrollHeight - 1,
  );
}

/**
 * Dock-style swell: ticks lengthen by their distance to `y` (px from the
 * top of the scrolled tick list). Written to style directly so pointer moves skip rendering.
 * `y` undefined resets every tick.
 */
function swell(ticks: Element | null, y?: number) {
  if (!(ticks instanceof HTMLElement)) return;
  const children = Array.from(ticks.children).filter(
    (tick): tick is HTMLElement => tick instanceof HTMLElement,
  );
  if (y === undefined) {
    for (const tick of children) tick.style.removeProperty("--swell");
    return;
  }
  const first = children[0];
  if (!first) return;
  const height = first.offsetHeight;
  const start = first.offsetTop + height / 2;
  const values = children.map((_, index) => {
    const distance = (start + index * height - y) / 16;
    return Math.exp(-distance * distance).toFixed(3);
  });
  children.forEach((tick, i) => {
    if (tick.style.getPropertyValue("--swell") !== values[i])
      tick.style.setProperty("--swell", values[i]);
  });
}

/**
 * Turn index on the right edge of the chat. Hover/focus previews a turn,
 * click jumps there (the search palette's `jump`), and the card's branch
 * button resumes a new chat right after that turn's response.
 */
export function TurnRail(_props: {
  sessionId: string;
  records: readonly TranscriptRecord[];
  thread: {
    current: HTMLElement | null;
  };
}) {
  const translationDictionary = useTranslationDictionary();
  const turns = createMemo(() => collectTurns(_props.records));
  const hasRail = createMemo(() => turns().length >= 2);
  const [branching, setBranching] = createSignal(false);
  const [active, setActive] = createSignal(0);
  const [open, setOpen] = createSignal<{
    index: number;
    top: number;
  }>();
  const [selecting, setSelecting] = createSignal(false);
  const ticksRef = {
    current: null,
  } as {
    current: HTMLDivElement | null;
  };
  const cardRef = {
    current: null,
  } as {
    current: HTMLDivElement | null;
  };
  const previewTick = {
    current: null,
  } as {
    current: HTMLElement | null;
  };
  const pointer = {
    current: undefined,
  } as {
    current: number | "card" | undefined;
  };
  const [tickElement, setTickElement] = createSignal<HTMLDivElement | null>(
    null,
  );
  const preview = createMemo(() => {
    const position = open();
    if (selecting() || !position || !hasRail()) return undefined;
    const turn = turns()[position.index];
    return turn ? { ...position, turn } : undefined;
  });
  const previewVisible = createMemo(() => preview() !== undefined);
  const close = () => {
    pointer.current = undefined;
    swell(ticksRef.current);
    previewTick.current?.removeAttribute("data-open");
    previewTick.current = null;
    setOpen(undefined);
  };
  const openTick = (tick: HTMLElement, y: number) => {
    if (selecting()) return;
    const nav = tick.closest(".turn-rail");
    if (!nav) return;
    const box = tick.getBoundingClientRect();
    const index = Number(tick.dataset.index);
    const top = box.top - nav.getBoundingClientRect().top + box.height / 2;
    // Commit geometry and accent together, before rendering the card.
    swell(tick.parentElement, y);
    if (previewTick.current !== tick) {
      previewTick.current?.removeAttribute("data-open");
      tick.setAttribute("data-open", "");
      previewTick.current = tick;
    }
    setOpen((old) =>
      old?.index === index && old.top === top
        ? old
        : {
            index,
            top,
          },
    );
  };
  const follow = () => {
    const ticks = ticksRef.current;
    if (!ticks) return;
    markEdges(ticks);
    const first = ticks.firstElementChild;
    if (
      typeof pointer.current !== "number" ||
      !(first instanceof HTMLElement) ||
      !first.offsetHeight
    )
      return;
    const y =
      ticks.scrollTop +
      Math.max(
        0,
        Math.min(
          ticks.clientHeight - 1,
          pointer.current - ticks.getBoundingClientRect().top,
        ),
      );
    const tick = ticks.children[Math.floor(y / first.offsetHeight)];
    if (tick instanceof HTMLElement) openTick(tick, y);
  };
  createEffect(
    createMemo(() => [_props.thread, tickElement()] as const, {
      equals: shallow,
    }),
    ([thread, ticks]) => {
      const element = thread.current;
      if (!element || !ticks) {
        setSelecting(false);
        close();
        return;
      }
      const listeners = new AbortController();
      const options = {
        capture: true,
        signal: listeners.signal,
      };
      let dragging = false;
      let hidden: boolean | undefined;
      const sync = () => {
        const selection = document.getSelection();
        const next =
          dragging ||
          (!!selection &&
            selection.rangeCount > 0 &&
            !selection.isCollapsed &&
            selection.getRangeAt(0).intersectsNode(element));
        if (next === hidden) return;
        hidden = next;
        setSelecting(next);
        if (next) close();
      };
      const down = (event: PointerEvent) => {
        if (event.isPrimary && event.button === 0) {
          dragging = true;
          sync();
        }
      };
      const up = () => {
        dragging = false;
        sync();
      };
      element.addEventListener("pointerdown", down, options);
      document.addEventListener("pointerup", up, options);
      document.addEventListener("pointercancel", up, options);
      document.addEventListener("selectionchange", sync, options);
      window.addEventListener("blur", up, options);
      sync();
      return () => {
        listeners.abort();
        setSelecting(false);
        close();
      };
    },
  );
  createEffect(
    createMemo(() => [previewVisible(), tickElement()] as const, {
      equals: shallow,
    }),
    ([visible, ticks]) => {
      if (!visible || !ticks) return;
      // Pointer and wheel share the retention zone without capturing text clicks.
      const zone = (event: MouseEvent) => {
        if (
          event.target instanceof Element &&
          event.target.closest(".turn-rail-card") ===
            cardRef.current?.firstElementChild
        ) {
          return cardRef.current;
        }
        for (const element of [ticksRef.current, cardRef.current]) {
          if (!element) continue;
          const r = element.getBoundingClientRect();
          if (
            event.clientX >= r.left - 24 &&
            event.clientX <= r.right + 24 &&
            event.clientY >= r.top - 24 &&
            event.clientY <= r.bottom + 24
          ) {
            return element;
          }
        }
        return null;
      };
      const track = (event: PointerEvent) => {
        if (pointer.current === undefined) return;
        const element = zone(event);
        if (!element) return close();
        if (element !== ticksRef.current) {
          pointer.current = "card";
          return;
        }
        if (event.target instanceof Node && element.contains(event.target))
          return;
        pointer.current = event.clientY;
        follow();
      };
      const wheel = (event: WheelEvent) => {
        const ticks = ticksRef.current;
        if (
          !ticks ||
          selecting() ||
          !event.deltaY ||
          event.ctrlKey ||
          event.defaultPrevented ||
          !event.cancelable ||
          !zone(event)
        )
          return;
        if (event.target instanceof Node && ticks.contains(event.target))
          return; // native scrolling
        event.preventDefault(); // also at either end: don't scroll the chat
        const unit =
          event.deltaMode === 1
            ? (ticks.firstElementChild?.clientHeight ?? 10)
            : event.deltaMode === 2
              ? ticks.clientHeight
              : 1;
        pointer.current = event.clientY;
        ticks.scrollTop += event.deltaY * unit;
        follow();
      };
      document.addEventListener("pointermove", track, true);
      document.addEventListener("wheel", wheel, {
        capture: true,
        passive: false,
      });
      document.documentElement.addEventListener("pointerleave", close);
      window.addEventListener("blur", close);
      return () => {
        document.removeEventListener("pointermove", track, true);
        document.removeEventListener("wheel", wheel, true);
        document.documentElement.removeEventListener("pointerleave", close);
        window.removeEventListener("blur", close);
      };
    },
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: Re-measure when the tick list changes.
  createEffect(
    createMemo(() => [turns(), tickElement()] as const, {
      equals: shallow,
    }),
    ([, element]) => {
      if (!element) return;
      if (previewTick.current && !element.contains(previewTick.current))
        close();
      const measure = () => markEdges(element);
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    },
  );
  // While idle, keep the reading position inside the window.
  createEffect(
    createMemo(() => [active(), tickElement(), selecting()] as const, {
      equals: shallow,
    }),
    ([index, ticks, blocked]) => {
      const tick = ticks?.children[index];
      if (
        blocked ||
        !ticks ||
        !(tick instanceof HTMLElement) ||
        pointer.current !== undefined
      )
        return;
      ticks.scrollTo({
        top: tick.offsetTop - (ticks.clientHeight - tick.offsetHeight) / 2,
        behavior: "smooth",
      });
    },
  );

  // shortcut: only rendered rows can mark the reading position; use virtual item offsets if unmounted turns need to be marked.
  createEffect(
    createMemo(() => [_props.thread, turns(), tickElement()] as const, {
      equals: shallow,
    }),
    ([thread, entries, ticks]) => {
      const element = thread.current;
      if (!element || !ticks || entries.length < 2) return;
      const indices = new Map(entries.map((turn, index) => [turn.id, index]));
      const update = () => {
        const line =
          element.getBoundingClientRect().top + element.clientHeight / 3;
        let current = 0;
        for (const row of element.querySelectorAll<HTMLElement>(
          "[data-record-id]",
        )) {
          const index = indices.get(row.dataset.recordId ?? "");
          if (
            index !== undefined &&
            index > current &&
            row.getBoundingClientRect().top <= line
          )
            current = index;
        }
        setActive(current);
      };
      update();
      element.addEventListener("scroll", update, {
        passive: true,
      });
      const observer = new ResizeObserver(update);
      observer.observe(element);
      if (element.firstElementChild)
        observer.observe(element.firstElementChild);
      return () => {
        observer.disconnect();
        element.removeEventListener("scroll", update);
      };
    },
  );
  return (
    <Show when={hasRail()}>
      {(_visible) => {
        let ownedTicks: HTMLDivElement | null = null;
        onCleanup(() => {
          if (ownedTicks && ticksRef.current === ownedTicks) {
            close();
            ticksRef.current = null;
          }
          setTickElement((current) =>
            current === ownedTicks ? null : current,
          );
        });
        const jump = (turn: Turn) => {
          if (turn.entryId)
            useStore.setState({
              jump: {
                sessionId: _props.sessionId,
                entryId: turn.entryId,
                nonce: Date.now(),
              },
            });
        };
        const branch = (entryId: string) => {
          if (branching()) return;
          setBranching(true);
          void forkChat(_props.sessionId, entryId)
            .catch(showError)
            .finally(() => setBranching(false));
        };
        return (
          <nav
            class="turn-rail"
            data-preview={attributeValue(previewVisible() || undefined)}
            data-selecting={attributeValue(selecting() || undefined)}
            aria-label={attributeValue(
              translationDictionary()["Conversation turns"],
            )}
            onBlur={(event) => {
              const target = event.relatedTarget;
              if (
                !(target instanceof Node) ||
                !event.currentTarget.contains(target)
              )
                close();
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") close();
            }}
          >
            <div
              ref={(element) => {
                ownedTicks = element;
                ticksRef.current = element;
                setTickElement(element);
              }}
              class="turn-rail-ticks"
              onPointerMove={(event) => {
                if (selecting()) return;
                pointer.current = event.clientY;
                follow();
              }}
              onScroll={follow}
            >
              {
                <For each={turns()} keyed={(turn) => turn.id}>
                  {(_item, _index) => {
                    const focus = (event: { currentTarget: HTMLElement }) => {
                      if (selecting()) return;
                      const tick = event.currentTarget;
                      tick.scrollIntoView({
                        block: "nearest",
                      });
                      openTick(tick, tick.offsetTop + tick.offsetHeight / 2);
                    };
                    return (
                      <button
                        type="button"
                        class="turn-rail-tick"
                        data-index={attributeValue(_index())}
                        style={{
                          "--i": _index(),
                        }}
                        data-active={attributeValue(
                          _index() === active() || undefined,
                        )}
                        aria-current={attributeValue(
                          _index() === active() ? "location" : undefined,
                        )}
                        aria-label={attributeValue(
                          _item().title || translationDictionary().Image,
                        )}
                        onFocus={focus}
                        onClick={() => jump(_item())}
                      />
                    );
                  }}
                </For>
              }
            </div>
            <Show when={preview()}>
              {(shown) => {
                let ownedCard: HTMLDivElement | null = null;
                onCleanup(() => {
                  if (cardRef.current === ownedCard) cardRef.current = null;
                });
                return (
                  <div
                    ref={(element) => {
                      ownedCard = element;
                      cardRef.current = element;
                    }}
                    class="turn-rail-card-anchor"
                    style={{
                      top: `${shown().top}px`,
                    }}
                  >
                    <div class="turn-rail-card ui-tooltip" data-side="left">
                      <For each={[shown().turn]} keyed={(turn) => turn.id}>
                        {(turn) => (
                          <div class="ui-tooltip-swap">
                            <div class="turn-rail-card-head">
                              <button
                                type="button"
                                class="turn-rail-card-title"
                                onClick={() => jump(turn())}
                              >
                                {turn().title || translationDictionary().Image}
                              </button>
                              <button
                                type="button"
                                class="turn-rail-branch"
                                aria-label={attributeValue(
                                  translationDictionary()[
                                    "Branch into new chat"
                                  ],
                                )}
                                disabled={!turn().branchEntryId || branching()}
                                onClick={() => {
                                  const entryId = turn().branchEntryId;
                                  if (entryId) branch(entryId);
                                }}
                              >
                                <Split size={14} aria-hidden="true" />
                              </button>
                            </div>
                            {turn().preview && (
                              <p class="turn-rail-card-preview">
                                {turn().preview}
                              </p>
                            )}
                            <span class="turn-rail-card-meta">
                              {shown().index + 1} / {turns().length}
                            </span>
                          </div>
                        )}
                      </For>
                    </div>
                  </div>
                );
              }}
            </Show>
          </nav>
        );
      }}
    </Show>
  );
}
