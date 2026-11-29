import { expect, test } from "bun:test";
import type { Root } from "hast";
import { fromHtml } from "hast-util-from-html";
import { toHtml } from "hast-util-to-html";
import { visit } from "unist-util-visit";
import { normalizeMarkup, renderMarkup } from "../../scripts/ssr-markup";
import { normalizeMath } from "../shared/math";
import reference from "./fixtures/markdown-reference.json";
import { parseMarkdown } from "./markdown-engine";
import {
  appendOpenCodeFence,
  cachedMarkdown,
  openCodeFence,
  plainMarkdown,
  prepareMarkdown,
  retainedMarkdown,
} from "./markdown-processing";
import { NativeMarkdownTree } from "./NativeMarkdownTree";

test("cached completed math matches uncached trees, including all source positions", () => {
  const cache = new Map();
  for (const text of [
    "$x^2$ and $x^2$",
    "日本語🍵\r\n\r\n$x^2$\r\n\r\n$$\r\nx^2\r\n$$",
    "~~~math\nx^2\n~~~\n\n> $x^2$",
    "$$\nx^2",
    "$$\nx^2\n$$",
    "$\\notARealCommand{x}$",
    "[a][ref]\n\n$x^2$\n\n[ref]: javascript:bad",
    "| A | B |\n|---|---|\n| $x^2$ | `x` |",
    ...Array.from({ length: 36 }, (_, i) => `$x_${i}$`),
  ]) {
    const expected = parseMarkdown(text, true);
    expect(parseMarkdown(text, true, cache)).toEqual(expected);
    const hit = parseMarkdown(text, true, cache);
    expect(hit).toEqual(expected);
    expect(renderTree(hit.tree)).toBe(renderTree(expected.tree));
  }
  const many = Array.from({ length: 80 }, (_, i) => `$x_${i}$`).join("\n\n");
  expect(parseMarkdown(many, true, cache)).toEqual(parseMarkdown(many, true));
  expect(cache.size).toBe(32);
});

