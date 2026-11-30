/** @jsxImportSource @solidjs/web */

import type { JSX } from "@solidjs/web";
import { createSignal, For, onCleanup } from "solid-js";
import type { Meta } from "storybook-solidjs-vite";
import type {
  AgentRun,
  SessionUIState,
} from "../../../../../packages/config/src";
import {
  AgentActivity,
  CodexAgentRenderer,
  SessionUIContext,
} from "../../mainview/AgentToolRenderers";
import { DisclosureScope } from "../../mainview/patterns/LazyDetails";
import { ToolBlock } from "../../mainview/ToolBlock";
import { TooltipLayer } from "../../mainview/Tooltip";
import { PrimitiveSpecimen } from "../design-system/PrimitiveSpecimen";
import { StoryTurn } from "../StoryTurn";
import type { Tool } from "./tool-fixture";

type Activity = NonNullable<AgentRun["activity"]>;
const steps: Activity[] = [
  { kind: "thinking", id: "m1" },
  { kind: "tool", id: "t1", name: "ls", arguments: { path: "src" } },
  {
    kind: "tool",
    id: "t2",
    name: "grep",
    arguments: { pattern: "createChild", path: "src" },
  },
  { kind: "thinking", id: "m2" },
  {
    kind: "tool",
    id: "t3",
    name: "read",
    arguments: { path: "src/child.ts", offset: 40, limit: 60 },
  },
  { kind: "tool", id: "t4", name: "find", arguments: { pattern: "*.test.ts" } },
  { kind: "thinking", id: "m3" },
  { kind: "responding", id: "m3" },
];

/** pig-subagent's spawn_agent result: accepted, the child keeps running. */
const spawn = (task: string, runId: string): Tool => {
  const details = {
    agent_id: `agent-${runId}`,
    task_name: task,
    run_id: runId,
    child_session_id: `child-${runId}`,
    status: "running",
  };
  return {
    call: {
      id: `spawn-${runId}`,
      name: "spawn_agent",
      arguments: { task_name: task, message: `${task} を調べて報告して。` },
    },
    live: false,
    state: {
      status: "done",
      result: {
        content: [{ type: "text", text: JSON.stringify(details) }],
        details,
      },
    },
  };
};
const tools = [
  spawn("Native fixture migration: provider and login", "a"),
  spawn("Native migration audit: composer draft and editor", "b"),
];

/** Session views as the pig-subagent adapter publishes them, stepping on a timer. */
function LiveRuns(props: { children: JSX.Element }) {
  const [tick, setTick] = createSignal(0);
  const timer = setInterval(() => setTick((n) => n + 1), 1600);
  onCleanup(() => clearInterval(timer));
  const state = (): SessionUIState => ({
    generation: "story",
    commands: [],
    keymaps: [],
    diagnostics: [],
    views: [
      {
        adapterId: "pig:native-subagents",
        revision: tick(),
        view: {
          kind: "agents",
          id: "subagents",
          title: "Subagents",
          source: {
            label: "pig-subagent",
            scope: { kind: "session", id: "story" },
            freshness: "live",
          },
          runs: ["a", "b"].map((id, lane) => {
            // The second lane is offset, and finishes every other cycle.
            const at = tick() + lane * 3;
            const done = lane === 1 && Math.floor(at / steps.length) % 2 === 1;
            return {
              id,
              title: id,
              state: done
                ? { phase: "finished", outcome: "success" }
                : { phase: "running" },
              activity: done ? undefined : steps[at % steps.length],
            };
          }),
        },
      },
    ],
  });
  return <SessionUIContext value={state}>{props.children}</SessionUIContext>;
}

export default {
  title: "ChatRenderer/Extensions/AgentActivity",
  component: AgentActivity,
  parameters: { gallery: true },
} satisfies Meta<typeof AgentActivity>;

export const Live = {
  name: "AgentActivity",
  render: () => (
    <TooltipLayer>
      <LiveRuns>
        <PrimitiveSpecimen
          layer="ChatRenderer"
          title="AgentActivity"
          intro="起動済みサブエージェントがいま何をしているかを、通常のツール行・Thinking 表示でその場に1行で示します。ステップが変わると下から入れ替わります。"
          context="会話内の spawn_agent"
        >
          <StoryTurn>
            <For each={tools}>
              {(tool) => (
                <DisclosureScope id={`tool:${tool.call.id}`}>
                  <CodexAgentRenderer
                    data={tool}
                    DefaultRenderer={() => <ToolBlock {...tool} />}
                  />
                </DisclosureScope>
              )}
            </For>
          </StoryTurn>
        </PrimitiveSpecimen>
      </LiveRuns>
    </TooltipLayer>
  ),
};
