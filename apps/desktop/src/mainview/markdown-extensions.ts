import type { Element, Root } from "hast";
import type { Processor } from "unified";
import { complete } from "./positioned-katex";

export const alertKinds = [
  "note",
  "tip",
  "important",
  "warning",
  "caution",
] as const;
export type AlertKind = (typeof alertKinds)[number];

const ALERT = /^\[!(note|tip|important|warning|caution)\][ \t]*(?:\r?\n|$)/i;
const isElement = (node: unknown): node is Element =>
  (node as Element | undefined)?.type === "element";
const classes = (node: Element) =>
  Array.isArray(node.properties.className) ? node.properties.className : [];

/** Raw UNC destinations keep Windows separators, not Markdown escapes. */
export function uncFileLinks(this: Processor) {
  let start = -1;
  const extensions = this.data("fromMarkdownExtensions") ?? [];
  extensions.push({
    beforeEnter(token) {
      if (
        token.type === "resourceDestinationString" ||
        token.type === "definitionDestinationString"
      )
        start = /^\\\\[^\\]/.test(this.sliceSerialize(token))
          ? token.start.offset
          : -1;
    },
    afterExit(token) {
      if (
        token.type === "resourceDestinationString" ||
        token.type === "definitionDestinationString"
      ) {
        start = -1;
        return;
      }
      if (start < 0 || token.type !== "characterEscape") return;
      const raw = this.sliceSerialize(token);
      if (raw === "\\\\" && token.start.offset !== start) return;
      const parent = this.stack.at(-1);
      const tail =
        parent && "children" in parent ? parent.children.at(-1) : undefined;
      if (tail?.type === "text") tail.value = tail.value.slice(0, -1) + raw;
    },
  });
  this.data("fromMarkdownExtensions", extensions);
}

/** GitHub alert: `> [!NOTE]` alone on the blockquote's first line. */
function alert(quote: Element) {
  const first = quote.children.find(isElement);
  const text = first?.tagName === "p" ? first.children[0] : undefined;
  const match = text?.type === "text" ? ALERT.exec(text.value) : null;
  if (!first || text?.type !== "text" || !match) return;
  text.value = text.value.slice(match[0].length);
  if (!text.value) first.children.shift();
  if (!first.children.length)
    quote.children.splice(quote.children.indexOf(first), 1);
  quote.properties.dataAlert = match[1].toLowerCase();
}

/** Marks render-ready Mermaid fences and GitHub alerts. While streaming, a
 * Mermaid fence counts only once its closing fence arrives (EOF is not one),
 * so a growing diagram is never laid out mid-source. */
export function markdownExtensions({
  streaming = false,
}: {
  streaming?: boolean;
} = {}) {
  return (tree: Root, file: { value?: unknown }) => {
    const source = String(file.value ?? "");
    const visit = (children: Root["children"]) => {
      for (const node of children) {
        if (!isElement(node)) continue;
        const code = node.tagName === "pre" ? node.children[0] : undefined;
        if (
          isElement(code) &&
          classes(code).includes("language-mermaid") &&
          (!streaming || complete(node, code, source))
        )
          code.properties.dataMermaid = "";
        if (node.tagName === "blockquote") alert(node);
        visit(node.children);
      }
    };
    visit(tree.children);
  };
}