const canonicalMarkup = (html: string) => {
  const tree = fromHtml(html, { fragment: true });
  visit(tree, "element", (node) => {
    if (["table", "thead", "tbody", "tfoot", "tr"].includes(node.tagName))
      node.children = node.children.filter(
        (child) => child.type !== "text" || child.value.trim() !== "",
      );
    node.properties = Object.fromEntries(
      Object.entries(node.properties).sort(([a], [b]) => a.localeCompare(b)),
    );
    if (typeof node.properties.style === "string")
      node.properties.style = node.properties.style.replace(/;$/, "");
  });
  return toHtml(tree);
};
test("Markdown comparisons preserve content, attributes, structure and style values, not serialization order", () => {
  expect(
    canonicalMarkup(
      "<table>\\n<tbody>\\n<tr><td>x</td></tr>\\n</tbody>\\n</table>".replaceAll(
        "\\n",
        "\n",
      ),
    ),
  ).toBe(canonicalMarkup("<table><tbody><tr><td>x</td></tr></tbody></table>"));
  expect(
    canonicalMarkup(
      '<span title="a&#x27;b" style="color:red;" class="a">x</span>',
    ),
  ).toBe(
    canonicalMarkup('<span class="a" style="color:red" title="a\'b">x</span>'),
  );
  for (const html of [
    '<span title="different" style="color:red" class="a">x</span>',
    '<span title="a\'b" style="color:blue" class="a">x</span>',
    '<span title="a\'b" style="color:red" class="a">y</span>',
    '<div title="a\'b" style="color:red" class="a">x</div>',
  ])
    expect(canonicalMarkup(html)).not.toBe(
      canonicalMarkup(
        '<span title="a\'b" style="color:red" class="a">x</span>',
      ),
    );
});
const renderTree = (tree: Root | undefined) => {
  if (!tree) throw new Error("Expected a parsed Markdown tree");
  return canonicalMarkup(renderMarkup(() => NativeMarkdownTree({ tree })));
};
const referenceMarkup: Record<string, string> = reference.markup;
const baseline = (text: string) => {
  const markup = referenceMarkup[text];
  if (markup === undefined)
    throw new Error(`Missing Markdown reference: ${JSON.stringify(text)}`);
  return canonicalMarkup(normalizeMarkup(markup));
};
test("worker HAST renders identically to the original Markdown/GFM/KaTeX pipeline", () => {
  for (const text of [
    "# Heading\n\nParagraph **strong** and _emphasis_.",
    "| A | B |\n| --- | --- |\n| 1 | 2 |\n\n- [x] task",
    "[go][ref]\n\n[ref]: https://example.com\n\nwww.example.com",
    "~~~tsx\nconst v = <div title='literal'/>;\n~~~",
    "$x^2$\n\n$$ x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} $$",
    "$\\notARealCommand{x}$",
    "<script>alert(1)</script>\n\n[bad](javascript:alert) ![bad](javascript:alert)",
    "[chat](pi://session/opaque-session-id)",
    "A &amp; B\nsoft break\n\n---",
  ])
    expect(renderTree(parseMarkdown(text).tree)).toBe(baseline(text));
});
test("file destinations survive worker and native URL processing only on links", () => {
  const text =
    "[Drive](C:/work/docs/note.md) [File URL](file:///C:/work/note.md)\n\n" +
    "![Not an image](file:///C:/work/note.md) [Script](javascript:blocked)";
  const html = renderTree(parseMarkdown(text).tree);
  expect(html).toBe(baseline(text));
  expect(html).toContain('href="C:/work/docs/note.md"');
  expect(html).toContain('href="file:///C:/work/note.md"');
  expect(html.match(/file:\/\/\//g)).toHaveLength(1);
  expect(html).not.toContain("javascript:");
});
test("the immediate plain-prose path preserves paragraph/soft-break geometry exactly", () => {
  for (const text of [
    "",
    "plain",
    "Previous response",
    "日本語の文章です。",
    "one\nsoft break",
    "one\n\ntwo\n\n",
    "\none\n\n\nsecond!\n",
  ]) {
    const tree = plainMarkdown(text);
    expect(tree).toBeDefined();
    expect(renderTree(tree)).toBe(baseline(text));
  }
  for (const text of [
    "---",
    "1. item",
    "1.",
    "1)",
    "one\n2.",
    "one\n2) item",
    "www.example.com",
    "WWW.example.com",
    "two  \nhard break",
    "$x$",
    "**strong**",
    "<b>x</b>",
    "A &amp; B",
    "    indented",
    "\u00a0",
    "\u2003",
  ])
    expect(plainMarkdown(text)).toBeUndefined();
});
test("pending prose appends stay inside their heading, list item or paragraph", () => {
  for (const initial of [
    "## 調査結果",
    "## 調査結果\n\n- **原因**はMarkdownです。",
    "## 調査結果\n\n1. 最初の項目\n2. 次の項目",
    "## 調査結果\n\n- 親の項目\n  - 子の項目",
    "## 調査結果\n\n- 最初の段落\n\n  次の段落",
    "> **原因**はMarkdownです。",
    "## 調査結果\n\n本文です。",
  ]) {
    const previous = { text: initial, tree: parseMarkdown(initial).tree };
    const text = `${initial}追記です。`;
    const pending = retainedMarkdown(text, previous);
    expect(pending.tail).toBe("");
    expect(renderTree(pending.tree)).toBe(baseline(text));
    if (previous.tree.children.length > 1)
      expect(pending.tree?.children[0]).toBe(previous.tree.children[0]);
  }
});
test("pending changes retain complete blocks across synthetic paragraph separators", () => {
  const initial = "## Heading\n\n- **Stable** item\n\nOld paragraph";
  const previous = { text: initial, tree: parseMarkdown(initial).tree };
  const pending = retainedMarkdown(initial.replace("Old", "New"), previous);
  expect(renderTree(pending.tree)).toContain(
    "<li><strong>Stable</strong> item</li>",
  );
  expect(pending.tree?.children[2]).toBe(previous.tree.children[2]);
  expect(pending.tail).toBe("\n\nNew paragraph");
  const appended = retainedMarkdown(`${initial}\n\nNew paragraph`, previous);
  expect(renderTree(appended.tree)).toBe(baseline(initial));
  expect(appended.tail).toBe("\n\nNew paragraph");
  const unknown: Root = {
    type: "root",
    children: [{ type: "text", value: "unmapped source" }],
  };
  expect(
    retainedMarkdown("old new", { text: "old", tree: unknown }).tree,
  ).toBeUndefined();
});
test("completed display math never falls back to raw TeX while following prose is pending", () => {
  for (const input of [
    "$$\nx = \\frac{1}{2}\n$$",
    "$$$\nx = \\frac{1}{2}\n$$$$",
    "\\[x = \\frac{1}{2}\\]",
    "~~~math\nx = \\frac{1}{2}\n~~~",
    "````math\nx = \\frac{1}{2}\n````",
    "$$\n\\notARealCommand{x}\n$$",
    "> $$\n> x = \\frac{1}{2}\n> $$",
    "- $$\n  x = \\frac{1}{2}\n  $$",
  ]) {
    const initial = normalizeMath(input);
    const previous = { text: initial, tree: parseMarkdown(initial).tree };
    const pending = retainedMarkdown(`${initial}\n\nNext paragraph`, previous);
    expect(renderTree(pending.tree)).toBe(baseline(initial));
    expect(pending.tail).toContain("Next paragraph");
    expect(pending.tail).not.toContain("frac");
    expect(pending.tail).not.toContain("$$");
    expect(pending.tail).not.toContain("notARealCommand");
    expect(renderTree(parseMarkdown(initial).tree)).toBe(baseline(initial));
  }
});
test("new source inside unfinished or edited math never retains an obsolete equation", () => {
  for (const initial of [
    "$$\nx = 1",
    "$$\nx = 1\n",
    "~~~math\nx = 1",
    "~~~math\nx = 1\n",
    "$$\nx = 1\n> $$",
  ]) {
    const previous = { text: initial, tree: parseMarkdown(initial).tree };
    const next = `${initial} + 2`;
    const pending = retainedMarkdown(next, previous);
    expect(pending.tail).toBe(next);
    expect(pending.tree).toBeUndefined();
  }
  const initial = "$$\nx = 1\n$$";
  const previous = { text: initial, tree: parseMarkdown(initial).tree };
  const pending = retainedMarkdown(initial.replace("1", "2"), previous);
  expect(pending.tail).toContain("x = 2");
  expect(pending.tree).toBeUndefined();
});
test("streaming incomplete math stays literal across parse completion, appends and newlines", () => {
  for (const [initial, append, close] of [
    ["$$\nx = \\frac{1", "}{2}\n+ 3", "\n$$"],
    ["~~~math\nx = \\frac{1", "}{2}\n+ 3", "\n~~~"],
    ["> $$\n> x = \\frac{1", "}{2}\n> + 3", "\n> $$"],
    ["- $$\n  x = \\frac{1", "}{2}\n  + 3", "\n  $$"],
  ]) {
    const previous = {
      text: initial,
      tree: parseMarkdown(initial, true).tree,
    };
    expect(renderTree(previous.tree)).not.toContain('class="katex');
    expect(renderTree(previous.tree)).toContain("markdown-pending-source");
    const next = initial + append;
    const pending = retainedMarkdown(next, previous);
    expect(pending.tail).toBe("");
    expect(renderTree(pending.tree)).toBe(
      renderTree(parseMarkdown(next, true).tree),
    );
    expect(renderTree(pending.tree)).not.toContain('class="katex');
    expect(renderTree(parseMarkdown(next + close, true).tree)).toBe(
      baseline(next + close),
    );
    expect(renderTree(parseMarkdown(next).tree)).toBe(baseline(next));
    const edited = retainedMarkdown(next.replace("1", "9"), previous);
    expect(edited.tail).toContain("frac{9");
  }
});
test("in-flight parses are shared even when many other parses exceed the cache budget", async () => {
  const texts = Array.from({ length: 12 }, (_, i) => `# pending budget ${i}`);
  const first = prepareMarkdown(texts[0]);
  const others = texts.slice(1).map((text) => prepareMarkdown(text));
  const again = prepareMarkdown(texts[0]);
  const [a, b] = await Promise.all([first, again]);
  await Promise.all(others);
  expect(a).toBeDefined();
  expect(b).toBe(a);
});
test("streaming and final Markdown caches never share an unfinished math rendering", async () => {
  const text = "$$\ncacheSeparation = \\frac{17}{";
  const pending = await prepareMarkdown(text, undefined, true);
  const final = await prepareMarkdown(text);
  expect(pending).not.toBe(final);
  expect(cachedMarkdown(text, true)).toBe(pending);
  expect(cachedMarkdown(text)).toBe(final);
  expect(renderTree(pending?.tree)).not.toContain('class="katex');
  expect(renderTree(final?.tree)).toBe(baseline(text));
});
test("streaming code fence appends match a full parse without modifying the prior tree", () => {
  for (const [marker, language] of [
    ["~~~", "ts"],
    ["````", "Julia"],
    ["```", ""],
  ]) {
    const initial =
      "# Heading\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n" +
      `${marker}${language}\nconst stable = 1`;
    const tree = parseMarkdown(initial, true).tree;
    const original = renderTree(tree);
    let text = initial;
    let fence = openCodeFence(text, tree);
    expect(fence).toBeDefined();
    for (const suffix of [
      ";",
      "\n",
      "\tconst 日本語 = '🙂';\n\n",
      "<em>& literal </em>\n",
      `[link]: https://example.test\n    ${marker}`,
    ]) {
      text += suffix;
      fence = appendOpenCodeFence(text, fence);
      expect(renderTree(fence?.tree)).toBe(
        renderTree(parseMarkdown(text, true).tree),
      );
      expect(fence?.tree.children[0]).toBe(tree.children[0]);
    }
    expect(renderTree(tree)).toBe(original);
  }
});

test("the streaming fence shortcut rejects uncertain syntax and non-append changes", () => {
  const seed = (source: string) =>
    openCodeFence(source, parseMarkdown(source, true).tree);
  const text = "[docs][ref]\n\n~~~~ts\nconst value = 1;\n   ~~~";
  const fence = seed(text);
  const withReference = `${text}~\n\n[ref]: https://example.test`;
  expect(fence).toBeDefined();
  for (const next of [
    text.slice(0, -1),
    text.replace("= 1", "= 2"),
    `${text}~`,
    withReference,
    `${text}\n~~~~~   \t\n`,
    `${text}\r\nmore`,
    `${text}\0`,
  ])
    expect(appendOpenCodeFence(next, fence)).toBeUndefined();
  expect(renderTree(parseMarkdown(withReference, true).tree)).toContain(
    'href="https://example.test"',
  );
  for (const unsupported of [
    "~~~ts\n",
    "~~~ts\n\n",
    "~~~ts\r\nvalue",
    "~~~ts meta\nvalue",
    "  ~~~ts\n  value",
    "> ~~~ts\n> value",
    "~~~ts\nvalue\n~~~",
    "~~~mermaid\ngraph TD",
    "~~~math\nx = y",
    "~~~unknown\nvalue",
  ])
    expect(seed(unsupported)).toBeUndefined();
});

test("pending code-body updates preserve the pre/code tree and latest source, not a stale body", () => {
  const initial =
    "Before\n\n~~~ts\nconst stable = 1;\nconst growing\n~~~\n\nAfter";
  const previous = { text: initial, tree: parseMarkdown(initial).tree };
  const text = initial.replace("const growing", "const growing = 123;");
  const pending = retainedMarkdown(text, previous);
  expect(pending.tail).toBe("");
  expect(renderTree(pending.tree)).toBe(baseline(text));
  expect(pending.tree?.children[0]).toBe(previous.tree.children[0]);
  for (const open of [
    "~~~ts\nconst stable = 1;\nconst growing",
    "~~~ts\nconst stable = 1;\nconst growing\n",
    "  ~~~ts\n  const stable = 1;\n  const growing\n  ~~~",
    "~~~ts\r\nconst growing\r\n~~~",
  ]) {
    const old = { text: open, tree: parseMarkdown(open).tree };
    const next = open.includes("~~~", 3)
      ? open.replace("const growing", "const growing = 2;")
      : `${open}more`;
    const retained = retainedMarkdown(next, old);
    expect(retained.tail).toBe("");
    expect(renderTree(retained.tree)).toBe(baseline(next));
  }
  const styled = "**Stable formatted text**";
  const inline = retainedMarkdown(`${styled} new words`, {
    text: styled,
    tree: parseMarkdown(styled).tree,
  });
  expect(inline.tail).toBe("");
  expect(renderTree(inline.tree)).toBe(baseline(`${styled} new words`));
  const closed = "~~~ts\nconst x = 1;\n~~~";
  const appended = retainedMarkdown(`${closed}\nAfter`, {
    text: closed,
    tree: parseMarkdown(closed).tree,
  });
  expect(renderTree(appended.tree)).toBe(baseline(closed));
  expect(appended.tail).toBe("After");
  const changedLanguage = retainedMarkdown(
    initial.replace("~~~ts", "~~~python"),
    previous,
  );
  expect(changedLanguage.tail).toContain("~~~python");
  const deleted = retainedMarkdown("Different", previous);
  expect(deleted.tail).toBe("Different");
  expect(deleted.tree).toBeUndefined();
});
