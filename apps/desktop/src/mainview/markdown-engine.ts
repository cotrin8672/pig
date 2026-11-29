import type { Root, RootContent } from "hast";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { VFile } from "vfile";
import { markdownExtensions, uncFileLinks } from "./markdown-extensions";
import { finishMarkdownHast } from "./markdown-postprocess";
import { positionedKatex } from "./positioned-katex";

export type ParsedMarkdown = { tree: Root; nodes: number };

/** The same remark/rehype pipeline; only HAST crosses the worker boundary. */
export function parseMarkdown(
  text: string,
  streaming = false,
  cache?: Map<string, RootContent[]>,
): ParsedMarkdown {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(uncFileLinks)
    .use(remarkMath)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(positionedKatex, { streaming, cache })
    .use(markdownExtensions, { streaming });
  const file = new VFile({ value: text });
  const tree = finishMarkdownHast(
    processor.runSync(processor.parse(file), file) as Root,
  );
  let nodes = 0;
  const visit = (node: { children?: unknown[] }) => {
    nodes++;
    for (const child of node.children ?? [])
      visit(child as { children?: unknown[] });
  };
  visit(tree);
  return { tree, nodes };
}
