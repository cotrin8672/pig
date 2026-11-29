/** @jsxImportSource @solidjs/web */

import type { Meta } from "@pig/storybook-solid";
import { For } from "solid-js";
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
      "候補・操作の一覧は140msでフェードインしながら0.97倍から等倍へ。閉じるときは80msのフェードアウトのみです。",
    stories: [
      ["Select", "design-system-primitives-select--states"],
      ["ActionsMenu", "design-system-patterns-actionsmenu--states"],
      ["ModelPicker", "component-model-picker--default"],
      ["PC / Project", "design-system-domain-new-chat-target--default"],
      ["NotificationCenter", "design-system-domain-notificationcenter--states"],
    ],
  },
  {
    label: "押下と切り替え",
    description:
      "ボタンはホバーでは動かず、押すと96%に縮みます。Switchは100ms、SegmentedControlの選択表示は140msで切り替わります。",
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
        {
          <For
            each={motions}
            keyed={({ label, description, stories }) => label}
          >
            {(_item2, _index2) => (
              <div>
                <dt>{_item2().label}</dt>
                <dd>
                  {_item2().description}
                  <div class="ds-review-inline">
                    {
                      <For each={_item2().stories} keyed={([name, id]) => id}>
                        {(_item, _index) => (
                          <a
                            class="underline"
                            href={`./?path=/story/${_item()[1]}`}
                            target="_top"
                          >
                            {_item()[0]}
                          </a>
                        )}
                      </For>
                    }
                  </div>
                </dd>
              </div>
            )}
          </For>
        }
      </dl>
      <p class="ds-review-note">
        動きを減らす設定ではアニメーションを止め、状態の切り替えは即時に行います。
        退場中の面は操作できず、モデル・PC／Projectの候補は退場後に破棄します。
      </p>
    </main>
  ),
};
