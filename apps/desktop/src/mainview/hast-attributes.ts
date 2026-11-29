import type { Element } from "hast";
import { find, html, svg } from "property-information";

/** The parser has already applied the raw HTML and URL policy. */
export function hastAttributes(node: Element, svgSpace = false) {
  const attributes: Record<string, string | number | boolean> =
    Object.create(null);
  for (const [key, original] of Object.entries(node.properties)) {
    if (
      original == null ||
      (node.tagName === "img" && key === "src" && original === "") ||
      (typeof original === "number" && Number.isNaN(original)) ||
      /^(?:on|children$|node$|ref$|innerHTML$|innerText$|textContent$)/i.test(
        key,
      )
    )
      continue;
    const info = find(svgSpace ? svg : html, key);
    let value = Array.isArray(original)
      ? original.join(info.commaSeparated ? ", " : " ")
      : original;
    if (typeof value === "boolean" && !info.boolean && !info.overloadedBoolean)
      value = String(value);
    attributes[info.attribute] = value;
  }
  if (
    (node.tagName === "td" || node.tagName === "th") &&
    typeof attributes.align === "string"
  ) {
    attributes.style = `${attributes.style ? `${attributes.style};` : ""}text-align:${attributes.align}`;
    delete attributes.align;
  }
  return attributes;
}
