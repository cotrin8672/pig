/** @jsxImportSource @solidjs/web */

import { createMemo, For } from "solid-js";
import type { DraftContent } from "../shared/runtime-contract";
import { attachmentReads } from "./composer-attachments";
import { attributeValue } from "./element-attributes";
import { ImagePreview } from "./ImageGallery";
import { useTranslationDictionary } from "./i18n";
import { X } from "./lucide";
import { FileIcon } from "./primitives/FileIcon";
import { Spinner } from "./primitives/Spinner";
export function ComposerAttachments(
  _props: Pick<DraftContent, "images" | "files"> & {
    loads: ReturnType<typeof attachmentReads.read>;
    onRemoveImage: (id: string) => void;
    onRemoveFile: (id: string) => void;
  },
) {
  const translationDictionary = useTranslationDictionary();
  const sources = createMemo(() =>
    _props.images.map(
      ({ image }) => `data:${image.mimeType};base64,${image.data}`,
    ),
  );
  const removeButton = (name: () => string, onClick: () => void) => (
    <button
      type="button"
      class="composer-attachment-remove"
      aria-label={attributeValue(
        `${translationDictionary()["Remove attachment"]}: ${name()}`,
      )}
      onClick={onClick}
    >
      <X size={14} aria-hidden="true" />
    </button>
  );
  return (
    <>
      {
        <For each={_props.images} keyed={({ id }) => id}>
          {(_item, _index) => {
            const name = createMemo(() =>
              translationDictionary().imageN(
                _index() + 1,
                _props.images.length,
              ),
            );
            return (
              <div class="composer-attachment">
                <ImagePreview
                  sources={sources()}
                  index={_index()}
                  alt={name()}
                />
                {removeButton(name, () => _props.onRemoveImage(_item().id))}
              </div>
            );
          }}
        </For>
      }
      <For each={_props.files} keyed={(file) => file.id}>
        {(file) => (
          <div
            class="composer-attachment file"
            data-ui-surface="card"
            aria-description={attributeValue(file().path)}
          >
            <FileIcon name={file().name} size={28} />
            <span>{file().name}</span>
            {removeButton(
              () => file().name,
              () => _props.onRemoveFile(file().id),
            )}
          </div>
        )}
      </For>
      {
        <For
          each={_props.loads.filter((load) => load.preview)}
          keyed={({ id, kind, name }) => id}
        >
          {(_item2, _index2) => (
            <div
              class={`composer-attachment pending ${_item2().kind === "file" ? "file" : ""}`}
              data-ui-surface="card"
              aria-description={attributeValue(_item2().name)}
              aria-busy="true"
            >
              <Spinner size={22} />
              <span>{_item2().name}</span>
              {removeButton(
                () => _item2().name,
                () => attachmentReads.cancel(_item2().id),
              )}
            </div>
          )}
        </For>
      }
    </>
  );
}
