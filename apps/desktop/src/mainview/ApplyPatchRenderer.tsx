/** @jsxImportSource @solidjs/web */

import type { ChatRenderer, ChatRendererProps } from "@pig/chat-renderers";
import { Dynamic } from "@solidjs/web";
import { createMemo, For } from "solid-js";
import { type PatchFile, parsePatch } from "../shared/apply-patch";
import { attributeValue } from "./element-attributes";
import { CodeText, HighlightedDiff } from "./HighlightedCode";
import { useTranslationDictionary } from "./i18n";
import { ArrowRight, FileDiff, FileMinus, FilePen, FilePlus } from "./lucide";
import { ToolResultContent } from "./MessageContent";
import { languageFromPath } from "./syntax-highlighting";
import { ToolRow, toolTone } from "./ToolBlock";
import "./apply-patch.css";
const kinds = {
  add: {
    Icon: FilePlus,
    tone: "add",
    label: "patchAdded",
  },
  update: {
    Icon: FilePen,
    tone: "update",
    label: "patchUpdated",
  },
  move: {
    Icon: ArrowRight,
    tone: "move",
    label: "patchMoved",
  },
  delete: {
    Icon: FileMinus,
    tone: "delete",
    label: "patchDeleted",
  },
} as const;
const baseName = (path: string) => path.split(/[\\/]/).at(-1) ?? path;
function FileCard(_props: { file: PatchFile }) {
  const translationDictionary = useTranslationDictionary();
  const kind = createMemo(
    () => kinds[_props.file.moveTo ? "move" : _props.file.kind],
  );
  const path = createMemo(() => _props.file.moveTo ?? _props.file.path);
  return (
    <article class={`patch-file-card ${kind().tone}`}>
      <header>
        <Dynamic component={kind().Icon} size={13} />
        <code
          aria-description={attributeValue(
            _props.file.moveTo
              ? `${_props.file.path} → ${_props.file.moveTo}`
              : path(),
          )}
        >
          {_props.file.moveTo && (
            <>
              <span class="patch-file-from">{_props.file.path}</span> →{" "}
            </>
          )}
          {path()}
        </code>
        <span class="patch-file-kind">
          {translationDictionary()[kind().label]}
        </span>
      </header>
      {_props.file.kind === "add" && _props.file.hunks.length > 0 && (
        <pre class="tool-code">
          <CodeText
            text={_props.file.hunks.join("\n")}
            language={languageFromPath(path())}
          />
        </pre>
      )}
      {_props.file.kind === "update" && _props.file.hunks.length > 0 && (
        <HighlightedDiff
          text={_props.file.hunks.join("\n ...\n")}
          path={path()}
        />
      )}
    </article>
  );
}

/** Codex apply_patch: one card per file; the patch argument streams, so files appear while it runs. */
export function ApplyPatchRenderer(_props2: ChatRendererProps<"tool">) {
  const translationDictionary = useTranslationDictionary();
  const files = createMemo(() => {
    const patch = _props2.data.call.arguments?.patch;
    return parsePatch(typeof patch === "string" ? patch : "");
  });
  const added = createMemo(() =>
    files().reduce((sum, file) => sum + file.added, 0),
  );
  const removed = createMemo(() =>
    files().reduce((sum, file) => sum + file.removed, 0),
  );
  const status = createMemo(() =>
    toolTone(_props2.data.state, _props2.data.live),
  );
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
      state={_props2.data.state}
      status={status()}
    >
      {status() === "error" && (
        <ToolResultContent result={_props2.data.state?.result} />
      )}
      <div class="patch-files">
        {
          <For each={files()} keyed={false}>
            {(_item, _index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: A patch may touch the same path twice.
              <FileCard file={_item()} />
            )}
          </For>
        }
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
