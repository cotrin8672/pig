import X from "@lucide/solid/icons/x";
import { createMemo, For } from "solid-js";
import type { DraftContent } from "../shared/runtime-contract";
import { attachmentReads } from "./composer-attachments";
import { ImagePreview } from "./ImageGallery";
import { useTranslationDictionary } from "./i18n";
import { FileIcon } from "./primitives/FileIcon";
import { Spinner } from "./primitives/Spinner";
export function ComposerAttachments(
  props: Pick<DraftContent, "images" | "files"> & {
    loads: ReturnType<typeof attachmentReads.read>;
    onRemoveImage: (id: string) => void;
    onRemoveFile: (id: string) => void;
  },
) {
  const translationDictionary = useTranslationDictionary();
  const sources = createMemo(() =>
    props.images.map(
      ({ image }) => `data:${image.mimeType};base64,${image.data}`,
    ),
  );
  const removeButton = (name: () => string, onClick: () => void) => (
    <button
      type="button"
      class="composer-attachment-remove"
      aria-label={`${translationDictionary()["Remove attachment"]}: ${name()}`}
      onClick={onClick}
    >
      <X size={14} aria-hidden="true" />
    </button>
  );
  return (
    <>
      <For each={props.images} keyed={({ id }) => id}>
        {(item, index) => {
          const name = createMemo(() =>
            translationDictionary().imageN(index() + 1, props.images.length),
          );
          return (
            <div class="composer-attachment">
              <ImagePreview sources={sources()} index={index()} alt={name()} />
              {removeButton(name, () => props.onRemoveImage(item().id))}
            </div>
          );
        }}
      </For>

      <For each={props.files} keyed={(file) => file.id}>
        {(file) => (
          <div
            class="composer-attachment file"
            data-ui-surface="card"
            aria-description={file().path}
          >
            <FileIcon name={file().name} size={28} />
            <span>{file().name}</span>
            {removeButton(
              () => file().name,
              () => props.onRemoveFile(file().id),
            )}
          </div>
        )}
      </For>

      <For
        each={props.loads.filter((load) => load.preview)}
        keyed={({ id }) => id}
      >
        {(item) => (
          <div
            class={`composer-attachment pending ${item().kind === "file" ? "file" : ""}`}
            data-ui-surface="card"
            aria-description={item().name}
            aria-busy="true"
          >
            <Spinner size={22} />
            <span>{item().name}</span>
            {removeButton(
              () => item().name,
              () => attachmentReads.cancel(item().id),
            )}
          </div>
        )}
      </For>
    </>
  );
}
