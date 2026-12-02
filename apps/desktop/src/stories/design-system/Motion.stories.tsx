/** @jsxImportSource @solidjs/web */

import { For } from "solid-js";
import type { Meta } from "storybook-solidjs-vite";
import "./catalog.css";
export default {
  title: "Design System/Foundations/Motion",
  parameters: {
    gallery: true,
  },
} satisfies Meta;
const motions = [
  {
    label: "完了の合図",
    description:
      "コピーが成功したときだけチェックを120msで0.6倍から等倍に戻します。押す位置は動かさず、通常アイコンに戻るときは動かしません。",
    stories: [["CopyButton", "design-system-patterns-copybutton--states"]],
  },
  {
    label: "ドロップダウン",
    description:
      "アプリ全体の開閉は120ms。候補・操作の一覧は0.97倍から等倍へフェードインし、モデル・PC／Project・通知は逆向きに閉じます。Selectと操作メニューの閉鎖はフェードのみです。",
    stories: [
      ["Select", "design-system-primitives-select--states"],
      ["ActionsMenu", "design-system-patterns-actionsmenu--states"],
      ["ModelPicker", "component-model-picker--default"],
      ["PC / Project", "design-system-domain-new-chat-target--default"],
      ["NotificationCenter", "design-system-domain-notificationcenter--states"],
    ],
  },
  {
    label: "折り畳み",
    description:
      "使用量一覧はサイドバーと同じ120msで高さを伸縮し、矢印も回転します。閉じ終わるまで内容を残し、途中で開き直しても同じ一覧を維持します。",
    stories: [
      ["ProviderUsageView", "design-system-domain-providerusageview--states"],
    ],
  },
  {
    label: "押下と切り替え",
    description:
      "ボタンはホバーでは動かず、押すと96%に縮みます。Switchは100ms、SegmentedControlの選択表示は120msで切り替わります。",
    stories: [
      ["Button", "design-system-primitives-button--states"],
      ["Switch", "design-system-primitives-switch--states"],
      ["SegmentedControl", "design-system-primitives-segmentedcontrol--states"],
    ],
  },
] as const;
export const Overview = {
  name: "Motion",
  render: () => (
    <main class="ds-review">
      <header class="ds-review-header">
        <small class="ds-review-kicker">Design system / Foundations</small>
        <h1>Motion</h1>
        <p>
          Snappy Motionを基にした本番の動き。リンク先で操作して確認できます。
        </p>
      </header>
      <dl class="ds-review-table">
        <For each={motions} keyed={({ label, description, stories }) => label}>
          {(item) => (
            <div>
              <dt>{item().label}</dt>
              <dd>
                {item().description}
                <div class="ds-review-inline">
                  <For each={item().stories} keyed={([name, id]) => id}>
                    {(item) => (
                      <a
                        class="underline"
                        href={`./?path=/story/${item()[1]}`}
                        target="_top"
                      >
                        {item()[0]}
                      </a>
                    )}
                  </For>
                </div>
              </dd>
            </div>
          )}
        </For>
      </dl>
      <p class="ds-review-note">
        動きを減らす設定ではアニメーションを止め、状態の切り替えは即時に行います。
        退場中の面は操作できず、モデル・PC／Projectの候補は退場後に破棄します。
      </p>
    </main>
  ),
};
