// biome-ignore-all lint/suspicious/noArrayIndexKey: Child runs, options and jobs keep their order and may repeat.
import type { ChatRenderer, ChatRendererProps } from "@pig/chat-renderers";
import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  For,
  Show,
  useContext,
} from "solid-js";
import type { AgentRun, SessionUIState } from "../../../../packages/config/src";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import {
  Bot,
  CalendarClock,
  Check,
  ChevronRight,
  CornerDownRight,
  MessageCircleQuestion,
  MessageSquareText,
  Repeat,
} from "./lucide";
import { ToolResultContent } from "./MessageContent";
import { createCollapse } from "./patterns/Collapse";
import { Spinner } from "./primitives/Spinner";
import { ThinkingBlock, ToolBlock, ToolRow, toolTone } from "./ToolBlock";
import "./agent-tools.css";
type Tool = ChatRendererProps<"tool">["data"];
type Dict = ReturnType<
  ReturnType<typeof useTranslationDictionary>
>["agentTools"];
type Value = Record<string, unknown>;
const str = (value: unknown) => (typeof value === "string" ? value : "");
const obj = (value: unknown): Value =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Value)
    : {};
const args = (tool: Tool) => obj(tool.call.arguments);
const details = (tool: Tool) => obj(obj(tool.state?.result).details);
function outputText(tool: Tool): string {
  const content = obj(tool.state?.result).content;
  return Array.isArray(content)
    ? content
        .map((part) => (obj(part).type === "text" ? str(obj(part).text) : ""))
        .join("\n")
    : "";
}
function status(tool: Tool) {
  return obj(tool.state?.result).isError === true
    ? "error"
    : toolTone(tool.state, tool.live);
}

/* ---------------- ask_user (pi-ask-user) ---------------- */

type Option = {
  title: string;
  description?: string;
};
type Response =
  | {
      kind: "selection";
      selections: string[];
      comment?: string;
    }
  | {
      kind: "freeform";
      text: string;
    };
type Question = {
  question: string;
  context: string;
  options: Option[];
  response: Response | null;
  skipped: boolean;
};
const options = (value: unknown): Option[] =>
  Array.isArray(value)
    ? value.flatMap((option) =>
        typeof option === "string"
          ? [
              {
                title: option,
              },
            ]
          : str(obj(option).title)
            ? [
                {
                  title: str(obj(option).title),
                  description: str(obj(option).description) || undefined,
                },
              ]
            : [],
      )
    : [];
const response = (value: unknown): Response | null => {
  const r = obj(value);
  if (r.kind === "freeform")
    return {
      kind: "freeform",
      text: str(r.text),
    };
  if (r.kind === "selection" && Array.isArray(r.selections))
    return {
      kind: "selection",
      selections: r.selections.filter(
        (s): s is string => typeof s === "string",
      ),
      comment: str(r.comment) || undefined,
    };
  return null;
};
/** Single questions keep AskToolDetails; `questions` batches answer by index. */
function questionsOf(tool: Tool): Question[] {
  const a = args(tool);
  const d = details(tool);
  if (Array.isArray(a.questions)) {
    const answers = Array.isArray(d.answers) ? d.answers : [];
    return a.questions.map((entry, i) => {
      const answer = obj(answers[i]);
      return {
        question: str(obj(entry).question),
        context: str(obj(entry).context),
        options: options(obj(entry).options),
        response:
          answer.status === "answered" ? response(answer.response) : null,
        skipped: answer.status === "skipped",
      };
    });
  }
  return [
    {
      question: str(a.question) || str(d.question),
      context: str(a.context) || str(d.context),
      options: options(a.options ?? d.options),
      response: response(d.response),
      skipped: false,
    },
  ];
}
function QuestionBlock(_props: {
  item: Question;
  agentToolTranslations: Dict;
}) {
  const chosen = createMemo(() =>
    _props.item.response?.kind === "selection"
      ? _props.item.response.selections
      : [],
  );
  const reply = createMemo(() =>
    _props.item.response?.kind === "freeform"
      ? _props.item.response.text
      : _props.item.response?.comment,
  );
  return (
    <section class="agent-question">
      <h4>{_props.item.question}</h4>
      {_props.item.context && (
        <p class="agent-context">{_props.item.context}</p>
      )}
      {_props.item.options.length > 0 && (
        <ul class="agent-options">
          {
            <For each={_props.item.options} keyed={false}>
              {(_item, _index) => {
                const picked = createMemo(() =>
                  chosen().includes(_item().title),
                );
                return (
                  <li data-picked={attributeValue(picked())}>
                    <span class="agent-key" aria-hidden="true">
                      {picked() ? <Check size={12} /> : _index + 1}
                    </span>
                    <span>
                      <strong>{_item().title}</strong>
                      {_item().description && (
                        <small>{_item().description}</small>
                      )}
                    </span>
                  </li>
                );
              }}
            </For>
          }
        </ul>
      )}
      {reply() && (
        <p class="agent-reply">
          <CornerDownRight size={13} aria-hidden="true" />
          {reply()}
        </p>
      )}
      {_props.item.skipped && (
        <p class="agent-context">{_props.agentToolTranslations.skipped}</p>
      )}
    </section>
  );
}
const summary = (item: Question) =>
  item.response?.kind === "freeform"
    ? item.response.text
    : (item.response?.selections.join(", ") ?? "");

