import { expect, test } from "bun:test";
import { renderMarkup } from "../../scripts/ssr-markup";
import { parseGrepOutput } from "../shared/grep-output";
import { GrepOutput } from "./GrepOutput";

test("grep preserves path labels and marks only matching text, not context lines", () => {
  const result = parseGrepOutput(
    "src/util.ts:2: hello Foo world\nsrc/util.ts-3- Foo context",
  );
  const markup = renderMarkup(() => (
    <GrepOutput result={result} args={{ pattern: "foo", ignoreCase: true }} />
  ));
  expect(markup).toContain("<strong>util.ts</strong><small>src</small>");
  expect(markup).toContain("<code>hello <mark>Foo</mark> world</code>");
  expect(markup).toContain("<code>Foo context</code>");
});

test("grep keeps literal text when a pattern is invalid or only matches empty strings", () => {
  const result = parseGrepOutput("C:\\work\\util.ts:2: unchanged");
  for (const pattern of ["(", "^|$"]) {
    const markup = renderMarkup(() => (
      <GrepOutput result={result} args={{ pattern }} />
    ));
    expect(markup).toContain("<strong>util.ts</strong><small>C:/work</small>");
    expect(markup).toContain("<code>unchanged</code>");
    expect(markup).not.toContain("<mark>");
  }
});
