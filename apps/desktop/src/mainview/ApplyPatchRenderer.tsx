import ArrowRight from "@lucide/solid/icons/arrow-right";
import FileDiff from "@lucide/solid/icons/file-diff";
import FileMinus from "@lucide/solid/icons/file-minus";
import FilePen from "@lucide/solid/icons/file-pen";
import FilePlus from "@lucide/solid/icons/file-plus";
import type { ChatRenderer, ChatRendererProps } from "@pig/chat-renderers";
import { Dynamic } from "@solidjs/web";
import { createMemo, For } from "solid-js";
import { type PatchFile, parsePatch } from "../shared/apply-patch";
import { CodeText, HighlightedDiff } from "./HighlightedCode";
import { useTranslationDictionary } from "./i18n";
import { ToolResultContent } from "./MessageContent";
import { languageFromPath } from "./syntax-highlighting";
import { ToolRow, toolTone } from "./ToolBlock";
import "./apply-patch.css";
const kinds = {
  add: { Icon: FilePlus, tone: "add", label: "patchAdded" },
  update: { Icon: FilePen, tone: "update", label: "patchUpdated" },
  move: { Icon: ArrowRight, tone: "move", label: "patchMoved" },
  delete: { Icon: FileMinus, tone: "delete", label: "patchDeleted" },
} as const;
const baseName = (path: string) => path.split(/[\\/]/).at(-1) ?? path;
function FileCard(props: { file: PatchFile }) {
  const translationDictionary = useTranslationDictionary();
  const kind = createMemo(
    () => kinds[props.file.moveTo ? "move" : props.file.kind],
  );
  const path = createMemo(() => props.file.moveTo ?? props.file.path);
  return (
    <article class={`patch-file-card ${kind().tone}`}>
      <header>
        <Dynamic component={kind().Icon} size={13} />
        <code
          aria-description={
            props.file.moveTo
              ? `${props.file.path} → ${props.file.moveTo}`
              : path()
          }
        >
          {props.file.moveTo && (
            <>
              <span class="patch-file-from">{props.file.path}</span> →{" "}
            </>
          )}
          {path()}
        </code>
        <span class="patch-file-kind">
          {translationDictionary()[kind().label]}
        </span>
      </header>
      {props.file.kind === "add" && props.file.hunks.length > 0 && (
        <pre class="tool-code">
          <CodeText
            text={props.file.hunks.join("\n")}
            language={languageFromPath(path())}
          />
        </pre>
      )}
      {props.file.kind === "update" && props.file.hunks.length > 0 && (
        <HighlightedDiff
          text={props.file.hunks.join("\n ...\n")}
          path={path()}
        />
      )}
    </article>
  );
}

/** Codex apply_patch: one card per file; the patch argument streams, so files appear while it runs. */
export function ApplyPatchRenderer(props: ChatRendererProps<"tool">) {
  const translationDictionary = useTranslationDictionary();
  const files = createMemo(() => {
    const patch = props.data.call.arguments?.patch;
    return parsePatch(typeof patch === "string" ? patch : "");
  });
  const added = createMemo(() =>
    files().reduce((sum, file) => sum + file.added, 0),
  );
  const removed = createMemo(() =>
    files().reduce((sum, file) => sum + file.removed, 0),
  );
  const status = createMemo(() => toolTone(props.data.state, props.data.live));
  const target = createMemo(() => {
    const items = files(),
      first = items[0];
    return items.length === 1 && first
      ? (first.moveTo ?? first.path)
      : `${translationDictionary().patchFiles(items.length)} · ${items.map((file) => baseName(file.moveTo ?? file.path)).join(", ")}`;
  });
  return (
    <ToolRow
      defaultOpen
      icon={<FileDiff size={14} />}
      verb={translationDictionary().Patch}
      target={target()}
      meta={
        <>
          <span class="tool-add">+{added()}</span>
          <span class="tool-del">−{removed()}</span>
        </>
      }
      state={props.data.state}
      status={status()}
    >
      {status() === "error" && (
        <ToolResultContent result={props.data.state?.result} />
      )}
      <div class="patch-files">
        <For each={files()} keyed={false}>
          {(item) => <FileCard file={item()} />}
        </For>
      </div>
    </ToolRow>
  );
}
export const applyPatchRenderer: ChatRenderer<"tool"> = {
  id: "builtin:apply-patch",
  kind: "tool",
  match: (data) => !data.card && data.call.name === "apply_patch",
  component: ApplyPatchRenderer,
};
