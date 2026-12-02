import type { RootContent } from "hast";
import { parseAnswerBlock } from "./answer-markdown-engine";
import { answerPresentation } from "./answer-presentation";
import { parseMarkdown } from "./markdown-engine";
import { serveRenderWorker } from "./render-worker-server";

const formulas = new Map<string, RootContent[]>();
serveRenderWorker(
  ({
    text,
    streaming,
    answer,
  }: {
    text: string;
    streaming?: boolean;
    answer?: boolean;
  }) =>
    answer
      ? {
          tree: answerPresentation(parseAnswerBlock(text, !!streaming)),
          nodes: 0,
        }
      : parseMarkdown(text, streaming, streaming ? formulas : undefined),
);
