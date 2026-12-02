import type { Element, Root } from "hast";

export function literalMarkdown(text: string): Root {
  return {
    type: "root",
    children: [
      {
        type: "element",
        tagName: "pre",
        properties: {},
        children: [{ type: "text", value: text }],
      },
    ],
  };
}

// Bound component nesting before mounting any part of the tree. Recursion here
// uses at most 65 stack frames even for input much deeper than WebView's stack.
export function boundedMarkdown(tree: Root, text: string) {
  function fits(parent: Root | Element, depth: number): boolean {
    return (
      depth <= 64 &&
      parent.children.every(
        (node) => node.type !== "element" || fits(node, depth + 1),
      )
    );
  }
  return fits(tree, 0) ? tree : literalMarkdown(text);
}
