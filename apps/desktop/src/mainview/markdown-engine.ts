import type { Root, RootContent } from "hast";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { VFile } from "vfile";
import { boundedMarkdown, literalMarkdown } from "./markdown-depth";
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
  let tree: Root;
  try {
    tree = boundedMarkdown(
      finishMarkdownHast(
        processor.runSync(processor.parse(file), file) as Root,
      ),
      text,
    );
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    tree = literalMarkdown(text);
  }
  let nodes = 0;
  visit(tree, () => {
    nodes++;
  });
  return { tree, nodes };
}
