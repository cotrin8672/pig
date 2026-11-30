/** @jsxImportSource @solidjs/web */

import { createSignal } from "solid-js";
import type { Meta } from "storybook-solidjs-vite";
import { Trash2 } from "../../mainview/lucide";
import { IconConfirmButton } from "../../mainview/patterns/IconConfirmButton";
import { PrimitiveSpecimen } from "./PrimitiveSpecimen";
export default {
  title: "Design System/Patterns/IconConfirmButton",
  component: IconConfirmButton,
  parameters: {
    gallery: true,
  },
} satisfies Meta<typeof IconConfirmButton>;
const trash = () => <Trash2 size={14} aria-hidden="true" />;
export const Default = {
  name: "IconConfirmButton",
  render: function Example() {
    const [count, setCount] = createSignal(0);
    return (
      <PrimitiveSpecimen
        layer="Patterns"
        title="IconConfirmButton"
        intro="一覧の行で使うアイコンだけの二度押し確認です。1回目でアイコンがチェックに変わり、外周のリングが3秒で一周する前にもう一度押すと確定します。"
        context="Pairingの登録済みPCの削除"
        variants={[
          {
            label: "通常",
            sample: (
              <IconConfirmButton
                aria-label="削除"
                icon={trash()}
                onConfirm={() => {}}
              />
            ),
          },
          {
            label: "無効",
            sample: (
              <IconConfirmButton
                aria-label="削除"
                disabled
                icon={trash()}
                onConfirm={() => {}}
              />
            ),
          },
        ]}
      >
        <div class="ds-specimen-line">
          <IconConfirmButton
            aria-label="削除"
            icon={trash()}
            onConfirm={() => setCount((n) => n + 1)}
          />
          <output>確定回数：{count()}</output>
        </div>
      </PrimitiveSpecimen>
    );
  },
};
