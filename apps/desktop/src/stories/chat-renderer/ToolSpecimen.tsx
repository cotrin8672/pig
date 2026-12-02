/** @jsxImportSource @solidjs/web */

import type { ChatRendererComponent } from "@pig/chat-renderers";
import { Dynamic } from "@solidjs/web";
import { DisclosureScope } from "../../mainview/patterns/LazyDetails";
import { ToolBlock } from "../../mainview/ToolBlock";
import { TooltipLayer } from "../../mainview/Tooltip";
import { PrimitiveSpecimen } from "../design-system/PrimitiveSpecimen";
import { StoryTurn } from "../StoryTurn";
import type { Tool } from "./tool-fixture";
export function ToolSpecimen(props: {
  title: string;
  intro: string;
  example: Tool;
  variants: readonly {
    label: string;
    tool: Tool;
  }[];
  renderer?: ChatRendererComponent<"tool">;
}) {
  const draw = (tool: Tool) => (
    <StoryTurn>
      {props.renderer ? (
        <DisclosureScope id={`tool:${tool.call.id}`}>
          <Dynamic
            component={props.renderer}
            data={tool}
            DefaultRenderer={() => <ToolBlock {...tool} />}
          />
        </DisclosureScope>
      ) : (
        <ToolBlock {...tool} />
      )}
    </StoryTurn>
  );
  return (
    <TooltipLayer>
      <PrimitiveSpecimen
        layer="ChatRenderer"
        title={props.title}
        intro={props.intro}
        context="会話内のツール実行"
        variants={props.variants.map(({ label, tool }) => ({
          label,
          sample: draw(tool),
        }))}
      >
        {draw(props.example)}
      </PrimitiveSpecimen>
    </TooltipLayer>
  );
}
