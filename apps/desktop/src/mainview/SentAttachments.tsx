import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { ImageGallery } from "./ImageGallery";
import { FileIcon } from "./primitives/FileIcon";
import { rpc } from "./rpc";
export function SentAttachments(_props: { paths: string[] }) {
  return (
    <div class="sent-attachments">
      {
        <For each={_props.paths} keyed={(path) => path}>
          {(_item, _index) => <SentAttachment path={_item()} />}
        </For>
      }
    </div>
  );
}
function SentAttachment(_props2: { path: string }) {
  const image = createMemo(() => /\.(png|jpe?g|gif|webp)$/i.test(_props2.path));
  const [src, setSrc] = createSignal<string | null>(null);
  createEffect(
    createMemo(() => [_props2.path, image()], {
      equals: shallow,
    }),
    () => {
      setSrc(null);
      const _current = image(),
        _current2 = _props2.path;
      if (!_current) return;
      let active = true;
      void rpc.request
        .attachmentPreview({
          path: _current2,
        })
        .then((value) => {
          if (active) setSrc(value);
        })
        .catch(() => {
          /* Unavailable files keep their attachment card. */
        });
      return () => {
        active = false;
      };
    },
  );
  const name = createMemo(
    () => _props2.path.split(/[\\/]/).pop() ?? _props2.path,
  );
  return (
    <Show
      when={src()}
      fallback={
        <div
          class="sent-attachment"
          aria-description={attributeValue(_props2.path)}
        >
          <FileIcon name={name()} size={24} />
          <span>{name()}</span>
        </div>
      }
    >
      {(source) => <ImageGallery sources={[source()]} />}
    </Show>
  );
}
