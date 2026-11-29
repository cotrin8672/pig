import { Dynamic } from "@solidjs/web";
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  For,
  onSettled,
  Show,
} from "solid-js";
import { unfoldPastes } from "../shared/paste";
import type { DraftContent } from "../shared/runtime-contract";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import {
  CircleHelp,
  GripVertical,
  ListEnd,
  Paperclip,
  PencilLine,
  SendHorizontal,
  X,
} from "./lucide";
import { Divider } from "./primitives/Divider";
import { Spinner } from "./primitives/Spinner";
import { showError } from "./store";
import "./message-queue-arrival.css";
type QueueItem = {
  id: string;
  content: DraftContent;
  /** SDK input has started: it can no longer be moved or sent early. */
  locked?: boolean;
};
type Action = (id: string) => unknown;
const preview = (content: DraftContent) =>
  unfoldPastes(content.text, content.pastes);
const attachmentCount = (content: DraftContent) =>
  content.images.length +
  (content.files?.length ?? 0) +
  (content.annotations?.length ?? 0);

// A pending draft can move between the bubble and the two tray sections.
// Weak ownership keeps presentation state out of the send controller and history.
const presented = new WeakMap<DraftContent, Set<string>>();
export function usePendingArrival(
  entries: Accessor<readonly { id: string; content: DraftContent }[]>,
  ready: Accessor<boolean> = () => true,
) {
  let previous: ReadonlySet<string> | undefined;
  const candidates = new Set<HTMLElement>(),
    active = new Map<Animation, () => void>();
  const mark = (id: string, content: DraftContent) => {
    const ids = presented.get(content) ?? new Set<string>();
    ids.add(id);
    presented.set(content, ids);
  };
  createEffect(
    () => ({ entries: entries(), ready: ready() }),
    (state) => {
      if (state.ready && candidates.size) {
        const motion = matchMedia("(prefers-reduced-motion: reduce)");
        if (!motion.matches)
          for (const node of candidates) {
            if (!node.isConnected) continue;
            const animation = node.animate(
              [
                { opacity: 0, transform: "translateY(8px)" },
                { opacity: 1, transform: "translateY(0)" },
              ],
              { duration: 200, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
            );
            const release = () => {
              motion.removeEventListener("change", stop);
              active.delete(animation);
            };
            const stop = () => {
              animation.cancel();
              release();
            };
            active.set(animation, stop);
            motion.addEventListener("change", stop, { once: true });
            void animation.finished.then(release, release);
          }
      }
      candidates.clear();
      previous = state.ready
        ? new Set(state.entries.map((entry) => entry.id))
        : undefined;
      for (const entry of state.entries) mark(entry.id, entry.content);
    },
  );
  onSettled(() => () => {
    for (const stop of [...active.values()]) stop();
    candidates.clear();
  });
  return (id: string, content: DraftContent) => (node: HTMLElement | null) => {
    if (!node) return;
    const fresh =
      !presented.get(content)?.has(id) &&
      previous !== undefined &&
      !previous.has(id);
    mark(id, content);
    if (fresh) candidates.add(node);
  };
}

/**
 * Everything still waiting to reach the agent, in one compact tray on the
 * composer: steering (read at the next step boundary) first, then follow-ups
 * (sent after the response). Same one-line row for both; the leading icon tells
 * the timing. Waiting input stays beside the editor, not in the conversation.
 */
export function MessageQueue(_props: {
  items: QueueItem[];
  /** Unread or unconfirmed input; neither can safely be withdrawn individually. */
  steering?: {
    id: string;
    content: DraftContent;
    unconfirmed?: boolean;
  }[];
  onEdit: Action;
  onDelete: Action;
  /** Receives the full new order of the queue. */
  onMove?(ids: string[]): unknown;
  onSteer?: Action;
  onCheck?: Action;
}) {
  const steering = createMemo(() => _props.steering ?? []);
  const translationDictionary = useTranslationDictionary();
  const root = {
    current: null,
  } as {
    current: HTMLElement | null;
  };
  const list = {
    current: null,
  } as {
    current: HTMLOListElement | null;
  };
  const [busy, setBusy] = createSignal<string>();
  const [drag, setDrag] = createSignal<{
    id: string;
    over?: number;
  }>();
  const arrivalEntries = createMemo(() => [...steering(), ..._props.items]);
  const arrival = usePendingArrival(arrivalEntries);
  return (
    <Show when={_props.items.length > 0 || steering().length > 0}>
      {(_visible) => {
        let alive = true;
        onSettled(() => () => {
          alive = false;
        });
        // A started head cannot be passed; everything after it can move.
        const first = createMemo(() =>
          _props.items.findIndex((item) => !item.locked),
        );
        async function act(id: string, action: Action, refocus = false) {
          setBusy(id);
          try {
            await action(id);
            if (refocus && alive) root.current?.focus();
          } catch (error) {
            showError(error);
          } finally {
            setBusy(undefined);
          }
        }
        function move(id: string, to: number) {
          const from = _props.items.findIndex((item) => item.id === id);
          const action = _props.onMove;
          if (!action || from < 0 || first() < 0 || to < first() || to === from)
            return;
          const ids = _props.items.map((item) => item.id);
          ids.splice(to, 0, ...ids.splice(from, 1));
          void Promise.resolve()
            .then(() => action(ids))
            .catch(showError);
        }
        function keyMove(event: KeyboardEvent, index: number, id: string) {
          if (!event.altKey) return;
          const step =
            event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
          const to = index + step;
          if (!step || to < first() || to >= _props.items.length) return;
          event.preventDefault();
          move(id, to);
          // Focus follows the moved row once it re-renders.
          requestAnimationFrame(() =>
            list.current
              ?.querySelectorAll<HTMLElement>(".message-queue-grip")
              [to - first()]?.focus(),
          );
        }
        const attachments = (content: DraftContent) => {
          const count = attachmentCount(content);
          return (
            <>
              {count > 0 && (
                <span
                  class="message-queue-attachments"
                  role="img"
                  aria-label={attributeValue(
                    `${translationDictionary().Attachments}: ${count}`,
                  )}
                >
                  <Paperclip size={12} aria-hidden="true" />
                </span>
              )}
            </>
          );
        };
        return (
          <section
            ref={(_element) => (root.current = _element)}
            class="message-queue"
            data-ui-surface="card"
            aria-label={attributeValue(
              translationDictionary()["Waiting messages"],
            )}
            tabindex={-1}
          >
            <ol ref={(_element2) => (list.current = _element2)}>
              {
                <For
                  each={steering()}
                  keyed={({ id, content, unconfirmed }) => id}
                >
                  {(_item, _index) => {
                    const text = createMemo(() => preview(_item().content));
                    const Icon = createMemo(() =>
                      _item().unconfirmed ? CircleHelp : SendHorizontal,
                    );
                    return (
                      <li class="message-queue-steer">
                        {_index() > 0 && (
                          <Divider class="message-queue-divider" />
                        )}
                        <div
                          class="message-queue-row-content"
                          ref={arrival(_item().id, _item().content)}
                        >
                          <span class="message-queue-handle">
                            <Dynamic
                              component={Icon()}
                              size={13}
                              class="message-queue-mode"
                              role="img"
                              aria-label={attributeValue(
                                _item().unconfirmed
                                  ? translationDictionary()["Send unconfirmed"]
                                  : translationDictionary()["Steering pending"],
                              )}
                            />
                          </span>
                          <p aria-description={attributeValue(text())}>
                            {text() || translationDictionary().Message}
                          </p>
                          {attachments(_item().content)}
                          {_item().unconfirmed && (
                            <button
                              type="button"
                              class="message-queue-action message-queue-check"
                              aria-label={attributeValue(
                                translationDictionary()["Check send status"],
                              )}
                              aria-description={attributeValue(
                                translationDictionary().sendUnconfirmed,
                              )}
                              disabled={busy() === _item().id}
                              onClick={() =>
                                _props.onCheck &&
                                void act(_item().id, _props.onCheck)
                              }
                            >
                              {translationDictionary()["Send unconfirmed"]}
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  }}
                </For>
              }
              {
                <For
                  each={_props.items}
                  keyed={({ id, content, locked }) => id}
                >
                  {(_item2, _index2) => {
                    const text = createMemo(() => preview(_item2().content));
                    const movable = createMemo(
                      () =>
                        !!_props.onMove &&
                        !_item2().locked &&
                        _props.items.length - first() > 1,
                    );
                    const drop = createMemo(() => {
                      const current = drag();
                      return current &&
                        current.id !== _item2().id &&
                        current.over === _index2()
                        ? _index2() >
                          _props.items.findIndex(
                            (item) => item.id === current.id,
                          )
                          ? "after"
                          : "before"
                        : undefined;
                    });
                    return (
                      <li
                        aria-busy={attributeValue(
                          busy() === _item2().id || undefined,
                        )}
                        data-group-start={attributeValue(
                          (_index2() === 0 && steering().length > 0) ||
                            undefined,
                        )}
                        data-dragging={attributeValue(
                          drag()?.id === _item2().id || undefined,
                        )}
                        data-drop={drop()}
                        draggable={attributeValue(movable())}
                        onDragStart={(event) => {
                          if (!event.dataTransfer) return;
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", text());
                          setDrag({
                            id: _item2().id,
                          });
                        }}
                        onDragOver={(event) => {
                          const current = drag();
                          if (!current || _index2() < first()) return;
                          event.preventDefault();
                          if (event.dataTransfer)
                            event.dataTransfer.dropEffect = "move";
                          if (current.over !== _index2())
                            setDrag({
                              ...current,
                              over: _index2(),
                            });
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          const current = drag();
                          if (current) move(current.id, _index2());
                          setDrag(undefined);
                        }}
                        onDragEnd={() => setDrag(undefined)}
                      >
                        {(_index2() > 0 || steering().length > 0) && (
                          <Divider
                            class="message-queue-divider"
                            dashed={_index2() === 0}
                          />
                        )}
                        <div
                          class="message-queue-row-content"
                          ref={arrival(_item2().id, _item2().content)}
                        >
                          <span class="message-queue-handle">
                            {_item2().locked ? (
                              <Spinner
                                size={14}
                                label={
                                  translationDictionary()["Already sending"]
                                }
                              />
                            ) : movable() ? (
                              // The timing icon turns into the grip on hover/focus, in place.
                              <button
                                type="button"
                                class="message-queue-grip"
                                aria-label={attributeValue(
                                  `${_index2() + 1}. ${translationDictionary()["Reorder queued message"]}`,
                                )}
                                disabled={!!busy()}
                                onKeyDown={(event) =>
                                  keyMove(event, _index2(), _item2().id)
                                }
                              >
                                <ListEnd
                                  size={13}
                                  class="message-queue-grip-idle"
                                  aria-hidden="true"
                                />
                                <GripVertical
                                  size={14}
                                  class="message-queue-grip-active"
                                  aria-hidden="true"
                                />
                              </button>
                            ) : (
                              <ListEnd
                                size={13}
                                class="message-queue-mode"
                                role="img"
                                aria-label={attributeValue(
                                  translationDictionary()[
                                    "Send after response"
                                  ],
                                )}
                              />
                            )}
                          </span>
                          <p aria-description={attributeValue(text())}>
                            {text() || translationDictionary().Message}
                          </p>
                          {attachments(_item2().content)}
                          <div class="message-queue-actions">
                            {_props.onSteer && (
                              <button
                                type="button"
                                class="message-queue-action"
                                aria-label={attributeValue(
                                  translationDictionary()[
                                    "Steer with queued message"
                                  ],
                                )}
                                disabled={!!busy() || _item2().locked}
                                onClick={() => {
                                  const action = _props.onSteer;
                                  if (action)
                                    void act(_item2().id, action, true);
                                }}
                              >
                                <SendHorizontal size={14} aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              class="message-queue-action"
                              aria-label={attributeValue(
                                translationDictionary()["Edit queued message"],
                              )}
                              disabled={!!busy()}
                              onClick={() =>
                                void act(_item2().id, _props.onEdit)
                              }
                            >
                              <PencilLine size={14} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              class="message-queue-action"
                              aria-label={attributeValue(
                                translationDictionary()[
                                  "Delete queued message"
                                ],
                              )}
                              disabled={!!busy()}
                              onClick={() =>
                                void act(_item2().id, _props.onDelete, true)
                              }
                            >
                              <X size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  }}
                </For>
              }
            </ol>
          </section>
        );
      }}
    </Show>
  );
}
