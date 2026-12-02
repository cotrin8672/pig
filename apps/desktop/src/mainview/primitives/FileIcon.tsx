import { Dynamic } from "@solidjs/web";
import { createMemo } from "solid-js";
import FileArchive from "@lucide/solid/icons/file-archive";
import FileAudio from "@lucide/solid/icons/file-headphone";
import FileCode from "@lucide/solid/icons/file-code";
import FileImage from "@lucide/solid/icons/file-image";
import FileSpreadsheet from "@lucide/solid/icons/file-spreadsheet";
import FileText from "@lucide/solid/icons/file-text";
import FileType from "@lucide/solid/icons/file-type";
import FileVideo from "@lucide/solid/icons/file-play";
import GenericFile from "@lucide/solid/icons/file";
import Presentation from "@lucide/solid/icons/presentation";

const fileIcons: [RegExp, typeof GenericFile][] = [
  [/\.(zip|7z|rar|tar|gz|tgz|bz2|xz)$/i, FileArchive],
  [/\.(mp3|wav|flac|ogg|m4a|aac)$/i, FileAudio],
  [/\.(mp4|mov|mkv|webm|avi)$/i, FileVideo],
  [/\.(png|jpe?g|gif|webp|svg|bmp|ico|tiff?|avif|heic)$/i, FileImage],
  [/\.(pptx?|ppsx?|potx?|odp)$/i, Presentation],
  [/\.pdf$/i, FileType],
  [/\.(csv|tsv|xlsx?|xlsm|xlsb|ods)$/i, FileSpreadsheet],
  [/\.(md|txt|docx?|odt|rtf|log)$/i, FileText],
  [
    /\.(ts|tsx|js|jsx|json|ya?ml|toml|py|rs|go|java|kt|c|cc|cpp|h|hpp|cs|rb|php|sh|ps1|html|css|sql|xml)$/i,
    FileCode,
  ],
];
export function FileIcon(_props: { name: string; size: number }) {
  const Icon = createMemo(
    () =>
      fileIcons.find(([pattern]) => pattern.test(_props.name))?.[1] ??
      GenericFile,
  );
  return <Dynamic component={Icon()} size={_props.size} aria-hidden="true" />;
}
