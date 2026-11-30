import { createMemo, createSignal, For } from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { Button } from "../../mainview/primitives/Button";
import { SessionPanel } from "../../mainview/SessionPanel";
import { PrimitiveSpecimen } from "../design-system/PrimitiveSpecimen";
import {
  activityFixture,
  installPreview,
  type PreviewArgs,
  previewArgTypes,
  previewDefaults,
  supportedExtensionsFixture,
} from "./fixtures";
import { PreviewTheme } from "./Previews";

const meta = {
  title: "Design System/Domain/SessionPanel",
  parameters: { gallery: true },
  args: previewDefaults,
  argTypes: previewArgTypes,
  beforeEach: ({ args }) => installPreview(args),
  render: (args) => (
    <PreviewTheme args={args}>
      <PanelSample />
    </PreviewTheme>
  ),
} satisfies Meta<PreviewArgs>;
export default meta;

const samples = [
  { label: "作業の進捗", fixture: activityFixture, tab: undefined },
  {
    label: "対応拡張の件数",
    fixture: supportedExtensionsFixture,
    tab: undefined,
  },
  {
    label: "実行中のサブエージェント",
    fixture: supportedExtensionsFixture,
    tab: "tasks",
  },
  {
    label: "予約プロンプト",
    fixture: supportedExtensionsFixture,
    tab: "schedule",
  },
] as const;

function PanelSample() {
  const [selection, select] = createSignal({ index: 0, revision: 0 });
  const panel = createMemo(() => {
    const { index, revision } = selection(),
      sample = samples[index];
    return {
      label: sample.label,
      tab: sample.tab,
      state: sample.fixture(`standalone-activity-${revision}`),
    };
  });
  const variants = samples.map(({ label }, next) => ({
    label,
    sample: (
      <Button
        aria-label={`${label}の見本を表示`}
        aria-pressed={selection().index === next ? "true" : "false"}
        onClick={() =>
          select((current) => ({ index: next, revision: current.revision + 1 }))
        }
      >
        表示
      </Button>
    ),
  }));
  return (
    <PrimitiveSpecimen
      layer="Domain"
      wide
      title="SessionPanel"
      intro="Composerの件数チップから、作業の進捗・サブエージェント・予約を開きます。"
      context={panel().label}
      variants={variants}
    >
      <div class="current-ui-activity-anchor">
        <div class="composer current-ui-activity-composer">
          <div class="composer-toolbar">
            <div class="composer-session">
              <For
                each={[panel()]}
                keyed={(current) => current.state.generation}
              >
                {(current) => (
                  <SessionPanel
                    state={current().state}
                    sessionId={current().state.generation}
                    initialTab={current().tab}
                    onAction={async () => {}}
                    onReload={async () => {}}
                  />
                )}
              </For>
            </div>
          </div>
        </div>
      </div>
    </PrimitiveSpecimen>
  );
}

export const States: StoryObj<typeof meta> = { name: "SessionPanel" };
