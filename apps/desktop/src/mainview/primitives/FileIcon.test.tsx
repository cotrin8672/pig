import { expect, test } from "bun:test";
import { renderMarkup } from "../../../scripts/ssr-markup";
import { FileIcon } from "./FileIcon";

test("attachment file types select the same decorative icons at any size", () => {
  for (const [names, icon] of [
    [["slides.pptx", "SLIDES.PPT", "slides.odp"], "presentation"],
    [["document.pdf", "DOCUMENT.PDF"], "file-type"],
    [["report.docx", "report.doc", "report.odt", "notes.md"], "file-text"],
    [
      ["budget.xlsx", "budget.xls", "budget.xlsm", "data.csv"],
      "file-spreadsheet",
    ],
    [["photo.png", "photo.JPG", "drawing.svg"], "file-image"],
    [["archive.zip"], "file-archive"],
    [["voice.wav"], "file-audio"],
    [["clip.mp4"], "file-video"],
    [["main.ts"], "file-code"],
    [["LICENSE", "unknown.xyz", "document.pdf.exe"], "file"],
  ] as const)
    for (const name of names) {
      const html = renderMarkup(() => <FileIcon name={name} size={28} />);
      const classes = /class="([^"]+)"/.exec(html)?.[1].split(/\s+/);
      expect(classes).toContain("lucide");
      expect(classes).toContain(`lucide-${icon}`);
      expect(html).toContain('width="28"');
      expect(html).toContain('aria-hidden="true"');
    }
});
