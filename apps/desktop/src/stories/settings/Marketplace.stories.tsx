/** @jsxImportSource @solidjs/web */
import { createEffect, createMemo } from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";
import { shallow } from "zustand/vanilla/shallow";
import { Extensions } from "../../mainview/Extensions";
import { useStore } from "../../mainview/store";
import "../../mainview/settings.css";
interface Args {
  language: "ja" | "en";
}
function MarketplaceStory(_props: Args) {
  createEffect(
    createMemo(() => [_props.language], {
      equals: shallow,
    }),
    () => {
      const _current = _props.language;
      useStore.setState((state) => ({
        installed: [],
        installedLoaded: true,
        settings: {
          ...state.settings,
          language: _current,
        },
      }));
    },
  );
  return (
    <div
      style={{
        width: `${960}px`,
        height: `${720}px`,
        display: "flex",
      }}
    >
      <Extensions />
    </div>
  );
}
const meta = {
  title: "Settings/Marketplace",
  component: MarketplaceStory,
  parameters: {
    gallery: true,
    docs: {
      description: {
        component:
          "拡張機能 → Marketplace。初期表示は「pig対応」（pigが表示に対応したExtensionだけ）で、「すべてのパッケージ」で通常検索に切り替える。対応Extensionのカードには動作確認版のバッジが付く。データは模擬応答。",
      },
    },
  },
  args: {
    language: "ja",
  },
  argTypes: {
    language: {
      control: "inline-radio",
      options: ["ja", "en"],
      name: "言語",
    },
  },
} satisfies Meta<Args>;
export default meta;
export const Supported: StoryObj<typeof meta> = {};
