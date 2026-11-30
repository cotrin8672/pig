/** @jsxImportSource @solidjs/web */
import type { Meta } from "storybook-solidjs-vite";
import { Divider } from "../../mainview/primitives/Divider";
import { PrimitiveSpecimen } from "./PrimitiveSpecimen";
export default {
  title: "Design System/Primitives/Divider",
  component: Divider,
  parameters: {
    gallery: true,
  },
} satisfies Meta<typeof Divider>;
export const States = {
  name: "Divider",
  render: () => (
    <PrimitiveSpecimen
      title="Divider"
      intro="行どうしは実線、グループの境目は点線で区切ります。"
      context="Composer上端のトレイ"
      variants={[
        { label: "行の区切り", sample: <Divider /> },
        { label: "グループの境目", sample: <Divider dashed /> },
      ]}
    >
      <div style={{ width: "280px" }}>
        <p>Steering</p>
        <Divider dashed />
        <p>キュー 1</p>
        <Divider />
        <p>キュー 2</p>
      </div>
    </PrimitiveSpecimen>
  ),
};
