import type { Root } from "hast";
import type { Root as MdastRoot } from "mdast";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { visit } from "unist-util-visit";
import { VFile } from "vfile";
import { markdownExtensions, uncFileLinks } from "./markdown-extensions";
import { finishMarkdownHast } from "./markdown-postprocess";

function codeMeta() {
  return (tree: MdastRoot) => {
    visit(tree, "code", (node) => {
      if (!node.meta) return;
      node.data ??= {};
      node.data.hProperties = {
        ...node.data.hProperties,
        metastring: node.meta,
      };
    });
  };
}
function htmlAsText() {
  return (tree: MdastRoot) => {
    visit(tree, "html", (node, index, parent) => {
      if (parent && typeof index === "number")
        parent.children[index] = { type: "text", value: node.value };
    });
  };
}

/** Answer keeps its existing profile, distinct from BuiltinMarkdown. */
export function parseAnswerBlock(text: string, streaming: boolean): Root {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(uncFileLinks)
    .use(codeMeta)
    .use(remarkMath, { singleDollarTextMath: true })
    .use(htmlAsText)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(markdownExtensions, { streaming })
    .use(rehypeKatex, { errorColor: "var(--color-muted-foreground)" });
  const file = new VFile({ value: text });
  return finishMarkdownHast(
    processor.runSync(processor.parse(file), file) as Root,
    true,
  );
}
