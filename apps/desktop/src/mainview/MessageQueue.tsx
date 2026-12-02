import CircleHelp from "@lucide/solid/icons/circle-question-mark";
import GripVertical from "@lucide/solid/icons/grip-vertical";
import ListEnd from "@lucide/solid/icons/list-end";
import Paperclip from "@lucide/solid/icons/paperclip";
import PencilLine from "@lucide/solid/icons/pencil-line";
import SendHorizontal from "@lucide/solid/icons/send-horizontal";
import X from "@lucide/solid/icons/x";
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
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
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
export function MessageQueue(props: {
  items: QueueItem[];
  /** Unread or unconfirmed input; neither can safely be withdrawn individually. */
  steering?: { id: string; content: DraftContent; unconfirmed?: boolean }[];
  onEdit: Action;
  onDelete: Action;
  /** Receives the full new order of the queue. */
  onMove?(ids: string[]): unknown;
  onSteer?: Action;
  onCheck?: Action;
}) {
  const steering = createMemo(() => props.steering ?? []);
  const translationDictionary = useTranslationDictionary();
  let root: HTMLElement | null = null;
  let list: HTMLOListElement | null = null;
  const [busy, setBusy] = createSignal<string>();
  const [drag, setDrag] = createSignal<{ id: string; over?: number }>();
  const arrivalEntries = createMemo(() => [...steering(), ...props.items]);
  const arrival = usePendingArrival(arrivalEntries);
  return (
    <Show when={props.items.length > 0 || steering().length > 0}>
      {(_visible) => {
        let alive = true;
        onSettled(() => () => {
          alive = false;
        });
        // A started head cannot be passed; everything after it can move.
        const first = createMemo(() =>
          props.items.findIndex((item) => !item.locked),
        );
        async function act(id: string, action: Action, refocus = false) {
          setBusy(id);
          try {
            await action(id);
            if (refocus && alive) root?.focus();
          } catch (error) {
            showError(error);
          } finally {
            setBusy(undefined);
          }
        }
        function move(id: string, to: number) {
          const from = props.items.findIndex((item) => item.id === id);
          const action = props.onMove;
          if (!action || from < 0 || first() < 0 || to < first() || to === from)
            return;
          const ids = props.items.map((item) => item.id);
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
          if (!step || to < first() || to >= props.items.length) return;
          event.preventDefault();
          move(id, to);
          // Focus follows the moved row once it re-renders.
          requestAnimationFrame(() =>
            list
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
                  aria-label={`${translationDictionary().Attachments}: ${count}`}
                >
                  <Paperclip size={12} aria-hidden="true" />
                </span>
              )}
            </>
          );
        };
        return (
          <section
            ref={(_element) => (root = _element)}
            class="message-queue"
            data-ui-surface="card"
            aria-label={translationDictionary()["Waiting messages"]}
            tabindex={-1}
          >
            <ol ref={(_element2) => (list = _element2)}>
              <For each={steering()} keyed={({ id }) => id}>
                {(item, index) => {
                  const text = createMemo(() => preview(item().content));
                  const Icon = createMemo(() =>
                    item().unconfirmed ? CircleHelp : SendHorizontal,
                  );
                  return (
                    <li class="message-queue-steer">
                      {index() > 0 && <Divider class="message-queue-divider" />}
                      <div
                        class="message-queue-row-content"
                        ref={arrival(item().id, item().content)}
                      >
                        <span class="message-queue-handle">
                          <Dynamic
                            component={Icon()}
                            size={13}
                            class="message-queue-mode"
                            role="img"
                            aria-label={
                              item().unconfirmed
                                ? translationDictionary()["Send unconfirmed"]
                                : translationDictionary()["Steering pending"]
                            }
                          />
                        </span>
                        <p aria-description={text()}>
                          {text() || translationDictionary().Message}
                        </p>
                        {attachments(item().content)}
                        {item().unconfirmed && (
                          <button
                            type="button"
                            class="message-queue-action message-queue-check"
                            aria-label={
                              translationDictionary()["Check send status"]
                            }
                            aria-description={
                              translationDictionary().sendUnconfirmed
                            }
                            disabled={busy() === item().id}
                            onClick={() =>
                              props.onCheck &&
                              void act(item().id, props.onCheck)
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

              <For each={props.items} keyed={({ id }) => id}>
                {(item, index) => {
                  const text = createMemo(() => preview(item().content));
                  const movable = createMemo(
                    () =>
                      !!props.onMove &&
                      !item().locked &&
                      props.items.length - first() > 1,
                  );
                  const drop = createMemo(() => {
                    const current = drag();
                    return current &&
                      current.id !== item().id &&
                      current.over === index()
                      ? index() >
                        props.items.findIndex((item) => item.id === current.id)
                        ? "after"
                        : "before"
                      : undefined;
                  });
                  return (
                    <li
                      aria-busy={attributeValue(
                        busy() === item().id || undefined,
                      )}
                      data-group-start={attributeValue(
                        (index() === 0 && steering().length > 0) || undefined,
                      )}
                      data-dragging={attributeValue(
                        drag()?.id === item().id || undefined,
                      )}
                      data-drop={drop()}
                      draggable={attributeValue(movable())}
                      onDragStart={(event) => {
                        if (!event.dataTransfer) return;
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", text());
                        setDrag({ id: item().id });
                      }}
                      onDragOver={(event) => {
                        const current = drag();
                        if (!current || index() < first()) return;
                        event.preventDefault();
                        if (event.dataTransfer)
                          event.dataTransfer.dropEffect = "move";
                        if (current.over !== index())
                          setDrag({
                            ...current,
                            over: index(),
                          });
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        const current = drag();
                        if (current) move(current.id, index());
                        setDrag(undefined);
                      }}
                      onDragEnd={() => setDrag(undefined)}
                    >
                      {(index() > 0 || steering().length > 0) && (
                        <Divider
                          class="message-queue-divider"
                          dashed={index() === 0}
                        />
                      )}
                      <div
                        class="message-queue-row-content"
                        ref={arrival(item().id, item().content)}
                      >
                        <span class="message-queue-handle">
                          {item().locked ? (
                            <Spinner
                              size={14}
                              label={translationDictionary()["Already sending"]}
                            />
                          ) : movable() ? (
                            // The timing icon turns into the grip on hover/focus, in place.
                            <button
                              type="button"
                              class="message-queue-grip"
                              aria-label={`${index() + 1}. ${translationDictionary()["Reorder queued message"]}`}
                              disabled={!!busy()}
                              onKeyDown={(event) =>
                                keyMove(event, index(), item().id)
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
                              aria-label={
                                translationDictionary()["Send after response"]
                              }
                            />
                          )}
                        </span>
                        <p aria-description={text()}>
                          {text() || translationDictionary().Message}
                        </p>
                        {attachments(item().content)}
                        <div class="message-queue-actions">
                          {props.onSteer && (
                            <button
                              type="button"
                              class="message-queue-action"
                              aria-label={
                                translationDictionary()[
                                  "Steer with queued message"
                                ]
                              }
                              disabled={!!busy() || item().locked}
                              onClick={() => {
                                const action = props.onSteer;
                                if (action) void act(item().id, action, true);
                              }}
                            >
                              <SendHorizontal size={14} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            class="message-queue-action"
                            aria-label={
                              translationDictionary()["Edit queued message"]
                            }
                            disabled={!!busy()}
                            onClick={() => void act(item().id, props.onEdit)}
                          >
                            <PencilLine size={14} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            class="message-queue-action"
                            aria-label={
                              translationDictionary()["Delete queued message"]
                            }
                            disabled={!!busy()}
                            onClick={() =>
                              void act(item().id, props.onDelete, true)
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
            </ol>
          </section>
        );
      }}
    </Show>
  );
}
