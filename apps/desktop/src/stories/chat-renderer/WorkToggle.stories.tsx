/** @jsxImportSource @solidjs/web */

import { createSignal } from "solid-js";
import type { Meta } from "storybook-solidjs-vite";
import { ThinkingBlock, WorkToggle } from "../../mainview/ToolBlock";
import { PrimitiveSpecimen } from "../design-system/PrimitiveSpecimen";
import { StoryTurn } from "../StoryTurn";
import { designData } from "./response-data";
export default {
  title: "ChatRenderer/Activity/WorkToggle",
  component: WorkToggle,
  parameters: {
    gallery: true,
  },
} satisfies Meta<typeof WorkToggle>;
function Work(_props: { expanded?: boolean; tools?: number }) {
  const [open, setOpen] = createSignal(_props.expanded ?? false);
  return (
    <StoryTurn>
      <WorkToggle
        open={open()}
        tools={_props.tools ?? 0}
        onToggle={() => setOpen(!open())}
      />
      {open() && (
        <ThinkingBlock
          active={false}
          label="思考"
          text={designData.reasoning}
        />
      )}
    </StoryTurn>
  );
}
export const States = {
  name: "WorkToggle",
  render: () => (
    <PrimitiveSpecimen
      layer="ChatRenderer"
      title="WorkToggle"
      intro="確定した回答の前に行われた作業を開閉します。"
      context="折り畳まれた作業"
      variants={[
        {
          label: "展開状態",
          sample: <Work expanded tools={2} />,
        },
        {
          label: "ツール呼び出しなし",
          sample: <Work />,
        },
      ]}
    >
      <Work tools={2} />
    </PrimitiveSpecimen>
  ),
};
