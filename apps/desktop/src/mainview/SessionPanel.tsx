import { Dynamic, JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  Match,
  Show,
  Switch,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type {
  Action,
  AgentRun,
  BackgroundRun,
  ResourceRef,
  RunRecord,
  RunState,
  ScheduleTiming,
  SessionActionRequest,
  SessionUIState,
  SessionView,
  ViewEnvelope,
} from "../../../../packages/config/src";
import { ComposerCountButton } from "./ComposerCountButton";
import { useComposerTray } from "./ComposerTray";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { IndicatorDot } from "./IndicatorDot";
import { useTranslationDictionary } from "./i18n";
import {
  Bot,
  Check,
  ChevronRight,
  Clock,
  Info,
  ListChecks,
  type LucideIcon,
  Terminal,
  TriangleAlert,
  X,
} from "./lucide";
import { Markdown } from "./MessageContent";
import { TextField } from "./primitives/TextField";
import {
  type DockRun,
  type DockTab,
  dismissDockRun,
  dockOtherViews,
  dockRuns,
  dockTodoSummary,
  dockTodos,
  isActiveRun,
  nextDockExpiry,
  observeDockRuns,
  type RunVisibility,
  visibleDockRuns,
} from "./session-dock-state";
import {
  actionDisabledReason,
  actionRequest,
  envelopeKey,
  timingLabel,
} from "./session-panel-model";
import { isInlineResultVisible } from "./session-read";
import "./session-indicators.css";
import "./session-panel.css";
export interface SessionPanelProps {
  state?: SessionUIState;
  configError?: string;
  onAction: (request: SessionActionRequest) => Promise<void>;
  onActionError?: (error: unknown) => void;
  onReload: () => Promise<void>;
  sessionId?: string;
  /** Opens this section on mount (Storybook previews and SSR tests). */
  initialTab?: DockTab;
}
type ActionContext = {
  state: SessionUIState;
  envelope: ViewEnvelope;
  onAction: SessionPanelProps["onAction"];
  onActionError?: SessionPanelProps["onActionError"];
};
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
function Fact(_props: { label: string; value?: JSX.Element }) {
  return (
    <>
      {_props.value === undefined ||
      _props.value === null ||
      _props.value === "" ? null : (
        <div class="session-fact">
          <dt>{_props.label}</dt>
          <dd>{_props.value}</dd>
        </div>
      )}
    </>
  );
}
/** Resource references are deliberately inert: a file/URL is not permission to read it. */
function Resource(_props2: { resource: ResourceRef }) {
  return (
    <span class="session-resource">
      {_props2.resource.kind}:{" "}
      {_props2.resource.label ? `${_props2.resource.label} · ` : ""}
      {_props2.resource.id}
      {_props2.resource.revision !== undefined
        ? ` · revision ${_props2.resource.revision}`
        : ""}
    </span>
  );
}
function RunStatus(_props3: { state: RunState }) {
  return (
    <span
      class={`session-badge session-state-${_props3.state.outcome ?? _props3.state.phase}`}
    >
      {_props3.state.label ? `${_props3.state.label} · ` : ""}
      {_props3.state.phase}
      {_props3.state.outcome ? ` · ${_props3.state.outcome}` : ""}
    </span>
  );
}
function ActionForm(_props4: { context: ActionContext; action: Action }) {
  const id = createUniqueId();
  const translationDictionary = useTranslationDictionary();
  const [fields, setFields] = createSignal<Record<string, string>>({});
  const [armed, setArmed] = createSignal(false);
  const [pending, setPending] = createSignal(false);
  const pendingRef = {
    current: false,
  };
  const [error, setError] = createSignal<string>();
  const reason = createMemo(() =>
    actionDisabledReason(
      _props4.context.state,
      _props4.context.envelope,
      _props4.action,
    ),
  );
  const disabled = createMemo(() => pending() || reason() !== undefined);
  const busy = createMemo(
    () =>
      _props4.context.state.commands.find(
        (command) =>
          command.adapterId === _props4.context.envelope.adapterId &&
          command.id === _props4.action.command,
      )?.busy,
  );
  const explanation = createMemo(() =>
    _props4.action.disabled !== undefined || !busy() ? reason() : undefined,
  );
  async function submit(
    event: SubmitEvent & {
      currentTarget: HTMLFormElement;
    },
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    if (pendingRef.current || disabled()) return;
    setError(undefined);
    if (_props4.action.confirmation !== undefined && !armed()) {
      setArmed(true);
      return;
    }
    pendingRef.current = true;
    setPending(true);
    setArmed(false);
    try {
      await _props4.context.onAction(
        actionRequest(
          _props4.context.state,
          _props4.context.envelope,
          _props4.action,
          fields(),
        ),
      );
    } catch (failure) {
      setError(errorText(failure));
      if (
        !isInlineResultVisible(
          form,
          document.visibilityState === "visible",
          document.hasFocus(),
        )
      )
        _props4.context.onActionError?.(failure);
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }
  return (
    <form
      class="session-action"
      aria-label={attributeValue(_props4.action.label)}
      onSubmit={submit}
    >
      <For each={_props4.action.fields} keyed={(field) => field.name}>
        {(field, index) => {
          const props = {
            get id() {
              return `${id}-${index()}`;
            },
            get name() {
              return field().name;
            },
            get required() {
              return field().required;
            },
            get disabled() {
              return disabled();
            },
            get value() {
              return Object.hasOwn(fields(), field().name)
                ? fields()[field().name]
                : "";
            },
            onInput: (
              event: InputEvent & {
                currentTarget: HTMLInputElement | HTMLTextAreaElement;
              },
            ) => {
              const name = field().name,
                value = event.currentTarget.value;
              setFields((previous) => ({
                ...previous,
                [name]: value,
              }));
              setArmed(false);
            },
          };
          return (
            <div class="session-field">
              <label for={props.id}>
                {field().label}
                {field().required
                  ? ` (${translationDictionary().dockRequired})`
                  : ""}
              </label>
              {field().multiline ? (
                <textarea {...props} rows={3} />
              ) : (
                <TextField {...props} />
              )}
            </div>
          );
        }}
      </For>
      {armed() && (
        <p id={`${id}-confirmation`} class="session-confirmation" role="status">
          {_props4.action.confirmation}
        </p>
      )}
      <div class="session-action-buttons">
        <button
          type="submit"
          disabled={disabled()}
          aria-busy={attributeValue(pending() || busy())}
          aria-describedby={attributeValue(
            explanation() !== undefined
              ? `${id}-reason`
              : armed()
                ? `${id}-confirmation`
                : undefined,
          )}
        >
          {armed()
            ? translationDictionary().dockConfirm(_props4.action.label)
            : _props4.action.label}
        </button>
        {armed() && (
          <button type="button" onClick={() => setArmed(false)}>
            {translationDictionary().dockCancel(_props4.action.label)}
          </button>
        )}
      </div>
      {explanation() !== undefined && (
        <small id={`${id}-reason`}>{explanation()}</small>
      )}
      {error() && (
        <p class="session-error" role="alert">
          {error()}
        </p>
      )}
    </form>
  );
}
function Actions(_props5: { context: ActionContext; actions?: Action[] }) {
  return (
    <>
      {_props5.actions?.length ? (
        <div class="session-actions">
          {
            <For each={_props5.actions} keyed={(action) => action.id}>
              {(_item, _index) => (
                <ActionForm context={_props5.context} action={_item()} />
              )}
            </For>
          }
        </div>
      ) : null}
    </>
  );
}
function ViewContent(props: { view: SessionView; context: ActionContext }) {
  return (
    <Switch>
      <Match when={props.view.kind === "mode" ? props.view : undefined}>
        {(view) => (
          <>
            <dl>
              <Fact label="Axis" value={view().axis} />
              <Fact label="Current value" value={view().value ?? "Unknown"} />
            </dl>
            {view().description && <p>{view().description}</p>}
            <ul class="session-items">
              <For each={view().choices} keyed={(choice) => choice.id}>
                {(choice) => (
                  <li>
                    <span>
                      {choice().label}{" "}
                      <span class="session-muted">({choice().id})</span>
                      {view().value === choice().id && (
                        <span class="session-badge">Current</span>
                      )}
                    </span>
                    <Show when={choice().action}>
                      {(action) => (
                        <Actions context={props.context} actions={[action()]} />
                      )}
                    </Show>
                  </li>
                )}
              </For>
            </ul>
          </>
        )}
      </Match>
      <Match when={props.view.kind === "goal" ? props.view : undefined}>
        {(view) => (
          <>
            <p class="session-objective">{view().objective}</p>
            <RunStatus state={view().state} />
            {view().reason && <p>{view().reason}</p>}
            <dl>
              <For each={view().measures} keyed={false}>
                {(measure) => (
                  <Fact
                    label={measure().label}
                    value={`${measure().value}${measure().limit !== undefined ? ` / ${measure().limit}` : ""} ${measure().unit}`}
                  />
                )}
              </For>
            </dl>
          </>
        )}
      </Match>
      <Match when={props.view.kind === "annotations" ? props.view : undefined}>
        {(view) => (
          <>
            <ul class="session-items">
              <For each={view().threads} keyed={(thread) => thread.id}>
                {(thread) => (
                  <li>
                    <h4>Thread {thread().id}</h4>
                    <span class="session-badge">
                      Thread state: {thread().state}
                    </span>
                    <p>
                      <Resource resource={thread().target.resource} />
                    </p>
                    <dl>
                      <Fact
                        label="Target resolution"
                        value={thread().target.resolution}
                      />
                      <Show when={thread().target.range}>
                        {(range) => {
                          const label = createMemo(() => {
                            const value = range();
                            return `${value.kind} ${value.start}–${value.end} · ${value.kind === "text" ? value.unit : (value.side ?? "side unspecified")}`;
                          });
                          return <Fact label="Target range" value={label()} />;
                        }}
                      </Show>
                    </dl>
                    <Show when={thread().target.quote}>
                      {(quote) => (
                        <blockquote>
                          {quote().prefix && (
                            <span class="session-muted">{quote().prefix}</span>
                          )}
                          <mark>{quote().exact}</mark>
                          {quote().suffix && (
                            <span class="session-muted">{quote().suffix}</span>
                          )}
                        </blockquote>
                      )}
                    </Show>
                    <ol class="session-comments">
                      <For
                        each={thread().comments}
                        keyed={(comment) => comment.id}
                      >
                        {(comment) => (
                          <li>
                            <small>
                              {comment().author ?? "Unknown author"}
                              {comment().createdAt
                                ? ` · ${comment().createdAt}`
                                : ""}
                            </small>
                            <p class="session-text">{comment().body}</p>
                          </li>
                        )}
                      </For>
                    </ol>
                    {!thread().comments.length && (
                      <p class="session-muted">No comments.</p>
                    )}
                    <Actions
                      context={props.context}
                      actions={thread().actions}
                    />
                  </li>
                )}
              </For>
            </ul>
            {!view().threads.length && (
              <p class="session-muted">No annotation threads.</p>
            )}
          </>
        )}
      </Match>
      <Match when={props.view.kind === "document" ? props.view : undefined}>
        {(view) => (
          <>
            <p>
              <span class={`session-badge session-stage-${view().stage}`}>
                {view().stage}
              </span>{" "}
              <Resource resource={view().resource} />
            </p>
            {view().format === "markdown" ? (
              <div class="session-document markdown">
                <Markdown text={view().text} />
              </div>
            ) : (
              <pre class="session-document">{view().text}</pre>
            )}
          </>
        )}
      </Match>
      <Match when={props.view.kind === "status" ? props.view : undefined}>
        {(view) => (
          <p
            class={`session-text session-tone-${view().tone}`}
            role={view().tone === "error" ? "alert" : "status"}
          >
            {view().text}
          </p>
        )}
      </Match>
    </Switch>
  );
}
function ViewCard(_props7: { context: ActionContext }) {
  const _value = createMemo(() => _props7.context.envelope);
  return (
    <section
      class={`session-view-details session-kind-${_value().view.kind}`}
      aria-label={attributeValue(_value().view.title)}
    >
      <h4 class="session-view-title">{_value().view.title}</h4>
      <div class="session-detail-body">
        <ViewContent view={_value().view} context={_props7.context} />
        <For
          each={[
            {
              key: envelopeKey(_props7.context.state, _props7.context.envelope),
            },
          ]}
          keyed={(_identity3) => _identity3.key}
        >
          {() => (
            <Actions
              context={_props7.context}
              actions={_value().view.actions}
            />
          )}
        </For>
      </div>
    </section>
  );
}
function TodoRows(_props8: { context: ActionContext }) {
  const translationDictionary = useTranslationDictionary();
  const todo = createMemo(() => {
    const view = _props8.context.envelope.view;
    return view.kind === "todo" ? view : undefined;
  });
  return (
    <Show when={todo()}>
      {(view) => (
        <section aria-label={attributeValue(view().title)}>
          {view().explanation && (
            <p class="session-list-description">{view().explanation}</p>
          )}
          <ul class="session-todo-list">
            {
              <For each={view().items} keyed={(item) => item.id}>
                {(_item5, _index5) => (
                  <li class={`session-todo-row is-${_item5().state}`}>
                    <span
                      class="session-todo-symbol"
                      role="img"
                      aria-label={attributeValue(
                        translationDictionary().dockState(_item5().state),
                      )}
                    >
                      {_item5().state === "completed" ? (
                        <Check size={13} />
                      ) : _item5().state === "active" ? (
                        "•"
                      ) : _item5().state === "cancelled" ? (
                        "−"
                      ) : _item5().state === "unknown" ? (
                        "?"
                      ) : (
                        ""
                      )}
                    </span>
                    <div class="session-todo-copy">
                      <span
                        aria-description={attributeValue(
                          _item5().description ?? _item5().title,
                        )}
                      >
                        {_item5().title}
                      </span>
                      {_item5().state === "active" && _item5().activeLabel && (
                        <small class="session-todo-active">
                          {_item5().activeLabel}
                        </small>
                      )}
                      <For
                        each={[
                          {
                            key: envelopeKey(
                              _props8.context.state,
                              _props8.context.envelope,
                            ),
                          },
                        ]}
                        keyed={(_identity4) => _identity4.key}
                      >
                        {() => (
                          <Actions
                            context={_props8.context}
                            actions={_item5().actions}
                          />
                        )}
                      </For>
                    </div>
                  </li>
                )}
              </For>
            }
          </ul>
          <For
            each={[
              {
                key: envelopeKey(
                  _props8.context.state,
                  _props8.context.envelope,
                ),
              },
            ]}
            keyed={(_identity5) => _identity5.key}
          >
            {() => (
              <Actions context={_props8.context} actions={view().actions} />
            )}
          </For>
        </section>
      )}
    </Show>
  );
}
function runTime(run: RunRecord, now: number): string {
  if (!run.startedAt || (run.state.phase === "finished" && !run.endedAt))
    return "";
  const seconds = Math.max(
    0,
    Math.floor(
      ((run.endedAt ? Date.parse(run.endedAt) : now) -
        Date.parse(run.startedAt)) /
        1000,
    ),
  );
  if (!Number.isFinite(seconds)) return "";
  return seconds < 60
    ? `${seconds}s`
    : seconds < 3600
      ? `${Math.floor(seconds / 60)}m${seconds % 60}s`
      : `${Math.floor(seconds / 3600)}h${Math.floor((seconds % 3600) / 60)}m`;
}

/** One line per run plus, when reported, what it is doing (or said) last. */
function TaskRow(_props9: {
  item: DockRun;
  context: ActionContext;
  now: number;
  onDismiss(): void;
}) {
  const translationDictionary = useTranslationDictionary();
  const run = createMemo(() => _props9.item.run);
  const process = createMemo(() =>
    _props9.item.kind === "background" ? (run() as BackgroundRun) : undefined,
  );
  const agent = createMemo(() =>
    _props9.item.kind === "agents" ? (run() as AgentRun) : undefined,
  );
  const label = createMemo(() => process()?.command ?? run().title);
  const active = createMemo(() => isActiveRun(_props9.item));
  const meta = createMemo(() => {
    const exitCode = process()?.exit?.code;
    return [
      run().state.label ??
        translationDictionary().dockState(
          run().state.outcome ?? run().state.phase,
        ),
      _props9.item.envelope.view.source.freshness === "live"
        ? runTime(run(), _props9.now)
        : translationDictionary().dockSaved,
      exitCode !== undefined
        ? `${translationDictionary()["Exit code"]} ${exitCode}`
        : undefined,
    ]
      .filter(Boolean)
      .join(" · ");
  });
  // Same dot as chat status elsewhere, so "running" reads the same everywhere.
  const dot = createMemo(() => {
    const { phase, outcome } = run().state;
    return active()
      ? phase === "running"
        ? "running"
        : phase === "queued"
          ? "idle"
          : "waiting"
      : outcome === "success"
        ? "completed"
        : outcome === "error"
          ? "failed"
          : "idle";
  });
  const [open, setOpen] = createSignal(false);
  const log = createMemo(() => run().output?.text.trim());
  const line = createMemo(
    () =>
      run().detail ??
      (open()
        ? undefined
        : log()
            ?.split("\n")
            .map((text) => text.trim())
            .filter(Boolean)
            .at(-1)),
  );
  const Main = createMemo(() => (log() ? "button" : "div"));
  return (
    <li
      class="session-task-row"
      data-state={attributeValue(
        active() ? run().state.phase : (run().state.outcome ?? "unknown"),
      )}
    >
      <div class="session-task-band">
        <Dynamic
          component={Main()}
          class="session-task-main"
          {...(log() && {
            type: "button" as const,
            "aria-expanded": attributeValue(open()),
            onClick: () => setOpen((value) => !value),
          })}
        >
          <IndicatorDot state={dot()} />
          {agent() ? (
            <Bot size={13} aria-hidden="true" />
          ) : (
            <Terminal size={13} aria-hidden="true" />
          )}
          <span
            class={`session-task-name${process() ? " is-command" : ""}`}
            aria-description={attributeValue(agent()?.task ?? label())}
          >
            {label()}
          </span>
          <span class="session-task-meta">{meta()}</span>
          {log() && (
            <ChevronRight
              class="session-task-chevron"
              size={13}
              aria-hidden="true"
            />
          )}
        </Dynamic>
        <For
          each={[
            {
              key: envelopeKey(_props9.context.state, _props9.context.envelope),
            },
          ]}
          keyed={(_identity6) => _identity6.key}
        >
          {() => <Actions context={_props9.context} actions={run().actions} />}
        </For>
        {run().state.phase === "finished" && (
          <button
            type="button"
            class="session-task-dismiss"
            aria-label={attributeValue(
              `${translationDictionary().dockDismiss}: ${run().title}`,
            )}
            onClick={_props9.onDismiss}
          >
            <X size={13} />
          </button>
        )}
      </div>
      {line() && <p class="session-task-line">{line()}</p>}
      {open() && log() && <pre class="session-task-log">{log()}</pre>}
    </li>
  );
}
function clockTime(iso: string, now: number): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  const time = at.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  return at.toDateString() === new Date(now).toDateString()
    ? time
    : `${at.getMonth() + 1}/${at.getDate()} ${time}`;
}
function duration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`;
  if (minutes < 60) return `${minutes}m`;
  return minutes % 60
    ? `${Math.floor(minutes / 60)}h${minutes % 60}m`
    : `${minutes / 60}h`;
}
function shortTiming(timing: ScheduleTiming, now: number): string {
  switch (timing.kind) {
    case "once":
      return `1× ${clockTime(timing.at, now)}`;
    case "interval":
      return `↻ ${duration(timing.milliseconds)}`;
    case "cron":
      return timing.expression;
    case "opaque":
      return timing.description;
  }
}

/** One compact row per schedule: name, cadence and the next run at a glance. */
function ScheduleList(_props0: { context: ActionContext; now: number }) {
  const translationDictionary = useTranslationDictionary();
  const scheduleView = createMemo(() => {
    const view = _props0.context.envelope.view;
    return view.kind === "schedule" ? view : undefined;
  });
  return (
    <Show when={scheduleView()}>
      {(view) => (
        <section aria-label={attributeValue(view().title)}>
          <ul class="session-schedule-list">
            {
              <For each={view().schedules} keyed={(schedule) => schedule.id}>
                {(_item6, _index6) => {
                  const next = createMemo(() => {
                    const schedule = _item6();
                    return schedule.enabled === false
                      ? translationDictionary().dockPaused
                      : schedule.nextRunAt && schedule.timing.kind !== "once"
                        ? translationDictionary().dockNextRun(
                            clockTime(schedule.nextRunAt, _props0.now),
                          )
                        : "";
                  });
                  return (
                    <li
                      class="session-schedule-row"
                      data-enabled={attributeValue(_item6().enabled !== false)}
                    >
                      <div class="session-schedule-band">
                        <Clock size={13} aria-hidden="true" />
                        <span class="session-schedule-name">
                          {_item6().title}
                        </span>
                        <code
                          class="session-schedule-timing"
                          aria-description={attributeValue(
                            timingLabel(_item6().timing),
                          )}
                        >
                          {shortTiming(_item6().timing, _props0.now)}
                        </code>
                        <span class="session-schedule-next">{next()}</span>
                      </div>
                      <Actions
                        context={_props0.context}
                        actions={_item6().actions}
                      />
                    </li>
                  );
                }}
              </For>
            }
          </ul>
          <div class="session-task-group-actions">
            <For
              each={[
                {
                  key: envelopeKey(
                    _props0.context.state,
                    _props0.context.envelope,
                  ),
                },
              ]}
              keyed={(_identity7) => _identity7.key}
            >
              {() => (
                <Actions context={_props0.context} actions={view().actions} />
              )}
            </For>
          </div>
        </section>
      )}
    </Show>
  );
}
const tabIcons: Record<DockTab, LucideIcon> = {
  todo: ListChecks,
  tasks: Bot,
  schedule: Clock,
  info: Info,
};

/**
 * Session activity (todos, subagents/background runs, scheduled prompts and
 * other adapter views) as counters in the composer toolbar. A counter opens
 * its contents in the composer tray, under waiting messages.
 */
export function SessionPanel(_props1: SessionPanelProps) {
  const translationDictionary = useTranslationDictionary();
  const [reloading, setReloading] = createSignal(false);
  const reloadPending = {
    current: false,
  };
  const [reloadError, setReloadError] = createSignal<string>();
  const [clock, tick] = createSignal(0);
  const allRuns = createMemo(() => dockRuns(_props1.state));
  const todos = createMemo(() => dockTodos(_props1.state));
  const views = createMemo(() => dockOtherViews(_props1.state));
  const schedules = createMemo(() =>
    views().filter(({ view }) => view.kind === "schedule"),
  );
  const others = createMemo(() =>
    views().filter(({ view }) => view.kind !== "schedule"),
  );
  const progress = createMemo(() => dockTodoSummary(todos()));
  const now = createMemo(() => {
    clock();
    allRuns();
    return Date.now();
  });
  const [visibility, setVisibility] = createSignal<RunVisibility>(
    (() => new Map())(),
  );
  const observed = createMemo(() =>
    observeDockRuns(visibility(), allRuns(), now()),
  );
  createEffect(observed, (value) => {
    setVisibility(value);
  });
  const runs = createMemo(() => visibleDockRuns(observed(), allRuns(), now()));
  const taskEnvelopes = createMemo(() => [
    ...new Map(
      runs().map((item) => [
        JSON.stringify([item.envelope.adapterId, item.envelope.view.id]),
        item.envelope,
      ]),
    ).values(),
  ]);
  const activeRuns = createMemo(() => runs().filter(isActiveRun));
  const running = createMemo(
    () =>
      activeRuns().filter((item) => item.run.state.phase === "running").length,
  );
  const problems = createMemo(() =>
    [
      _props1.configError,
      reloadError(),
      ...(_props1.state?.diagnostics.map(
        (item) => `${item.adapterId}: ${item.message}`,
      ) ?? []),
    ].filter((message): message is string => !!message),
  );
  const scheduleCount = createMemo(() =>
    schedules().reduce(
      (sum, { view }) =>
        sum + (view.kind === "schedule" ? view.schedules.length : 0),
      0,
    ),
  );
  const tabs = createMemo<DockTab[]>(() => [
    ...(todos().length ? ["todo" as const] : []),
    ...(runs().length ? ["tasks" as const] : []),
    ...(scheduleCount() ? ["schedule" as const] : []),
    ...(others().length || problems().length ? ["info" as const] : []),
  ]);
  const { shown, trigger, Panel, element } = useComposerTray(
    tabs,
    () => _props1.initialTab,
  );
  const expiry = createMemo(() => nextDockExpiry(observed(), allRuns(), now()));
  createEffect(
    createMemo(() => [shown(), activeRuns().length, expiry(), now()] as const, {
      equals: shallow,
    }),
    ([section, activeCount, expiresAt, currentTime]) => {
      const delay =
        section === "tasks" && activeCount
          ? Math.min(
              1000,
              expiresAt ? Math.max(1, expiresAt - currentTime) : 1000,
            )
          : expiresAt
            ? Math.max(1, expiresAt - currentTime)
            : null;
      if (delay === null) return;
      const timer = setTimeout(() => tick((value) => value + 1), delay);
      return () => clearTimeout(timer);
    },
  );
  async function reload() {
    if (reloadPending.current) return;
    reloadPending.current = true;
    setReloading(true);
    setReloadError(undefined);
    try {
      await _props1.onReload();
    } catch (error) {
      setReloadError(errorText(error));
    } finally {
      reloadPending.current = false;
      setReloading(false);
    }
  }
  return (
    <Show when={tabs().length}>
      {(_visible) => {
        const counts = createMemo<Record<DockTab, string>>(() => ({
          todo:
            progress().cancelled === progress().total
              ? "0"
              : `${progress().completed}/${progress().total - progress().cancelled}`,
          tasks: String(runs().length),
          schedule: String(scheduleCount()),
          info: String(others().length + problems().length),
        }));
        const tabLabels = createMemo<Record<DockTab, string>>(() => ({
          todo: translationDictionary().dockProgress,
          tasks: translationDictionary().dockTasks,
          schedule: translationDictionary().dockSchedules,
          info: problems().length
            ? translationDictionary().dockProblem
            : translationDictionary().dockInfo,
        }));
        const icon = (tab: DockTab) =>
          tab === "info" && problems().length ? TriangleAlert : tabIcons[tab];
        const panelLabel = createMemo(() => {
          const tab = shown();
          return tab !== null
            ? tabLabels()[tab]
            : translationDictionary().dockTitle;
        });
        const chipLabel = (tab: DockTab) =>
          tab === "todo"
            ? `${translationDictionary().dockProgress}: ${translationDictionary().dockTodoProgress(progress().completed, progress().total - progress().cancelled)}`
            : tab === "tasks" && running()
              ? `${translationDictionary().sessionIndicator(translationDictionary().dockTasks, runs().length)} · ${translationDictionary().dockRunningCount(running())}`
              : translationDictionary().sessionIndicator(
                  tabLabels()[tab],
                  Number(counts()[tab]),
                );
        const context = (envelope: ViewEnvelope): ActionContext => {
          const state = _props1.state;
          if (!state) throw new Error("Session view requires session UI state");
          return {
            state,
            envelope,
            onAction: _props1.onAction,
            onActionError: _props1.onActionError,
          };
        };
        return (
          <div class="session-activity">
            {
              <For each={tabs()} keyed={(tab) => tab}>
                {(_item7, _index7) => (
                  <ComposerCountButton
                    {...trigger(_item7())}
                    data-tab={attributeValue(_item7())}
                    icon={icon(_item7())}
                    count={counts()[_item7()]}
                    warning={_item7() === "info" && problems().length > 0}
                    live={
                      (_item7() === "tasks" && running() > 0) ||
                      (_item7() === "todo" && progress().activeCount > 0)
                    }
                    aria-label={attributeValue(chipLabel(_item7()))}
                  />
                )}
              </For>
            }
            <Panel
              class="session-indicator-panel session-panel"
              aria-label={panelLabel()}
            >
              <Show when={shown()}>
                {(tab) => (
                  <section>
                    <h3>
                      <Dynamic
                        component={icon(tab())}
                        size={13}
                        aria-hidden="true"
                      />
                      {tabLabels()[tab()]}
                      {tab() === "todo" && progress().current && (
                        <em class="session-panel-current">
                          {progress().current}
                        </em>
                      )}
                      <span>{counts()[tab()]}</span>
                    </h3>
                    {tab() === "todo" && (
                      <For
                        each={todos()}
                        keyed={(envelope) =>
                          JSON.stringify([envelope.adapterId, envelope.view.id])
                        }
                      >
                        {(_item8, _index8) => (
                          <TodoRows context={context(_item8())} />
                        )}
                      </For>
                    )}
                    {tab() === "tasks" && (
                      <ul class="session-task-list">
                        {
                          <For each={runs()} keyed={(item) => item.key}>
                            {(_item9, _index9) => (
                              <TaskRow
                                item={_item9()}
                                context={context(_item9().envelope)}
                                now={now()}
                                onDismiss={() => {
                                  setVisibility(
                                    dismissDockRun(observed(), _item9().key),
                                  );
                                  element()?.focus();
                                }}
                              />
                            )}
                          </For>
                        }
                      </ul>
                    )}
                    {tab() === "tasks" && (
                      <For
                        each={taskEnvelopes()}
                        keyed={(envelope) =>
                          JSON.stringify([envelope.adapterId, envelope.view.id])
                        }
                      >
                        {(_item0, _index0) => (
                          <div class="session-task-group-actions">
                            <For
                              each={[
                                {
                                  key: envelopeKey(
                                    context(_item0()).state,
                                    _item0(),
                                  ),
                                },
                              ]}
                              keyed={(_identity8) => _identity8.key}
                            >
                              {() => (
                                <Actions
                                  context={context(_item0())}
                                  actions={_item0().view.actions}
                                />
                              )}
                            </For>
                          </div>
                        )}
                      </For>
                    )}
                    {tab() === "schedule" && (
                      <For
                        each={schedules()}
                        keyed={(envelope) =>
                          JSON.stringify([envelope.adapterId, envelope.view.id])
                        }
                      >
                        {(_item1, _index1) => (
                          <ScheduleList
                            context={context(_item1())}
                            now={now()}
                          />
                        )}
                      </For>
                    )}
                    {tab() === "info" && (
                      <>
                        {
                          <For each={problems()} keyed={(message) => message}>
                            {(_item10, _index10) => (
                              <p class="session-error" role="alert">
                                {_item10()}
                              </p>
                            )}
                          </For>
                        }
                        {
                          <For
                            each={others()}
                            keyed={(envelope) =>
                              JSON.stringify([
                                envelope.adapterId,
                                envelope.view.id,
                              ])
                            }
                          >
                            {(_item11, _index11) => (
                              <ViewCard context={context(_item11())} />
                            )}
                          </For>
                        }
                        {problems().length > 0 && (
                          <div class="session-reload">
                            <button
                              type="button"
                              disabled={reloading()}
                              aria-busy={attributeValue(reloading())}
                              onClick={() => void reload()}
                            >
                              {reloading()
                                ? translationDictionary().dockReloading
                                : translationDictionary().dockReload}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </section>
                )}
              </Show>
            </Panel>
          </div>
        );
      }}
    </Show>
  );
}
