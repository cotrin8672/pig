import type { LucideIcon } from "@lucide/solid";
import Bot from "@lucide/solid/icons/bot";
import Check from "@lucide/solid/icons/check";
import ChevronRight from "@lucide/solid/icons/chevron-right";
import Clock from "@lucide/solid/icons/clock";
import Info from "@lucide/solid/icons/info";
import ListChecks from "@lucide/solid/icons/list-checks";
import Terminal from "@lucide/solid/icons/terminal";
import TriangleAlert from "@lucide/solid/icons/triangle-exclamation-point";
import X from "@lucide/solid/icons/x";
import { Dynamic, type JSX } from "@solidjs/web";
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
import { AgentActivity } from "./AgentToolRenderers";
import { ComposerCountButton } from "./ComposerCountButton";
import { useComposerTray } from "./ComposerTray";
import { attributeValue } from "./element-attributes";
import { IndicatorDot } from "./IndicatorDot";
import { useTranslationDictionary } from "./i18n";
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
  /** Opens this section on mount (Storybook previews and SSR tests). */
  initialTab?: DockTab;
}
type ActionContext = {
  state: SessionUIState;
  envelope: ViewEnvelope;
  onAction: SessionPanelProps["onAction"];
  onActionError?: SessionPanelProps["onActionError"];
};
/** One view of one adapter, across envelope revisions. */
const envelopeId = (envelope: ViewEnvelope) =>
  JSON.stringify([envelope.adapterId, envelope.view.id]);
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
function Fact(props: { label: string; value?: JSX.Element }) {
  return (
    <Show
      when={
        props.value === undefined || props.value === null || props.value === ""
      }
      fallback={
        <div class="session-fact">
          <dt>{props.label}</dt>
          <dd>{props.value}</dd>
        </div>
      }
    >
      {null}
    </Show>
  );
}
/** Resource references are deliberately inert: a file/URL is not permission to read it. */
function Resource(props: { resource: ResourceRef }) {
  return (
    <span class="session-resource">
      {props.resource.kind}:{" "}
      {props.resource.label ? `${props.resource.label} · ` : ""}
      {props.resource.id}
      {props.resource.revision !== undefined
        ? ` · revision ${props.resource.revision}`
        : ""}
    </span>
  );
}
function RunStatus(props: { state: RunState }) {
  return (
    <span
      class={`session-badge session-state-${props.state.outcome ?? props.state.phase}`}
    >
      {props.state.label ? `${props.state.label} · ` : ""}
      {props.state.phase}
      {props.state.outcome ? ` · ${props.state.outcome}` : ""}
    </span>
  );
}
function ActionForm(props: { context: ActionContext; action: Action }) {
  const id = createUniqueId();
  const translationDictionary = useTranslationDictionary();
  const [fields, setFields] = createSignal<Record<string, string>>({});
  const [armed, setArmed] = createSignal(false);
  const [pending, setPending] = createSignal(false);
  let pendingRef = false;
  const [error, setError] = createSignal<string>();
  const reason = createMemo(() =>
    actionDisabledReason(
      props.context.state,
      props.context.envelope,
      props.action,
    ),
  );
  const disabled = createMemo(() => pending() || reason() !== undefined);
  const busy = createMemo(
    () =>
      props.context.state.commands.find(
        (command) =>
          command.adapterId === props.context.envelope.adapterId &&
          command.id === props.action.command,
      )?.busy,
  );
  const explanation = createMemo(() =>
    props.action.disabled !== undefined || !busy() ? reason() : undefined,
  );
  async function submit(
    event: SubmitEvent & {
      currentTarget: HTMLFormElement;
    },
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    if (pendingRef || disabled()) return;
    setError(undefined);
    if (props.action.confirmation !== undefined && !armed()) {
      setArmed(true);
      return;
    }
    pendingRef = true;
    setPending(true);
    setArmed(false);
    try {
      await props.context.onAction(
        actionRequest(
          props.context.state,
          props.context.envelope,
          props.action,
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
        props.context.onActionError?.(failure);
    } finally {
      pendingRef = false;
      setPending(false);
    }
  }
  return (
    <form
      class="session-action"
      aria-label={props.action.label}
      onSubmit={submit}
    >
      <For each={props.action.fields} keyed={(field) => field.name}>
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
          {props.action.confirmation}
        </p>
      )}
      <div class="session-action-buttons">
        <button
          type="submit"
          disabled={disabled()}
          aria-busy={attributeValue(pending() || busy())}
          aria-describedby={
            explanation() !== undefined
              ? `${id}-reason`
              : armed()
                ? `${id}-confirmation`
                : undefined
          }
        >
          {armed()
            ? translationDictionary().dockConfirm(props.action.label)
            : props.action.label}
        </button>
        {armed() && (
          <button type="button" onClick={() => setArmed(false)}>
            {translationDictionary().dockCancel(props.action.label)}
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
function Actions(props: { context: ActionContext; actions?: Action[] }) {
  return (
    <Show when={props.actions?.length}>
      <div class="session-actions">
        <For each={props.actions} keyed={(action) => action.id}>
          {(item) => <ActionForm context={props.context} action={item()} />}
        </For>
      </div>
    </Show>
  );
}
/** Actions whose forms reset whenever the envelope generation or revision changes. */
function EnvelopeActions(props: {
  context: ActionContext;
  actions?: Action[];
}) {
  return (
    <Show when={envelopeKey(props.context.state, props.context.envelope)} keyed>
      {(_boundary) => (
        <Actions context={props.context} actions={props.actions} />
      )}
    </Show>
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
function ViewCard(props: { context: ActionContext }) {
  const envelope = createMemo(() => props.context.envelope);
  return (
    <section
      class={`session-view-details session-kind-${envelope().view.kind}`}
      aria-label={envelope().view.title}
    >
      <h4 class="session-view-title">{envelope().view.title}</h4>
      <div class="session-detail-body">
        <ViewContent view={envelope().view} context={props.context} />
        <EnvelopeActions
          context={props.context}
          actions={envelope().view.actions}
        />
      </div>
    </section>
  );
}
function TodoRows(props: { context: ActionContext }) {
  const translationDictionary = useTranslationDictionary();
  const todo = createMemo(() => {
    const view = props.context.envelope.view;
    return view.kind === "todo" ? view : undefined;
  });
  return (
    <Show when={todo()}>
      {(view) => (
        <section aria-label={view().title}>
          {view().explanation && (
            <p class="session-list-description">{view().explanation}</p>
          )}
          <ul class="session-todo-list">
            <For each={view().items} keyed={(item) => item.id}>
              {(item) => (
                <li class={`session-todo-row is-${item().state}`}>
                  <span
                    class="session-todo-symbol"
                    role="img"
                    aria-label={translationDictionary().dockState(item().state)}
                  >
                    {item().state === "completed" ? (
                      <Check size={13} />
                    ) : item().state === "active" ? (
                      "•"
                    ) : item().state === "cancelled" ? (
                      "−"
                    ) : item().state === "unknown" ? (
                      "?"
                    ) : (
                      ""
                    )}
                  </span>
                  <div class="session-todo-copy">
                    <span aria-description={item().description ?? item().title}>
                      {item().title}
                    </span>
                    {item().state === "active" && item().activeLabel && (
                      <small class="session-todo-active">
                        {item().activeLabel}
                      </small>
                    )}
                    <EnvelopeActions
                      context={props.context}
                      actions={item().actions}
                    />
                  </div>
                </li>
              )}
            </For>
          </ul>
          <EnvelopeActions context={props.context} actions={view().actions} />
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
function TaskRow(props: {
  item: DockRun;
  context: ActionContext;
  now: number;
  onDismiss(): void;
}) {
  const run = createMemo(() => props.item.run);
  const translationDictionary = useTranslationDictionary();
  const process = createMemo(() =>
    props.item.kind === "background" ? (run() as BackgroundRun) : undefined,
  );
  const agent = createMemo(() =>
    props.item.kind === "agents" ? (run() as AgentRun) : undefined,
  );
  const label = createMemo(() => process()?.command ?? run().title);
  const active = createMemo(() => isActiveRun(props.item));
  const activity = createMemo(() =>
    active() && run().state.phase === "running" ? agent()?.activity : undefined,
  );
  const meta = createMemo(() => {
    const exitCode = process()?.exit?.code;
    return [
      run().state.label ??
        translationDictionary().dockState(
          run().state.outcome ?? run().state.phase,
        ),
      props.item.envelope.view.source.freshness === "live"
        ? runTime(run(), props.now)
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
      data-state={
        active() ? run().state.phase : (run().state.outcome ?? "unknown")
      }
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
            aria-description={agent()?.task ?? label()}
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
        <EnvelopeActions context={props.context} actions={run().actions} />
        {run().state.phase === "finished" && (
          <button
            type="button"
            class="session-task-dismiss"
            aria-label={`${translationDictionary().dockDismiss}: ${run().title}`}
            onClick={props.onDismiss}
          >
            <X size={13} />
          </button>
        )}
      </div>
      <Show
        when={activity()}
        fallback={line() && <p class="session-task-line">{line()}</p>}
      >
        <AgentActivity activity={activity()} />
      </Show>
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
function ScheduleList(props: { context: ActionContext; now: number }) {
  const translationDictionary = useTranslationDictionary();
  const scheduleView = createMemo(() => {
    const view = props.context.envelope.view;
    return view.kind === "schedule" ? view : undefined;
  });
  return (
    <Show when={scheduleView()}>
      {(view) => (
        <section aria-label={view().title}>
          <ul class="session-schedule-list">
            <For each={view().schedules} keyed={(schedule) => schedule.id}>
              {(item) => {
                const next = createMemo(() => {
                  const schedule = item();
                  return schedule.enabled === false
                    ? translationDictionary().dockPaused
                    : schedule.nextRunAt && schedule.timing.kind !== "once"
                      ? translationDictionary().dockNextRun(
                          clockTime(schedule.nextRunAt, props.now),
                        )
                      : "";
                });
                return (
                  <li
                    class="session-schedule-row"
                    data-enabled={attributeValue(item().enabled !== false)}
                  >
                    <div class="session-schedule-band">
                      <Clock size={13} aria-hidden="true" />
                      <span class="session-schedule-name">{item().title}</span>
                      <code
                        class="session-schedule-timing"
                        aria-description={timingLabel(item().timing)}
                      >
                        {shortTiming(item().timing, props.now)}
                      </code>
                      <span class="session-schedule-next">{next()}</span>
                    </div>
                    <Actions context={props.context} actions={item().actions} />
                  </li>
                );
              }}
            </For>
          </ul>
          <div class="session-task-group-actions">
            <EnvelopeActions context={props.context} actions={view().actions} />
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
export function SessionPanel(props: SessionPanelProps) {
  const translationDictionary = useTranslationDictionary();
  const [reloading, setReloading] = createSignal(false);
  let reloadPending = false;
  const [reloadError, setReloadError] = createSignal<string>();
  const [clock, tick] = createSignal(0);
  const allRuns = createMemo(() => dockRuns(props.state));
  const todos = createMemo(() => dockTodos(props.state));
  const views = createMemo(() => dockOtherViews(props.state));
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
  const [visibility, setVisibility] = createSignal<RunVisibility>((previous) =>
    observeDockRuns(previous ?? new Map(), allRuns(), now()),
  );
  const runs = createMemo(() =>
    visibleDockRuns(visibility(), allRuns(), now()),
  );
  const taskEnvelopes = createMemo(() => [
    ...new Map(
      runs().map((item) => [envelopeId(item.envelope), item.envelope]),
    ).values(),
  ]);
  const activeRuns = createMemo(() => runs().filter(isActiveRun));
  const running = createMemo(
    () =>
      activeRuns().filter((item) => item.run.state.phase === "running").length,
  );
  const problems = createMemo(() =>
    [
      props.configError,
      reloadError(),
      ...(props.state?.diagnostics.map(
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
    () => props.initialTab,
  );
  const expiry = createMemo(() =>
    nextDockExpiry(visibility(), allRuns(), now()),
  );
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
    if (reloadPending) return;
    reloadPending = true;
    setReloading(true);
    setReloadError(undefined);
    try {
      await props.onReload();
    } catch (error) {
      setReloadError(errorText(error));
    } finally {
      reloadPending = false;
      setReloading(false);
    }
  }
  return (
    <Show when={tabs().length}>
      {(_visible) => {
        const counts = createMemo(() => ({
          todo:
            progress().cancelled === progress().total
              ? "0"
              : `${progress().completed}/${progress().total - progress().cancelled}`,
          tasks: runs().length,
          schedule: scheduleCount(),
          info: others().length + problems().length,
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
                  counts()[tab],
                );
        const context = (envelope: ViewEnvelope): ActionContext => {
          const state = props.state;
          if (!state) throw new Error("Session view requires session UI state");
          return {
            state,
            envelope,
            onAction: props.onAction,
            onActionError: props.onActionError,
          };
        };
        return (
          <div class="session-activity">
            <For each={tabs()}>
              {(item) => (
                <ComposerCountButton
                  {...trigger(item)}
                  data-tab={item}
                  icon={icon(item)}
                  count={counts()[item]}
                  warning={item === "info" && problems().length > 0}
                  live={
                    (item === "tasks" && running() > 0) ||
                    (item === "todo" && progress().activeCount > 0)
                  }
                  aria-label={chipLabel(item)}
                />
              )}
            </For>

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
                      <For each={todos()} keyed={envelopeId}>
                        {(item) => <TodoRows context={context(item())} />}
                      </For>
                    )}
                    {tab() === "tasks" && (
                      <ul class="session-task-list">
                        <For each={runs()} keyed={(item) => item.key}>
                          {(item) => (
                            <TaskRow
                              item={item()}
                              context={context(item().envelope)}
                              now={now()}
                              onDismiss={() => {
                                setVisibility(
                                  dismissDockRun(visibility(), item().key),
                                );
                                element()?.focus();
                              }}
                            />
                          )}
                        </For>
                      </ul>
                    )}
                    {tab() === "tasks" && (
                      <For each={taskEnvelopes()} keyed={envelopeId}>
                        {(item) => (
                          <div class="session-task-group-actions">
                            <EnvelopeActions
                              context={context(item())}
                              actions={item().view.actions}
                            />
                          </div>
                        )}
                      </For>
                    )}
                    {tab() === "schedule" && (
                      <For each={schedules()} keyed={envelopeId}>
                        {(item) => (
                          <ScheduleList context={context(item())} now={now()} />
                        )}
                      </For>
                    )}
                    {tab() === "info" && (
                      <>
                        <For each={problems()}>
                          {(item) => (
                            <p class="session-error" role="alert">
                              {item}
                            </p>
                          )}
                        </For>

                        <For each={others()} keyed={envelopeId}>
                          {(item) => <ViewCard context={context(item())} />}
                        </For>

                        {problems().length > 0 && (
                          <div class="session-reload">
                            <button
                              type="button"
                              disabled={reloading()}
                              aria-busy={attributeValue(reloading())}
                              onClick={reload}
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