/** A regular tool row: the question and answer in the summary; every option, and which one won, inside. */
export function AskUserRenderer(_props2: ChatRendererProps<"tool">) {
  const translationDictionary = useTranslationDictionary();
  const agentToolTranslations = createMemo(
    () => translationDictionary().agentTools,
  );
  const tone = createMemo(() => status(_props2.data));
  const questions = createMemo(() => questionsOf(_props2.data));
  const cancelled = createMemo(() => details(_props2.data).cancelled === true);
  const heading = createMemo(() => {
    const items = questions(),
      single = items.length === 1 ? items[0] : undefined,
      dictionary = agentToolTranslations();
    return {
      target: single ? single.question : dictionary.questions(items.length),
      meta: cancelled()
        ? dictionary.cancelled
        : single
          ? summary(single) || dictionary.answered
          : dictionary.answered,
    };
  });
  return (
    <ToolRow
      defaultOpen={tone() === "done" && !cancelled()}
      icon={<MessageCircleQuestion size={14} />}
      verb={agentToolTranslations().question}
      target={heading().target}
      meta={heading().meta}
      state={_props2.data.state}
      status={tone()}
    >
      {tone() === "error" ? (
        <ToolResultContent result={_props2.data.state?.result} />
      ) : (
        <For each={questions()} keyed={false}>
          {(_item2, _index2) => (
            <QuestionBlock
              item={_item2()}
              agentToolTranslations={agentToolTranslations()}
            />
          )}
        </For>
      )}
    </ToolRow>
  );
}

/* ---------------- subagent (pi-subagents) ---------------- */

