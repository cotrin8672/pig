import { expect, test } from "bun:test";
import { visit } from "unist-util-visit";
import { parseAnswerBlock } from "./answer-markdown-engine";
import { literalMarkdown } from "./markdown-depth";

test("the depth fallback retains the complete answer as text", () => {
  const source = "> ".repeat(70) + "quoted text";
  expect(parseAnswerBlock(source, false)).toEqual(literalMarkdown(source));
});

test("the standard HTML handler retains literal text and never renders raw HTML", () => {
  for (const streaming of [false, true]) {
    const tree = parseAnswerBlock(
      '<script>alert("unsafe")</script>\n\nText <b>literal</b>.',
      streaming,
    );
    const text: string[] = [];
    visit(tree, (node) => {
      expect(node.type).not.toBe("raw");
      if (node.type === "element")
        expect(["script", "b"]).not.toContain(node.tagName);
      if (node.type === "text") text.push(node.value);
    });
    expect(text.join("")).toContain('<script>alert("unsafe")</script>');
    expect(text.join("")).toContain("Text <b>literal</b>.");
  }
});

test("remark-rehype preserves fence metadata without a second custom transform", () => {
  const tree = parseAnswerBlock(
    '```ts title="example"\nconst n = 1;\n```',
    false,
  );
  let found = false;
  visit(tree, "element", (node) => {
    if (node.tagName !== "code") return;
    found = true;
    expect(node.data?.meta).toBe('title="example"');
    expect(node.properties.className).toEqual(["language-ts"]);
  });
  expect(found).toBe(true);
});
