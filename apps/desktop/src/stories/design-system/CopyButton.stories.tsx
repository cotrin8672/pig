/** @jsxImportSource @solidjs/web */

import { createSignal, merge } from "solid-js";
import type { Meta } from "storybook-solidjs-vite";
import { CopyButton } from "../../mainview/patterns/CopyButton";
import { PrimitiveSpecimen } from "./PrimitiveSpecimen";
export default {
  title: "Design System/Patterns/CopyButton",
  component: CopyButton,
  parameters: {
    gallery: true,
  },
} satisfies Meta<typeof CopyButton>;
function CopyExample(_props: { fail?: boolean }) {
  _props = merge(
    {
      fail: false,
    },
    _props,
  );
  const [error, setError] = createSignal(false);
  return (
    <div class="ds-specimen-line">
      <code>pnpm lint</code>
      <CopyButton
        label="コマンドをコピー"
        copiedLabel="コピー済み"
        copy={async () => {
          if (_props.fail) throw new Error("コピーできませんでした");
        }}
        onError={() => setError(true)}
      />
      {error() && <small role="alert">コピーできませんでした</small>}
    </div>
  );
}
export const States = {
  name: "CopyButton",
  render: () => (
    <PrimitiveSpecimen
      layer="Patterns"
      title="CopyButton"
      intro="コピーに成功したときだけ、チェックが120msで拡大します。ボタンの位置と大きさは変わらず、元のアイコンには即時に戻ります。"
      context="コードのコピー（見本内のみで動作）"
      variants={[
        {
          label: "アイコンボタン・成功表示を維持",
          sample: (
            <CopyButton
              variant="icon"
              label="招待コードをコピー"
              copiedLabel="コピー済み"
              copy={async () => {}}
              onError={() => {}}
              persistent
            />
          ),
        },
        {
          label: "コピー不可",
          sample: (
            <CopyButton
              label="コピーする"
              copy={async () => {}}
              onError={() => {}}
              disabled
            />
          ),
        },
        {
          label: "失敗時",
          sample: <CopyExample fail />,
        },
      ]}
    >
      <CopyExample />
    </PrimitiveSpecimen>
  ),
};
