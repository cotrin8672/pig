/** @jsxImportSource @solidjs/web */
import type { Meta } from "storybook-solidjs-vite";
import { ProviderIcon, providerIconIds } from "../../mainview/ProviderIcon";
import { PrimitiveSpecimen } from "./PrimitiveSpecimen";
export default {
  title: "Design System/Domain/ProviderIcon",
  component: ProviderIcon,
  parameters: {
    gallery: true,
  },
} satisfies Meta<typeof ProviderIcon>;
export const Providers = {
  name: "ProviderIcon",
  render: () => (
    <PrimitiveSpecimen
      layer="Domain"
      title="ProviderIcon"
      intro="プロバイダー名にロゴを添えます。未登録のIDには汎用アイコンを使います。"
      context="モデル選択"
      variants={[...providerIconIds, "google-vertex-regional", "未登録"].map(
        (provider) => ({
          label: provider,
          sample: <ProviderIcon provider={provider} />,
        }),
      )}
    >
      <div class="ds-specimen-line">
        <ProviderIcon provider="anthropic" size={16} /> Claude
      </div>
    </PrimitiveSpecimen>
  ),
};
