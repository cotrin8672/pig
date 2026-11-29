import type { Element, Root, RootContent } from "hast";
import { twMerge } from "tailwind-merge";

const presentation: Record<string, readonly [string, string]> = {
  ol: [
    "ordered-list",
    "list-inside list-decimal whitespace-normal [li_&]:ps-6",
  ],
  ul: ["unordered-list", "list-inside list-disc whitespace-normal [li_&]:ps-6"],
  li: ["list-item", "py-1 [&>p]:inline"],
  hr: ["horizontal-rule", "my-6 border-border"],
  h1: ["heading-1", "mt-6 mb-2 font-semibold text-3xl"],
  h2: ["heading-2", "mt-6 mb-2 font-semibold text-2xl"],
  h3: ["heading-3", "mt-6 mb-2 font-semibold text-xl"],
  h4: ["heading-4", "mt-6 mb-2 font-semibold text-lg"],
  h5: ["heading-5", "mt-6 mb-2 font-semibold text-base"],
  h6: ["heading-6", "mt-6 mb-2 font-semibold text-sm"],
  thead: ["table-header", "bg-muted/80"],
  tbody: ["table-body", "divide-y divide-border"],
  tr: ["table-row", "border-border"],
  th: [
    "table-header-cell",
    "whitespace-nowrap px-4 py-2 text-start font-semibold text-sm",
  ],
  td: ["table-cell", "px-4 py-2 text-sm"],
  sup: ["superscript", "text-sm"],
  sub: ["subscript", "text-sm"],
};
const backref = (node: Element) =>
  node.properties.dataFootnoteBackref !== undefined;
function emptyFootnote(node: RootContent) {
  if (node.type !== "element") return false;
  let content = false,
    back = false;
  for (const child of node.children) {
    if (child.type === "text") content ||= !!child.value.trim();
    else if (child.type === "element") {
      if (backref(child)) back = true;
      else
        content ||= child.children.some((node) =>
          node.type === "text"
            ? !!node.value.trim()
            : node.type === "element" && !backref(node),
        );
    }
  }
  return back && !content;
}

/** Streamdown's unchanged default presentation, applied to an owned HAST. */
export function answerPresentation(tree: Root) {
  function visit(parent: Root | Element) {
    parent.children = parent.children.flatMap<RootContent>((node) => {
      if (node.type !== "element") return [node];
      if (node.tagName === "section" && "dataFootnotes" in node.properties) {
        for (const list of node.children)
          if (list.type === "element" && list.tagName === "ol")
            list.children = list.children.filter(
              (item) => !emptyFootnote(item),
            );
      }
      const face = presentation[node.tagName];
      if (face) {
        const original = node.properties.className;
        node.properties.className = twMerge(
          face[1],
          Array.isArray(original) ? original.join(" ") : String(original ?? ""),
        ).split(" ");
        node.properties.dataStreamdown = face[0];
      }
      if (node.tagName === "li") {
        const contents = node.children.filter(
          (child) =>
            child.type !== "text" ||
            (child.value !== "\n" && child.value !== ""),
        );
        if (
          contents.length === 1 &&
          contents[0].type === "element" &&
          contents[0].tagName === "p"
        )
          node.children = contents[0].children;
      }
      visit(node);
      return node.tagName === "p" &&
        node.children.length === 1 &&
        node.children[0].type === "element" &&
        node.children[0].tagName === "img"
        ? node.children
        : [node];
    });
  }
  visit(tree);
  return tree;
}
