import { createMemo, For } from "solid-js";
import { ContextIndicator } from "../../mainview/ContextIndicator";
import { EffortChip } from "../../mainview/EffortChip";
import ArrowUp from "@lucide/solid/icons/arrow-up";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import { ProviderIcon } from "../../mainview/ProviderIcon";
import { effortLabels } from "../../shared/effort";
import type { Effort } from "../../shared/rpc-schema";
import "./model-trigger.css";

/** Representative level sets from the pi catalog after `effortOptions`. */
type EffortLevels = readonly [Effort, ...Effort[]];
export const presets = {
  gpt: {
    label: "GPT-5.4（off〜xhigh, 5段）",
    provider: "openai",
    model: "GPT-5.4",
    levels: ["off", "low", "medium", "high", "xhigh"],
  },
  claude: {
    label: "Claude Opus 5.5（low〜max, 5段）",
    provider: "anthropic",
    model: "Claude Opus 5.5",
    levels: ["low", "medium", "high", "xhigh", "max"],
  },
  deepseek: {
    label: "DeepSeek V4.1 Flash（off / high / max）",
    provider: "deepseek",
    model: "DeepSeek V4.1 Flash",
    levels: ["off", "high", "max"],
  },
  glm: {
    label: "GLM-5.3（low / high / max）",
    provider: "zai",
    model: "GLM-5.3",
    levels: ["low", "high", "max"],
  },
  pair: {
    label: "DeepSeek V4 Pro（high / max）",
    provider: "opencode",
    model: "DeepSeek V4 Pro",
    levels: ["high", "max"],
  },
  full: {
    label: "Claude Haiku 5.5 on Bedrock（全7段）",
    provider: "amazon-bedrock",
    model: "Claude Haiku 5.5",
    levels: ["off", "minimal", "low", "medium", "high", "xhigh", "max"],
  },
} satisfies Record<
  string,
  { label: string; provider: string; model: string; levels: EffortLevels }
>;
type PresetKey = keyof typeof presets;
export type TriggerArgs = { preset: PresetKey; effort: Effort };

const canonical: Effort[] = [
  "off",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];
/** Story controls may choose a level the preset does not offer. */
function clamp(effort: Effort, levels: EffortLevels): Effort {
  const at = canonical.indexOf(effort);
  return levels.reduce(
    (closest, candidate) =>
      Math.abs(canonical.indexOf(candidate) - at) <
      Math.abs(canonical.indexOf(closest) - at)
        ? candidate
        : closest,
    levels[0],
  );
}

/** Preview shell only; provider, context and effort use the shipped components. */
export function ModelTriggerPreview(props: TriggerArgs) {
  const selectedPreset = createMemo(() => presets[props.preset]);
  const value = createMemo(() => clamp(props.effort, selectedPreset().levels));
  const title = createMemo(
    () => `${selectedPreset().model} / ${effortLabels[value()]}`,
  );
  return (
    <div class="composer mt-composer">
      <div class="mt-text">メッセージを入力…</div>
      <div class="composer-toolbar">
        <div class="composer-pickers">
          <ContextIndicator />
          <button
            type="button"
            class="picker-trigger"
            title={title()}
            aria-label={title()}
          >
            <ProviderIcon provider={selectedPreset().provider} size={12} />
            <span class="picker-model-label">{selectedPreset().model}</span>
            <EffortChip levels={selectedPreset().levels} effort={value()} />
            <ChevronDown size={12} />
          </button>
        </div>
        <div class="send-controls">
          <button type="button" class="send-button" aria-label="送信">
            <ArrowUp size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

/** Keep all offered levels visible for checking sparse sets and fixed label widths. */
const presetEntries: [string, (typeof presets)[PresetKey]][] =
  Object.entries(presets);
export function EffortLevelsPreview() {
  return (
    <div class="mt-levels">
      <For each={presetEntries} keyed={(entry) => entry[0]}>
        {(entry) => (
          <section>
            <h3>{entry()[1].label}</h3>
            <div class="mt-level-row">
              <For each={entry()[1].levels}>
                {(level) => (
                  <span class="mt-cell" title={effortLabels[level]}>
                    <EffortChip levels={entry()[1].levels} effort={level} />
                    <span class="sr-only">{effortLabels[level]}</span>
                  </span>
                )}
              </For>
            </div>
          </section>
        )}
      </For>
    </div>
  );
}
