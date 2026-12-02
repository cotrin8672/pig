/** @jsxImportSource @solidjs/web */

import { createSignal, For } from "solid-js";
import type { Meta } from "storybook-solidjs-vite";
import {
  type DockVariant,
  SidebarWithDock,
  UsageDisplaySetting,
  UsageDock,
} from "./UsageDock";
import { UsagePage } from "./UsagePreviews";
import { type UsageDisplay, type UsageEntry, usage } from "./usage-data";
export default {
  title: "Providers/Usage Meter",
  parameters: {
    gallery: true,
  },
} satisfies Meta;
const healthy: UsageEntry[] = usage.filter((e) =>
  ["codex-2", "openrouter", "mistral"].includes(e.key),
);
type Args = {
  display: UsageDisplay;
};
const displayArg = {
  args: {
    display: "remaining",
  } as Args,
  argTypes: {
    display: {
      control: "inline-radio" as const,
      options: ["remaining", "used"],
      name: "使用量の表示",
    },
  },
};
export const Overview = () => {
  const [display, setDisplay] = createSignal<UsageDisplay>("remaining");
  return (
    <div class="usage-root">
      <section>
        <h2>サイドバー常設の使用量（1行=1アカウント）</h2>
        <p>
          取得経路がないProviderは表示しません。リセットは言語に関係なく
          1日以内なら「1h
          12m」「45m」「12s」、それ以降は「12/1」。正確な日時は行にマウスを乗せると表示されます。
        </p>
        <UsageDisplaySetting value={display()} onChange={setDisplay} />
        <div class="ud-stage">
          <SidebarWithDock display={display()} />
          <SidebarWithDock entries={healthy} display={display()} />
          <SidebarWithDock collapsed display={display()} />
        </div>
      </section>
    </div>
  );
};
export const Dock = {
  name: "Dock / all providers",
  ...displayArg,
  render: (props: Args) => {
    return (
      <div
        style={{
          width: `${240}px`,
        }}
      >
        <UsageDock display={props.display} />
      </div>
    );
  },
};
const ideas: {
  variant: DockVariant;
  title: string;
  note: string;
}[] = [
  {
    variant: "bars",
    title: "現在",
    note: "容量だけ。時間はリセット列の文字で",
  },
  {
    variant: "nested",
    title: "A. 入れ子",
    note: "薄い外側=リセットまでの時間、内側の線=容量。高さ5px",
  },
  {
    variant: "tick",
    title: "B. 目盛り",
    note: "線=容量、縦の目盛り=リセットまでの時間。線が目盛りより短い=リセット前に尽きそう",
  },
  {
    variant: "ring",
    title: "C. 二重リング",
    note: "外周=時間、内周=容量。コンテキスト表示の円と同系統",
  },
];

/** Same 20px rows and 30px bar column; only the bar drawing differs. */
export const CompactIdeas = {
  name: "Ideas / time in the bar",
  ...displayArg,
  render: (props: Args) => {
    return (
      <div class="ud-ideas">
        <For each={ideas} keyed={(idea) => idea.variant}>
          {(item) => (
            <figure>
              <figcaption>
                <strong>{item().title}</strong>
                <span>{item().note}</span>
              </figcaption>
              <UsageDock display={props.display} variant={item().variant} />
            </figure>
          )}
        </For>
      </div>
    );
  },
};

/** Double ring at a few sizes, inside the real sidebar width. */
export const RingSizes = {
  name: "Ideas / ring sizes",
  ...displayArg,
  render: (props: Args) => {
    return (
      <div class="ud-ideas">
        <For
          each={[
            {
              size: 13,
              note: "今の案（行20px）",
            },
            {
              size: 16,
              note: "行20pxのまま",
            },
            {
              size: 18,
              note: "行22px",
            },
            {
              size: 20,
              note: "行24px",
            },
          ]}
          keyed={({ size, note }) => size}
        >
          {(item) => (
            <figure>
              <figcaption>
                <strong>{item().size}px</strong>
                <span>{item().note}</span>
              </figcaption>
              <UsageDock
                display={props.display}
                variant="ring"
                ringSize={item().size}
              />
            </figure>
          )}
        </For>
      </div>
    );
  },
};
export const DockCollapsed = {
  name: "Dock / collapsed",
  ...displayArg,
  render: (props: Args) => {
    return (
      <div
        style={{
          width: `${240}px`,
        }}
      >
        <UsageDock collapsed display={props.display} />
      </div>
    );
  },
};
export const Setting = {
  name: "Settings / usage display",
  render: () => {
    const [display, setDisplay] = createSignal<UsageDisplay>("remaining");
    return (
      <div class="usage-root">
        <UsageDisplaySetting value={display()} onChange={setDisplay} />
        <div
          style={{
            width: `${240}px`,
          }}
        >
          <UsageDock display={display()} />
        </div>
      </div>
    );
  },
};
export const Sidebar = {
  name: "Sidebar",
  ...displayArg,
  render: (props: Args) => {
    return <SidebarWithDock display={props.display} />;
  },
};
export const Page = {
  name: "Detail page",
  ...displayArg,
  render: (props: Args) => {
    return (
      <div class="usage-root">
        <UsagePage display={props.display} />
      </div>
    );
  },
};
