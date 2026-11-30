import { createEffect, createSignal, onCleanup } from "solid-js";
import type { Meta } from "storybook-solidjs-vite";
import { ModelPicker } from "../../mainview/ModelPicker";
import { useStore } from "../../mainview/store";
import { TooltipLayer } from "../../mainview/Tooltip";

import { installPreview, previewDefaults } from "./fixtures";
import { PreviewTheme } from "./Previews";

export default {
  id: "component-model-picker",
  title: "Design System/Domain/ModelPicker",
  parameters: { gallery: true },
  beforeEach: () => installPreview(previewDefaults),
} satisfies Meta;

function PickerExample() {
  const [paneWidth, setWidth] = createSignal<number>();
  const snapshot = useStore((state) => state.snapshots[state.active ?? ""]);
  let anchor: HTMLDivElement | undefined;
  onCleanup(() => {
    anchor = undefined;
  });
  createEffect(paneWidth, (width) => {
    if (width) {
      const picker = anchor?.querySelector("details");
      if (picker) picker.open = true;
    }
  });
  return (
    <TooltipLayer>
      <section class="current-ui-unit">
        <header>
          <h1>モデル選択</h1>
          <p>本番のModelPickerです。選択はサンプル内だけに反映します。</p>
          <label>
            表示幅{" "}
            <select
              value={paneWidth() ?? 0}
              onChange={(event) =>
                setWidth(Number(event.currentTarget.value) || undefined)
              }
            >
              <option value={0}>通常</option>
              <option value={380}>380px</option>
              <option value={280}>280px</option>
            </select>
          </label>
        </header>
        <div
          ref={(element) => {
            anchor = element;
          }}
          class={`current-ui-model-anchor${paneWidth() ? " pane-view" : ""}`}
          style={
            paneWidth()
              ? { width: `${paneWidth()}px`, "max-width": "100%" }
              : undefined
          }
        >
          <div class="composer">
            <div class="composer-toolbar">
              <ModelPicker snapshot={snapshot()} />
            </div>
          </div>
        </div>
      </section>
    </TooltipLayer>
  );
}

export const Default = {
  name: "ModelPicker",
  render: () => (
    <PreviewTheme args={previewDefaults}>
      <PickerExample />
    </PreviewTheme>
  ),
};
