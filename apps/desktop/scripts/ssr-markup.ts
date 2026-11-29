import { renderToString } from "@solidjs/web";
import { fromHtml } from "hast-util-from-html";
import { find, html as htmlSchema } from "property-information";
import { visit } from "unist-util-visit";

const rawTextElements = new Set([
  "script",
  "style",
  "xmp",
  "iframe",
  "noembed",
  "noframes",
  "plaintext",
  "title",
  "textarea",
  "noscript",
]);

/** Normalize SSR serialization only, never text values, ordinary attributes or structure. */
export function normalizeMarkup(source: string) {
  const edits: { start: number; end: number; value: string }[] = [];
  visit(fromHtml(source, { fragment: true }), (node, _index, parent) => {
    const start = node.position?.start.offset,
      end = node.position?.end.offset;
    if (start === undefined || end === undefined) return;
    if (node.type === "comment" && node.value === "!$") {
      edits.push({ start, end, value: "" });
    } else if (
      node.type === "text" &&
      !(parent?.type === "element" && rawTextElements.has(parent.tagName))
    ) {
      const text = source.slice(start, end);
      if (/[>'"]/.test(text) && !text.includes("<![CDATA["))
        edits.push({
          start,
          end,
          value: text
            .replaceAll(">", "&gt;")
            .replaceAll("'", "&#x27;")
            .replaceAll('"', "&quot;"),
        });
    } else if (node.type === "element") {
      const tag = /^<[^\s/>]+/.exec(source.slice(start));
      if (!tag) return;
      const attributes =
        /\s+([^\s=/>]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/gy;
      attributes.lastIndex = start + tag[0].length;
      for (
        let match = attributes.exec(source);
        match;
        match = attributes.exec(source)
      ) {
        const name = match[1].toLowerCase(),
          info = find(htmlSchema, name);
        if (name === "_hk")
          edits.push({
            start: match.index,
            end: attributes.lastIndex,
            value: "",
          });
        else if (
          match[2] === undefined &&
          (info.boolean || info.overloadedBoolean)
        )
          edits.push({
            start: match.index,
            end: attributes.lastIndex,
            value: `${match[0]}=""`,
          });
      }
    }
  });
  for (const edit of edits.sort((a, b) => b.start - a.start))
    source = source.slice(0, edit.start) + edit.value + source.slice(edit.end);
  return source;
}

export const renderMarkup = <T>(view: () => T) =>
  normalizeMarkup(renderToString(view, { noScripts: true }));
