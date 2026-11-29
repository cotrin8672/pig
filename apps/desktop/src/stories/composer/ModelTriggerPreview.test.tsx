import { expect, test } from "bun:test";
import { renderMarkup } from "../../../scripts/ssr-markup";
import { effortLabels } from "../../shared/effort";
import type { Effort } from "../../shared/rpc-schema";
import {
  EffortLevelsPreview,
  ModelTriggerPreview,
  presets,
} from "./ModelTriggerPreview";

test("preset controls clamp to the closest offered effort and retain first-offered ties", () => {
  const cases: [keyof typeof presets, Effort, Effort][] = [
    ["gpt", "max", "xhigh"],
    ["claude", "off", "low"],
    ["deepseek", "medium", "high"],
    ["glm", "medium", "low"],
    ["pair", "minimal", "high"],
    ["full", "minimal", "minimal"],
  ];
  for (const [preset, effort, expected] of cases) {
    const markup = renderMarkup(() => (
      <ModelTriggerPreview preset={preset} effort={effort} />
    ));
    expect(markup).toContain(
      `aria-label="${presets[preset].model} / ${effortLabels[expected]}"`,
    );
  }
});

test("all offered effort samples remain in the comparison", () => {
  const markup = renderMarkup(() => <EffortLevelsPreview />);
  const count = Object.values(presets).reduce(
    (total, preset) => total + preset.levels.length,
    0,
  );
  expect(markup.match(/class="mt-cell"/g)).toHaveLength(count);
  for (const preset of Object.values(presets))
    expect(markup).toContain(preset.label);
});
