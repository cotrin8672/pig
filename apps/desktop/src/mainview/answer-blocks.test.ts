import { expect, test } from "bun:test";
import { parseAnswerBlocks } from "./answer-blocks";
import reference from "./fixtures/answer-blocks-reference.json";

const referenceBlocks: Record<string, string[]> = reference.blocks;
const baseline = (text: string) => {
  const blocks = referenceBlocks[text];
  if (!blocks)
    throw new Error(`Missing block reference: ${JSON.stringify(text)}`);
  return blocks;
};

test("native answer block slots match the reference across appends, edits and unfinished syntax", () => {
  for (const source of [
    "First paragraph.\n\nSecond paragraph.\n\nThird.",
    "# Heading\n\n- One\n- Two\n  - Nested\n\nTail.",
    "```ts\nconst value = 1;\n\nconst other = 2;\n```\n\nTail.",
    "~~~\n<x>\n~~~\n\nText",
    "$$\nx^2\n\n+ y^2\n$$\n\nTail.",
    "<section>\n<div>one</div>\n\n<div>two</div>\n</section>\n\nTail.",
    "One [reference][target].\n\nTwo.\n\n[target]: https://example.com",
    "Footnote[^one].\n\n[^one]: First\n\n    Second.",
    "| A | B |\n|:--|--:|\n| x | y |\n\nTail.",
    "日本語🍵\r\n\r\n**unfinished bold\r\n\r\nEnd",
    "![unfinished](https://example.com/image",
  ]) {
    for (let end = 0; end <= source.length; end++) {
      const text = source.slice(0, end);
      expect(parseAnswerBlocks(text)).toEqual(baseline(text));
    }
    for (const text of [
      source,
      `Prefix\n\n${source}`,
      source.slice(3),
      `${source}\n\nAdded.`,
      source.replace(/\n/g, "\r"),
    ])
      expect(parseAnswerBlocks(text)).toEqual(baseline(text));
  }
});

test("a closed footnote at the lookback limit stays whole across its next character", () => {
  const name = "n".repeat(200);
  let source = `Before.\n\nFirst[^${name}`;
  parseAnswerBlocks(source);
  source += "]";
  for (const suffix of ["", ":", " text", "\n\nTail."]) {
    source += suffix;
    expect(parseAnswerBlocks(source)).toEqual([source]);
  }
});
