import { expect, test } from "bun:test";
import { isLocalImageLink } from "../shared/file-links";
import { markdownUrl, safeMarkdownUrl } from "./markdown-url";

test("native URL policy preserves the reference protocol and delimiter rules", () => {
  for (const value of [
    "",
    "relative",
    "../file.md",
    "/path:a",
    "//example.com/a",
    "?next=javascript:bad",
    "#javascript:bad",
    "a/b:c",
    "a?b:c",
    "a#b:c",
    "http://example.com",
    "HTTPS://example.com",
    "mailto:a@example.com",
    "irc://chat",
    "ircs:chat",
    "xmpp:chat",
    "javascript%3Abad",
  ])
    expect(safeMarkdownUrl(value)).toBe(value);
  for (const value of [
    ":",
    "::",
    "javascript:alert(1)",
    "data:text/html,bad",
    "file:///C:/a",
    "C:\\a",
    "httpx:bad",
    "\nhttps://example.com",
    "java\tscript:bad",
    "🍵:x",
  ])
    expect(safeMarkdownUrl(value)).toBe("");
});

test("only local raster image destinations survive as image sources", () => {
  for (const href of [
    "C:/Temp/screenshot.png",
    "file:///C:/Temp/screen%20shot.PNG",
    "/tmp/screenshot.webp",
    "../screenshots/a.jpg",
    "./chart.gif",
  ]) {
    expect(isLocalImageLink(href)).toBe(true);
    expect(
      markdownUrl(href, "src", {
        type: "element",
        tagName: "img",
        properties: {},
        children: [],
      }),
    ).toBe(href);
  }
  for (const href of [
    "C:/Temp/secrets.txt",
    "file:///C:/Temp/chart.svg",
    "javascript:alert(1)",
    "data:image/png;base64,AAAA",
    "file:///C:/Temp/bad%xx.png",
    "https://example.com/chart.png",
  ])
    expect(isLocalImageLink(href)).toBe(false);
});
