import type { Root } from "hast";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { VFile } from "vfile";
import { boundedMarkdown, literalMarkdown } from "./markdown-depth";
import { markdownExtensions, uncFileLinks } from "./markdown-extensions";
import { finishMarkdownHast } from "./markdown-postprocess";

/** Answer keeps its existing profile, distinct from BuiltinMarkdown. */
export function parseAnswerBlock(text: string, streaming: boolean): Root {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(uncFileLinks)
    .use(remarkMath, { singleDollarTextMath: true })
    .use(remarkRehype, {
      handlers: {
        html: (state, node, parent) =>
          state.one({ type: "text", value: node.value }, parent),
      },
    })
    .use(markdownExtensions, { streaming })
    .use(rehypeKatex, { errorColor: "var(--color-muted-foreground)" });
  const file = new VFile({ value: text });
  try {
    return boundedMarkdown(
      finishMarkdownHast(
        processor.runSync(processor.parse(file), file) as Root,
      ),
      text,
    );
  } catch (error) {
    if (error instanceof RangeError) return literalMarkdown(text);
    throw error;
  }
}
