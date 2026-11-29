import { expect, test } from "bun:test";
import { fileLinkAction, isFileLink } from "./file-links";

test("only images and explicitly supported documents are opened instead of revealed", () => {
  for (const extension of ["png", "jpg", "jpeg", "gif", "webp"])
    expect(fileLinkAction(`C:/work/image.${extension.toUpperCase()}`)).toBe(
      "image",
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
    expect(fileLinkAction(`C:/work/document.${extension.toUpperCase()}`)).toBe(
      "default",
    );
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
    expect(fileLinkAction(`C:/work/${name}`)).toBe("reveal");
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