type Lane = {
  agent: string;
  task: string;
  model?: string;
  state: "running" | "done" | "error";
  seconds?: number;
  output: string;
};
function modelRef(model: unknown, provider: unknown) {
  const id = str(model);
  const source = str(provider);
  return id && source && !id.startsWith(`${source}/`)
    ? `${source}/${id}`
    : id || source;
}
function lastAssistantText(messages: unknown): string {
  if (!Array.isArray(messages)) return "";
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = obj(messages[i]);
    if (message.role !== "assistant" || !Array.isArray(message.content))
      continue;
    const text = message.content
      .map((part) => (obj(part).type === "text" ? str(obj(part).text) : ""))
      .join("")
      .trim();
    if (text) return text;
  }
  return "";
}
function lanesOf(tool: Tool, tone: string): Lane[] {
  const results = details(tool).results;
  if (Array.isArray(results) && results.length)
    return results.map((entry) => {
      const r = obj(entry);
      const progress = obj(r.progressSummary ?? r.progress);
      const running =
        obj(r.progress).status === "running" ||
        obj(r.progress).status === "pending" ||
        (r.exitCode === undefined && tone === "running");
      const failed =
        (typeof r.exitCode === "number" && r.exitCode !== 0) ||
        r.stopped === true ||
        r.interrupted === true;
      const ms = progress.durationMs;
      return {
        agent: str(r.agent),
        task: str(r.task),
        model: modelRef(r.model, r.provider),
        state: running ? "running" : failed ? "error" : "done",
        seconds: typeof ms === "number" ? Math.round(ms / 1000) : undefined,
        output: str(r.finalOutput) || lastAssistantText(r.messages),
      };
    });
  const a = args(tool);
  const tasks = Array.isArray(a.tasks)
    ? a.tasks
    : Array.isArray(a.chain)
      ? a.chain
      : [a];
  return tasks.map((entry) => ({
    agent: str(obj(entry).agent) || "?",
    task: str(obj(entry).task),
    model: str(obj(entry).model) || str(a.model),
    state: tone === "running" ? "running" : tone === "error" ? "error" : "done",
    output: tone === "running" ? "" : outputText(tool),
  }));
}
const duration = (seconds: number) =>
  seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m${seconds % 60}s`;
function Lanes(_props3: { lanes: Lane[]; agentToolTranslations: Dict }) {
  let open: ReturnType<typeof createCollapse> | undefined;
  return (
    <ol class="agent-lanes">
      {
        <For each={_props3.lanes} keyed={false}>
          {(_item3) => {
            const meta = createMemo(() => {
              const lane = _item3();
              return lane.state === "running"
                ? _props3.agentToolTranslations.running
                : lane.state === "error"
                  ? _props3.agentToolTranslations.failed
                  : lane.seconds !== undefined
                    ? duration(lane.seconds)
                    : "";
            });
            const output = createCollapse(false);
            return (
              <li data-state={attributeValue(_item3().state)}>
                <button
                  type="button"
                  aria-expanded={attributeValue(output.expanded())}
                  disabled={!_item3().output}
                  onClick={() => {
                    // One output at a time: opening a lane closes the previous one.
                    const next = !output.expanded();
                    if (next && open !== output) open?.expand(false);
                    output.expand(next);
                    open = next ? output : undefined;
                  }}
                >
                  <span class="agent-state" aria-hidden="true">
                    {_item3().state === "running" ? (
                      <Spinner size={11} />
                    ) : (
                      <i />
                    )}
                  </span>
                  <span class="agent-name">@{_item3().agent}</span>
                  <span class="agent-task">{_item3().task}</span>
                  {_item3().model && (
                    <span class="agent-model">{_item3().model}</span>
                  )}
                  <span class="agent-meta">{meta()}</span>
                  <ChevronRight
                    size={13}
                    class="agent-chevron"
                    aria-hidden="true"
                  />
                </button>
                <div
                  class="ui-collapse"
                  data-motion={attributeValue(output.motion())}
                  inert={!output.expanded()}
                  onTransitionEnd={output.settle}
                >
                  <div>
                    {output.shown() && _item3().output && (
                      // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users need to scroll long child output.
                      <pre class="agent-output" tabindex={0}>
                        {_item3().output}
                      </pre>
                    )}
                  </div>
                </div>
              </li>
            );
          }}
        </For>
      }
    </ol>
  );
}

/** One row per child run: state dot, agent, task and time; output on demand. */
export function SubagentRenderer(_props4: ChatRendererProps<"tool">) {
  const translationDictionary = useTranslationDictionary();
  const agentToolTranslations = createMemo(
    () => translationDictionary().agentTools,
  );
  const tone = createMemo(() => status(_props4.data));
  const a = createMemo(() => args(_props4.data));
  // Management calls (status, stop, …) have no child runs to show.
  return (
    <Show
      when={!str(a().action)}
      fallback={
        <ToolRow
          icon={<Bot size={14} />}
          verb={agentToolTranslations().subagent}
          target={[str(a().action), str(a().agent)].filter(Boolean).join(" ")}
          state={_props4.data.state}
          status={tone()}
        >
          <ToolResultContent result={_props4.data.state?.result} />
        </ToolRow>
      }
    >
      {(_visible) => {
        const lanes = createMemo(() => lanesOf(_props4.data, tone()));
        const failed = createMemo(
          () => lanes().filter((lane) => lane.state === "error").length,
        );
        return (
          <ToolRow
            defaultOpen
            icon={<Bot size={14} />}
            verb={agentToolTranslations().subagent}
            target={lanes()
              .map((lane) => `@${lane.agent}`)
              .join(" · ")}
            meta={
              failed()
                ? agentToolTranslations().succeeded(
                    lanes().length - failed(),
                    lanes().length,
                  )
                : agentToolTranslations().allDone(lanes().length)
            }
            state={_props4.data.state}
            status={tone()}
          >
            <Lanes
              lanes={lanes()}
              agentToolTranslations={agentToolTranslations()}
            />
          </ToolRow>
        );
      }}
    </Show>
  );
}

/* ---------------- live child activity (pig-subagent) ---------------- */

/** The chat's session views, so agent tool rows can follow their child run live. */
export const SessionUIContext = createContext<
  Accessor<SessionUIState | undefined>
>(() => undefined);
type Activity = NonNullable<AgentRun["activity"]>;
const activityKey = (activity?: Activity) =>
  activity ? `${activity.kind}:${activity.id}` : "";
function runActivity(state: SessionUIState | undefined, runId: string) {
  if (!runId) return undefined;
  for (const { view } of state?.views ?? [])
    if (view.kind === "agents")
      for (const run of view.runs)
        if (run.id === runId && run.state.phase === "running")
          return run.activity;
}

/**
 * The child's current step, drawn with the regular chat renderers. A new step
 * slides in from below while the previous one leaves upward, in the same cell.
 */
export function AgentActivity(props: { activity?: Activity }) {
  const translationDictionary = useTranslationDictionary();
  const current = createMemo(() => props.activity, {
    equals: (a, b) => activityKey(a) === activityKey(b),
  });
  const [items, setItems] = createSignal<
    { key: string; activity: Activity; leaving: boolean }[]
  >([]);
  createEffect(current, (next) => {
    const key = activityKey(next);
    setItems((previous) => [
      // Keep at most one leaving step; reduced motion never fires animationend.
      ...previous
        .filter((item) => !item.leaving && item.key !== key)
        .map((item) => ({ ...item, leaving: true })),
      ...(next ? [{ key, activity: next, leaving: false }] : []),
    ]);
  });
  return (
    <Show when={items().length}>
      <div class="tool-group-body agent-activity" inert>
        <For each={items()} keyed={(item) => item.key}>
          {(item) => (
            <div
              class="agent-activity-step"
              data-leaving={attributeValue(item().leaving)}
              onAnimationEnd={(event) => {
                if (event.target !== event.currentTarget || !item().leaving)
                  return;
                const key = item().key;
                // A successor's enter delay hangs on this sibling; it goes at the next change.
                setItems((all) =>
                  all.at(-1)?.key === key
                    ? all.filter((other) => other.key !== key)
                    : all,
                );
              }}
            >
              {(() => {
                const step = item().activity;
                return step.kind === "tool" ? (
                  <ToolBlock
                    call={{
                      id: step.id,
                      name: step.name,
                      arguments: step.arguments,
                    }}
                    live
                  />
                ) : step.kind === "thinking" ? (
                  <ThinkingBlock text="" label="" active />
                ) : (
                  <div class="thinking active">
                    <MessageSquareText size={14} />
                    <span class="thinking-shimmer">
                      {translationDictionary()["Responding…"]}
                    </span>
                  </div>
                );
              })()}
            </div>
          )}
        </For>
      </div>
    </Show>
  );
}

/* ---------------- spawn_agent … (pi-codex-subagents) ---------------- */

const CODEX_AGENT_TOOLS = new Set([
  "spawn_agent",
  "wait_agent",
  "wait_all_agents",
  "list_agents",
  "read_agent_response",
  "send_message",
  "interrupt_agent",
]);
function outputJson(tool: Tool): Value {
  try {
    return obj(JSON.parse(outputText(tool)));
  } catch {
    return {}; // Truncated output; the raw text is shown instead.
  }
}
function agentLane(entry: unknown): Lane {
  const e = obj(entry);
  const state = str(e.status) || str(e.agent_status);
  return {
    agent: str(e.task_name) || str(e.agent_name) || str(e.agentName),
    task: "",
    state:
      state === "running" || state === "starting"
        ? "running"
        : state === "failed" || state === "interrupted"
          ? "error"
          : "done",
    output:
      str(e.final_response) ||
      str(e.finalResponse) ||
      str(e.error) ||
      str(e.summary),
  };
}
const mention = (name: unknown) => (str(name) ? `@${str(name)}` : "");
const targets = (value: unknown) =>
  Array.isArray(value) ? value.map(mention).filter(Boolean).join(" · ") : "";

/** Codex-style agent tools: one row each, child results as agent lanes. */
export function CodexAgentRenderer(_props5: ChatRendererProps<"tool">) {
  const translationDictionary = useTranslationDictionary();
  const agentToolTranslations = createMemo(
    () => translationDictionary().agentTools,
  );
  const tone = createMemo(() => status(_props5.data));
  const a = createMemo(() => args(_props5.data));
  const d = createMemo(() => details(_props5.data));
  const name = createMemo(() => _props5.data.call.name);
  const done = createMemo(() => tone() === "done");
  const sessionUI = useContext(SessionUIContext);
  const activity = createMemo(() =>
    name() === "spawn_agent" || name() === "send_message"
      ? runActivity(sessionUI(), str(d().run_id))
      : undefined,
  );
  const view = createMemo(() => {
    const input = a(),
      info = d(),
      tool = _props5.data,
      dictionary = agentToolTranslations();
    let target = mention(input.target),
      meta = "",
      prompt = "";
    let lanes: Lane[] = [];
    if (name() === "spawn_agent") {
      target = [
        mention(input.task_name || info.task_name),
        modelRef(info.modelId, info.provider) || str(input.model),
      ]
        .filter(Boolean)
        .join(" · ");
      meta = [str(input.agent_type), str(info.thinking) || str(input.thinking)]
        .filter(Boolean)
        .join(" · ");
      prompt = str(input.message);
    } else if (name() === "send_message") {
      meta =
        info.delivery === "steer"
          ? dictionary.steered
          : info.delivery
            ? dictionary.newTurn
            : "";
      prompt = str(input.message);
    } else if (name() === "interrupt_agent") {
      meta =
        dictionary.statuses[str(info.previous_status)] ??
        str(info.previous_status);
    } else if (name() === "wait_agent") {
      target = targets(input.targets) || dictionary.anyAgent;
      const event = info.run_id ? info : outputJson(tool).event,
        agents = info.agents;
      if (event) lanes = [agentLane(event)];
      else if (Array.isArray(agents)) lanes = agents.map(agentLane);
    } else if (name() === "wait_all_agents") {
      target = targets(input.targets) || dictionary.allAgents;
      const responses = outputJson(tool).responses;
      if (Array.isArray(responses)) lanes = responses.map(agentLane);
    } else if (name() === "read_agent_response") {
      const response = outputJson(tool);
      if (response.agent_name) lanes = [agentLane(response)];
    } else if (name() === "list_agents") {
      const rows = obj(tool.state?.result).details,
        agents = info.agents,
        total = info.total;
      if (Array.isArray(rows)) lanes = rows.map(agentLane);
      else if (Array.isArray(agents)) lanes = agents.map(agentLane);
      if (typeof total === "number") meta = dictionary.agents(total);
    }
    return { target, meta, lanes, prompt };
  });
  return (
    <>
      <ToolRow
        defaultOpen={done() && view().lanes.length > 0}
        icon={<Bot size={14} />}
        verb={agentToolTranslations().agentVerbs[name()] ?? name()}
        target={view().target}
        meta={view().meta}
        state={_props5.data.state}
        status={tone()}
      >
        {done() && view().lanes.length ? (
          <Lanes
            lanes={view().lanes}
            agentToolTranslations={agentToolTranslations()}
          />
        ) : done() && view().prompt ? (
          <blockquote class="agent-prompt">{view().prompt}</blockquote>
        ) : (
          <ToolResultContent result={_props5.data.state?.result} />
        )}
      </ToolRow>
      <AgentActivity activity={activity()} />
    </>
  );
}

/* ---------------- schedule_prompt (pi-schedule-prompt) ---------------- */

/** Common cron shapes in plain words; anything else stays the expression. */
export function cadence(
  type: string,
  schedule: string,
  agentToolTranslations: Dict,
): string {
  if (!schedule) return "";
  if (type === "interval") return agentToolTranslations.every(schedule);
  if (type === "once") return agentToolTranslations.once(schedule);
  const daily = /^(?:0 )?(\d{1,2}) (\d{1,2}) \* \* \*$/.exec(schedule);
  if (daily)
    return agentToolTranslations.daily(
      `${daily[2]}:${String(daily[1]).padStart(2, "0")}`,
    );
  return schedule;
}
type Job = {
  enabled: boolean;
  name: string;
  id: string;
  type: string;
  schedule: string;
  prompt: string;
  next?: string;
  status: string;
};
/** Parses the `list` action text of pi-schedule-prompt 0.5. */
export function parseJobs(output: string): Job[] {
  const jobs: Job[] = [];
  for (const line of output.split("\n")) {
    const head = /^(\S) (.+) \(([\w-]+)\)$/.exec(line);
    if (head && !line.startsWith(" ")) {
      jobs.push({
        enabled: head[1] === "✓",
        name: head[2] ?? "",
        id: head[3] ?? "",
        type: "",
        schedule: "",
        prompt: "",
        status: "pending",
      });
      continue;
    }
    const job = jobs.at(-1);
    const field = line.trim();
    if (!job) continue;
    const typed = /^Type: (\S+) \| Schedule: (.+)$/.exec(field);
    if (typed) {
      job.type = typed[1] ?? "";
      job.schedule = typed[2] ?? "";
    } else if (field.startsWith("Prompt: ")) job.prompt = field.slice(8);
    else if (/^(Last|Never)/.test(field))
      job.next = /Next: (.+)$/.exec(field)?.[1]?.trim();
    else {
      const runs = /^Runs: \d+ \| Status: (\w+)/.exec(field);
      if (runs) job.status = runs[1] ?? "pending";
    }
  }
  return jobs;
}
function JobList(_props6: { jobs: Job[]; agentToolTranslations: Dict }) {
  return (
    <ul class="agent-jobs">
      {
        <For each={_props6.jobs} keyed={(job) => job.id}>
          {(_item4, _index4) => {
            const meta = createMemo(() => {
              const job = _item4();
              return !job.enabled
                ? _props6.agentToolTranslations.paused
                : job.status === "error"
                  ? _props6.agentToolTranslations.failed
                  : job.next
                    ? _props6.agentToolTranslations.next(job.next)
                    : "";
            });
            return (
              <li
                data-enabled={attributeValue(_item4().enabled)}
                data-status={attributeValue(_item4().status)}
              >
                {_item4().type === "interval" ? (
                  <Repeat size={13} aria-hidden="true" />
                ) : (
                  <CalendarClock size={13} aria-hidden="true" />
                )}
                <span class="agent-job-name">{_item4().name}</span>
                <code class="agent-cadence">
                  {cadence(
                    _item4().type,
                    _item4().schedule,
                    _props6.agentToolTranslations,
                  )}
                </code>
                <span class="agent-meta">{meta()}</span>
                <small class="agent-job-prompt">{_item4().prompt}</small>
              </li>
            );
          }}
        </For>
      }
    </ul>
  );
}

/** A regular tool row: the action and cadence in the summary, prompt inside. */
export function SchedulePromptRenderer(_props7: ChatRendererProps<"tool">) {
  const translationDictionary = useTranslationDictionary();
  const agentToolTranslations = createMemo(
    () => translationDictionary().agentTools,
  );
  const tone = createMemo(() => status(_props7.data));
  const a = createMemo(() => args(_props7.data));
  const action = createMemo(() => str(a().action) || "add");
  const jobs = createMemo(() =>
    action() === "list" ? parseJobs(outputText(_props7.data)) : [],
  );
  const prompt = createMemo(() => str(a().prompt));
  return (
    <ToolRow
      defaultOpen={tone() === "done" && (jobs().length > 0 || !!prompt())}
      icon={<CalendarClock size={14} />}
      verb={agentToolTranslations().actions[action()] ?? action()}
      target={action() === "list" ? "" : str(a().name) || str(a().jobId)}
      meta={
        action() === "list"
          ? agentToolTranslations().jobs(jobs().length)
          : cadence(
              str(a().type) || "cron",
              str(a().schedule),
              agentToolTranslations(),
            )
      }
      state={_props7.data.state}
      status={tone()}
    >
      {tone() !== "done" ? (
        <ToolResultContent result={_props7.data.state?.result} />
      ) : action() === "list" && jobs().length ? (
        <JobList
          jobs={jobs()}
          agentToolTranslations={agentToolTranslations()}
        />
      ) : prompt() ? (
        <blockquote class="agent-prompt">{prompt()}</blockquote>
      ) : (
        <ToolResultContent result={_props7.data.state?.result} />
      )}
    </ToolRow>
  );
}
const named =
  (name: string) =>
  (data: Tool): boolean =>
    !data.card && data.call.name === name;
export const askUserRenderer: ChatRenderer<"tool"> = {
  id: "builtin:pi-ask-user",
  kind: "tool",
  match: named("ask_user"),
  component: AskUserRenderer,
};
export const subagentRenderer: ChatRenderer<"tool"> = {
  id: "builtin:pi-subagents",
  kind: "tool",
  match: named("subagent"),
  component: SubagentRenderer,
};
export const codexAgentRenderer: ChatRenderer<"tool"> = {
  id: "builtin:pi-codex-subagents",
  kind: "tool",
  match: (data) => !data.card && CODEX_AGENT_TOOLS.has(data.call.name),
  component: CodexAgentRenderer,
};
export const schedulePromptRenderer: ChatRenderer<"tool"> = {
  id: "builtin:pi-schedule-prompt",
  kind: "tool",
  match: named("schedule_prompt"),
  component: SchedulePromptRenderer,
};
