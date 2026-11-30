import { expect, test } from "bun:test";
import { createComponent } from "@solidjs/web";
import { fromHtmlIsomorphic } from "hast-util-from-html-isomorphic";
import * as geometry from "lucide";
import { renderMarkup } from "../../scripts/ssr-markup";
import { hastAttributes } from "./hast-attributes";
import * as icons from "./lucide";

const attributes = (value: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== "key")
      .map(([key, value]) => [key, String(value)]),
  );

test("official Lucide rendering preserves every pinned icon's geometry and size", () => {
  const { createLucideIcon: _factory, ...renderers } = icons;
  const aliases: Record<string, string> = {
    ArrowUpCircle: "CircleArrowUp",
    MoreHorizontal: "Ellipsis",
    MoreVertical: "EllipsisVertical",
  };
  for (const [name, Icon] of Object.entries(renderers)) {
    const key = name === "Grid2X2" ? "Grid2x2" : name;
    const expected = geometry[key as keyof typeof geometry];
    if (!Array.isArray(expected)) throw new Error(`Missing geometry: ${name}`);
    const markup = renderMarkup(() => createComponent(Icon, { size: 14 }));
    const svg = fromHtmlIsomorphic(markup, { fragment: true }).children[0];
    if (svg?.type !== "element") throw new Error(`Missing SVG: ${name}`);
    expect(svg.properties.width).toBe("14");
    expect(svg.properties.height).toBe("14");
    const face = aliases[name] ?? key;
    expect(svg.properties.className).toEqual([
      "lucide",
      `lucide-${face.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}`,
    ]);
    expect(svg.properties.ariaHidden).toBeUndefined();
    expect(
      svg.children.flatMap((node) =>
        node.type === "element"
          ? [[node.tagName, attributes(hastAttributes(node, true))]]
          : [],
      ),
      name,
    ).toEqual(
      (expected[2] as NonNullable<(typeof geometry.Check)[2]>).map(
        ([tag, attrs]) => [tag, attributes(attrs)],
      ),
    );
  }
});

test("Lucide keeps caller children and explicit accessibility attributes", () => {
  const markup = renderMarkup(() =>
    icons.Bell({ children: "child", "aria-hidden": "true" }),
  );
  expect(markup).toContain(">child</svg>");
  expect(markup).toContain('aria-hidden="true"');
});
