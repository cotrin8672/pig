/** @jsxImportSource @solidjs/web */
import type { Meta } from "storybook-solidjs-vite";
import { FileIcon } from "../../mainview/primitives/FileIcon";
import { PrimitiveSpecimen } from "./PrimitiveSpecimen";
export default {
  title: "Design System/Primitives/FileIcon",
  component: FileIcon,
  parameters: {
    gallery: true,
  },
} satisfies Meta<typeof FileIcon>;
export const FileTypes = {
  name: "FileIcon",
  render: () => (
    <PrimitiveSpecimen
      title="FileIcon"
      intro="ファイル名の拡張子で種類を区別します。判別できない名前には汎用アイコンを使います。"
      context="ファイル添付"
      variants={[
        "slides.pptx",
        "report.docx",
        "document.pdf",
        "budget.xlsx",
        "photo.png",
        "logs.zip",
        "voice.wav",
        "clip.mp4",
        "data.csv",
        "notes.md",
        "main.ts",
        "LICENSE",
      ].map((name) => ({
        label: name,
        sample: <FileIcon name={name} size={28} />,
      }))}
    >
      <div class="ds-specimen-line">
        <FileIcon name="notes.md" size={28} />
        notes.md
      </div>
    </PrimitiveSpecimen>
  ),
};
