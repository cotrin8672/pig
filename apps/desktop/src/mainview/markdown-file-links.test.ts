import { expect, test } from "bun:test";
import type { Root } from "hast";
import { visit } from "unist-util-visit";
import { normalizeMath } from "../shared/math";
import { parseAnswerBlock } from "./answer-markdown-engine";
import { parseMarkdown } from "./markdown-engine";

const links = (tree: Root) => {
  const result: string[] = [];
  visit(tree, "element", (node) => {
    if (node.tagName === "a") result.push(String(node.properties.href));
  });
  return result;
};

test("both Markdown engines preserve raw, escaped and referenced UNC destinations", () => {
  const unc = "\\\\server\\share\\_notes\\手順 (1).html";
  const encoded = encodeURI(unc);
  for (const streaming of [false, true])
    for (const source of [
      `[file](<${unc}>)`,
      `[file](<${unc.replaceAll("\\", "\\\\")}>)`,
      `[file](<${unc}> "title")`,
      `[file](${encoded})`,
      `[file][ref]\n\n[ref]: <${unc}>`,
      `[file][]\n\n[file]: <${unc}>`,
      `🍵\r\n\r\n> [file](<${unc}>)`,
      `[code \`](not a destination)\`](<${unc}>)`,
    ]) {
      for (const tree of [
        parseMarkdown(source, streaming).tree,
        parseAnswerBlock(source, streaming),
      ])
        expect(links(tree)).toEqual([encoded]);
    }
});

test("UNC handling preserves URL entities and never promotes a single rooted separator", () => {
  for (const parse of [
    (text: string) => parseMarkdown(text).tree,
    (text: string) => parseAnswerBlock(text, false),
  ]) {
    expect(links(parse("[file](\\\\server\\share\\a&amp;b.html)"))).toEqual([
      "%5C%5Cserver%5Cshare%5Ca&b.html",
    ]);
    expect(links(parse("[root](\\root\\file.html)"))).toEqual([
      "%5Croot%5Cfile.html",
    ]);
    expect(links(parse("[root](%5Croot%5Cfile.html)"))).toEqual([
      "%5Croot%5Cfile.html",
    ]);
    expect(links(parse("[web](//example.com/page.html)"))).toEqual([
      "//example.com/page.html",
    ]);
    expect(
      links(parse('[root](\\root\\file.html "not \\\\server\\share")')),
    ).toEqual(["%5Croot%5Cfile.html"]);
    expect(
      links(parse("`[not a link](\\\\server\\share\\file.html)`")),
    ).toEqual([]);
    expect(
      links(
        parse(
          "[share](\\\\server\\share\\file.html) [root](\\root\\file.html) [web](//example.com/page)",
        ),
      ),
    ).toEqual([
      "%5C%5Cserver%5Cshare%5Cfile.html",
      "%5Croot%5Cfile.html",
      "//example.com/page",
    ]);
  }
});

test("the displayed Markdown pipeline does not rewrite parentheses in escaped UNC filenames as math", () => {
  const path = "\\\\server\\share\\report(1).html";
  const escaped = path
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)");
  const source = normalizeMath(`[file](<${escaped}>)`);
  expect(links(parseMarkdown(source).tree)).toEqual([encodeURI(path)]);
  expect(links(parseAnswerBlock(source, false))).toEqual([encodeURI(path)]);
});
