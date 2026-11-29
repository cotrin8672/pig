import { expect, test } from "bun:test";
import type { Element, Root } from "hast";
import { answerPresentation } from "./answer-presentation";

test("answer presentation retains root nodes, native classes, and list/image structure", () => {
  const heading: Element = {
    type: "element",
    tagName: "h1",
    properties: { className: ["text-xl"] },
    children: [{ type: "text", value: "Title" }],
  };
  const image: Element = {
    type: "element",
    tagName: "img",
    properties: { src: "/image.png" },
    children: [],
  };
  const list: Element = {
    type: "element",
    tagName: "li",
    properties: {},
    children: [
      { type: "text", value: "\n" },
      {
        type: "element",
        tagName: "p",
        properties: {},
        children: [{ type: "text", value: "item" }],
      },
    ],
  };
  const tree: Root = {
    type: "root",
    children: [
      { type: "doctype" },
      heading,
      list,
      { type: "element", tagName: "p", properties: {}, children: [image] },
    ],
  };
  expect(answerPresentation(tree)).toBe(tree);
  expect(tree.children[0]).toEqual({ type: "doctype" });
  expect(heading.properties.className).toEqual([
    "mt-6",
    "mb-2",
    "font-semibold",
    "text-xl",
  ]);
  expect(heading.properties.dataStreamdown).toBe("heading-1");
  expect(list.children).toEqual([{ type: "text", value: "item" }]);
  expect(tree.children[3]).toBe(image);
});

test("answer footnotes discard only empty references", () => {
  const ref = (): Element => ({
    type: "element",
    tagName: "a",
    properties: { dataFootnoteBackref: "" },
    children: [{ type: "text", value: "↩" }],
  });
  const kept: Element = {
    type: "element",
    tagName: "li",
    properties: {},
    children: [
      {
        type: "element",
        tagName: "p",
        properties: {},
        children: [{ type: "text", value: "note" }, ref()],
      },
    ],
  };
  const list: Element = {
    type: "element",
    tagName: "ol",
    properties: {},
    children: [
      { type: "element", tagName: "li", properties: {}, children: [ref()] },
      kept,
    ],
  };
  answerPresentation({
    type: "root",
    children: [
      {
        type: "element",
        tagName: "section",
        properties: { dataFootnotes: true },
        children: [list],
      },
    ],
  });
  expect(list.children).toHaveLength(1);
  expect(list.children[0]).toBe(kept);
  expect(kept.children[0]).toEqual({ type: "text", value: "note" });
});
