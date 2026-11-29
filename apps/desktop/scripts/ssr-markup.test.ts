import { expect, test } from "bun:test";
import { Dynamic } from "@solidjs/web";
import { fromHtml } from "hast-util-from-html";
import { visit } from "unist-util-visit";
import { normalizeMarkup, renderMarkup } from "./ssr-markup";

test("native SSR comparison removes only renderer IDs, separators and bare boolean spelling", () => {
  expect(
    normalizeMarkup(
      '<details _hk=123 open><p _hk="456">a<!--!$-->b</p></details>',
    ),
  ).toBe('<details open=""><p>ab</p></details>');
  expect(
    renderMarkup(() =>
      Dynamic({ component: "details", open: true, children: ["one", "two"] }),
    ),
  ).toBe('<details open="">onetwo</details>');
});

test("normalization leaves text, quoted values, nonempty booleans and ordinary comments intact", () => {
  const source =
    '<pre data-hk="keep" data-code=" _hk=x open" open="false"> _hk=x &lt;p _hk=x&gt;\n<!--keep--><!--!$ extra--></pre>';
  expect(normalizeMarkup(source)).toBe(source);
  const raw =
    '<textarea><p _hk=literal open>text</p></textarea><script>const text = "<p _hk=literal open>";</script>';
  expect(normalizeMarkup(raw)).toBe(raw);
});

test("real content, attribute values, markup and boolean presence remain observable", () => {
  const original =
    '<button _hk=1 disabled aria-label="Save">text<!--!$--></button>';
  const expected = normalizeMarkup(original);
  for (const changed of [
    original.replace("text", "changed"),
    original.replace('aria-label="Save"', 'aria-label="Delete"'),
    original.replace("button", "div"),
    original.replace(" disabled", ""),
  ])
    expect(normalizeMarkup(changed)).not.toBe(expected);
});

test("equivalent text escaping preserves parsed values and does not hide actual script elements", () => {
  const solid = '<p data-code="a>b">&lt;script>hello&lt;/script></p>';
  const reference = '<p data-code="a>b">&lt;script&gt;hello&lt;/script&gt;</p>';
  expect(normalizeMarkup(solid)).toBe(reference);
  const textValues = (markup: string) => {
    const values: string[] = [];
    visit(fromHtml(markup, { fragment: true }), "text", (node) => {
      values.push(node.value);
    });
    return values;
  };
  expect(textValues(solid)).toEqual(textValues(reference));
  expect(normalizeMarkup("<p><script>hello</script></p>")).not.toBe(
    normalizeMarkup(solid),
  );
});

test("raw text, RCDATA and foreign CDATA remain byte-for-byte unchanged", () => {
  for (const element of [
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
  ]) {
    const source = `<${element}>a>b</${element}>`;
    expect(normalizeMarkup(source)).toBe(source);
  }
  const svg = "<svg>before ><![CDATA[a>b]]>after ></svg>";
  expect(normalizeMarkup(svg)).toBe(svg);
});

test("quote escaping changes only normal text serialization, never quoted attributes", () => {
  expect(
    normalizeMarkup(
      `<p data-code="provider's &quot;model&quot;">provider's "model"</p>`,
    ),
  ).toBe(
    `<p data-code="provider's &quot;model&quot;">provider&#x27;s &quot;model&quot;</p>`,
  );
  const source = `<script>const text = "'";</script><textarea>'"</textarea>`;
  expect(normalizeMarkup(source)).toBe(source);
});
