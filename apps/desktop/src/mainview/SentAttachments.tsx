import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { ImageGallery } from "./ImageGallery";
import { FileIcon } from "./primitives/FileIcon";
import { rpc } from "./rpc";
import { whileCurrent } from "./while-current";
export function SentAttachments(props: { paths: string[] }) {
  return (
    <div class="sent-attachments">
      <For each={props.paths}>{(item) => <SentAttachment path={item} />}</For>
    </div>
  );
}
function SentAttachment(props: { path: string }) {
  const image = createMemo(() => /\.(png|jpe?g|gif|webp)$/i.test(props.path));
  const [src, setSrc] = createSignal<string | null>(null);
  createEffect(
    createMemo(() => [props.path, image()] as const, {
      equals: shallow,
    }),
    ([path, isImage]) => {
      setSrc(null);
      // Unavailable files keep their attachment card.
      if (isImage)
        return whileCurrent(rpc.request.attachmentPreview({ path }), setSrc);
    },
  );
  const name = createMemo(() => props.path.split(/[\\/]/).pop() ?? props.path);
  return (
    <Show
      when={src()}
      fallback={
        <div class="sent-attachment" aria-description={props.path}>
          <FileIcon name={name()} size={24} />
          <span>{name()}</span>
        </div>
      }
    >
      {(source) => <ImageGallery sources={[source()]} />}
    </Show>
  );
}
