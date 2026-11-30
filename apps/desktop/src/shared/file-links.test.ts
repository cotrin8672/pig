import { expect, test } from "bun:test";
import { isFileLink, isLocalImageLink } from "./file-links";

test("only supported local image destinations can request image previews", () => {
  for (const extension of ["png", "jpg", "jpeg", "gif", "webp"])
    expect(isLocalImageLink(`C:/work/image.${extension.toUpperCase()}`)).toBe(
      true,
    );
  for (const extension of [
    "html",
    "htm",
    "pdf",
    "txt",
    "md",
    "markdown",
    "rtf",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "ppt",
    "pptx",
    "odt",
    "odp",
    "ods",
    "csv",
    "epub",
  ])
    expect(
      isLocalImageLink(`C:/work/document.${extension.toUpperCase()}`),
    ).toBe(false);
  for (const name of [
    "source.ts",
    "source.js",
    "script.ps1",
    "script.bat",
    "script.cmd",
    "app.exe",
    "shortcut.lnk",
    "site.url",
    "app.hta",
    "help.chm",
    "macro.docm",
    "macro.xlsm",
    "document.pdf.exe",
    "document.html.lnk",
    "unknown.xyz",
    "README",
  ])
    expect(isLocalImageLink(`C:/work/${name}`)).toBe(false);
  for (const href of [
    "https://example.com/image.png",
    "//example.com/image.png",
    "javascript:image.png",
    "image%xx.png",
  ])
    expect(isLocalImageLink(href)).toBe(false);
  expect(isLocalImageLink("image%20one.PNG")).toBe(true);
  expect(isLocalImageLink("file:///C:/work/image.png#preview")).toBe(true);
});

test("Windows UNC and file URLs are local links, protocol-relative websites are not", () => {
  for (const href of [
    "\\\\server\\share\\report.html",
    "%5C%5Cserver%5Cshare%5Creport.html",
    "file://server/share/report.html",
  ])
    expect(isFileLink(href)).toBe(true);
  for (const href of [
    "//example.com/docs",
    "https://example.com",
    "javascript:bad",
  ])
    expect(isFileLink(href)).toBe(false);
});
