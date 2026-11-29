import type { Root } from "hast";
import { urlAttributes } from "html-url-attributes";
import { visit } from "unist-util-visit";
import { markdownUrl } from "./markdown-url";

const urlRules = Object.entries(urlAttributes);

/** Apply the existing raw HTML and URL policy before a HAST reaches the UI. */
export function finishMarkdownHast(tree: Root, skipHtml = false): Root {
  visit(tree, (node, index, parent) => {
    if (node.type === "raw" && parent && typeof index === "number") {
      if (skipHtml) parent.children.splice(index, 1);
      else parent.children[index] = { type: "text", value: node.value };
      return index;
    }
    if (node.type !== "element") return;
    for (const [key, tags] of urlRules) {
      if (
        Object.hasOwn(node.properties, key) &&
        (tags === null || tags.includes(node.tagName))
      )
        node.properties[key] = markdownUrl(
          String(node.properties[key] || ""),
          key,
          node,
        );
    }
  });
  return tree;
}
