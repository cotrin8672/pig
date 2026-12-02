/** @jsxImportSource @solidjs/web */

import Pencil from "@lucide/solid/icons/pencil";
import Pin from "@lucide/solid/icons/pin";
import Trash2 from "@lucide/solid/icons/trash";
import { createSignal } from "solid-js";
import type { Meta } from "storybook-solidjs-vite";
import { ActionsMenu } from "../../mainview/patterns/ActionsMenu";
import { ConfirmButton } from "../../mainview/patterns/ConfirmButton";
import { PrimitiveSpecimen } from "./PrimitiveSpecimen";
import "./actions-menu-story.css";
export default {
  title: "Design System/Patterns/ActionsMenu",
  component: ActionsMenu,
  parameters: {
    gallery: true,
  },
} satisfies Meta<typeof ActionsMenu>;
export const States = {
  name: "ActionsMenu",
  render: function Example() {
    const [last, setLast] = createSignal("—");
    return (
      <PrimitiveSpecimen
        layer="Patterns"
        title="ActionsMenu"
        intro="行の補助操作を「…」にまとめます。一覧は140msでフェードインしながら拡大し、80msでフェードアウトします。"
        context="チャット一覧"
        variants={[
          {
            label: "操作不可",
            sample: (
              <div class="ds-menu-row">
                <ActionsMenu label="操作不可" disabled>
                  {() => null}
                </ActionsMenu>
              </div>
            ),
          },
        ]}
      >
        <div class="ds-menu-row">
          <span>デザインの見直し</span>
          <ActionsMenu label="チャットの操作: デザインの見直し">
            {(close) => (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setLast("名前を変更");
                    close();
                  }}
                >
                  <Pencil size={13} /> 名前を変更
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setLast("ピン留め");
                    close();
                  }}
                >
                  <Pin size={13} /> ピン留め
                </button>
                <ConfirmButton
                  role="menuitem"
                  class="session-menu-delete"
                  onConfirm={() => {
                    setLast("削除");
                    close();
                  }}
                >
                  <Trash2 size={13} /> 削除
                </ConfirmButton>
              </>
            )}
          </ActionsMenu>
        </div>
        <output class="ds-menu-output">最後の操作：{last()}</output>
      </PrimitiveSpecimen>
    );
  },
};
