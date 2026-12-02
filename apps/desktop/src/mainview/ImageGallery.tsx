import Check from "@lucide/solid/icons/check";
import ChevronLeft from "@lucide/solid/icons/chevron-left";
import ChevronRight from "@lucide/solid/icons/chevron-right";
import Copy from "@lucide/solid/icons/copy";
import Download from "@lucide/solid/icons/download";
import X from "@lucide/solid/icons/x";
import type { ChatRendererProps } from "@pig/chat-renderers";
import { Portal } from "@solidjs/web";
import {
  createMemo,
  createSignal,
  For,
  onCleanup,
  onSettled,
  Show,
  untrack,
} from "solid-js";
import { ChatContent } from "./ChatContent";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { rpc } from "./rpc";
import { showError } from "./store";

const imageIndex = (value: number, count: number) =>
  Math.max(0, Math.min(Math.trunc(value) || 0, count - 1));

// Right-click opens the native Copy/Save menu instead of the webview's default menu.
function openImageMenu(event: MouseEvent, src: string) {
  event.preventDefault();
  event.stopPropagation();
  rpc.send.imageMenu({ src });
}

/** One large preview plus a vertical thumbnail rail for multiple images (PI-Desktop style). */
export function ImageGallery(props: ChatRendererProps<"image">["data"]) {
  return (
    <ChatContent
      kind="image"
      data={{ sources: props.sources, alt: props.alt }}
      builtin={BuiltinImageGallery}
    />
  );
}
export function BuiltinImageGallery(props: ChatRendererProps<"image">) {
  const alt = createMemo(() => props.data.alt);
  const sources = createMemo(() => props.data.sources);
  const translationDictionary = useTranslationDictionary();
  const [current, setCurrent] = createSignal(0);
  const index = createMemo(() => imageIndex(current(), sources().length));
  const src = createMemo(() => sources()[index()]);
  return (
    <Show
      when={!src()}
      fallback={
        <span class={`image-set${sources().length > 1 ? " is-multiple" : ""}`}>
          <ImagePreview
            sources={sources()}
            index={index()}
            alt={alt()}
            onViewed={setCurrent}
          />
          {sources().length > 1 && (
            <span class="image-thumbnails">
              <For each={sources()} keyed={false}>
                {(item, position) => (
                  <button
                    type="button"
                    class="image-thumb"
                    aria-label={translationDictionary().imageN(
                      position + 1,
                      sources().length,
                    )}
                    aria-current={attributeValue(position === index())}
                    onClick={() => setCurrent(position)}
                    onContextMenu={(e) => openImageMenu(e, item())}
                  >
                    <img src={item()} alt="" loading="lazy" />
                  </button>
                )}
              </For>
            </span>
          )}
        </span>
      }
    >
      {null}
    </Show>
  );
}

/** Shared trigger and viewer for message images and unsent attachments. */
export function ImagePreview(props: {
  sources: string[];
  index?: number;
  alt?: string;
  onViewed?: (index: number) => void;
}) {
  const translationDictionary = useTranslationDictionary();
  let trigger: HTMLButtonElement | null = null;
  let disposed = false,
    focusFrame: number | undefined;
  const index = createMemo(() =>
    imageIndex(props.index ?? 0, props.sources.length),
  );
  const src = createMemo(() => props.sources[index()]);
  const available = createMemo(() => !!src());
  // The viewer closes whenever the image appears or disappears.
  const [viewing, setViewing] = createSignal(() => {
    available();
    return false;
  });
  onCleanup(() => {
    disposed = true;
    if (focusFrame !== undefined) cancelAnimationFrame(focusFrame);
  });
  function open() {
    if (focusFrame !== undefined) cancelAnimationFrame(focusFrame);
    focusFrame = undefined;
    setViewing(true);
  }
  return (
    <Show
      when={!src()}
      fallback={
        <>
          <button
            type="button"
            class="image-preview"
            ref={(_element) => (trigger = _element)}
            aria-label={
              props.alt
                ? `${translationDictionary()["Open image"]}: ${props.alt}`
                : translationDictionary()["Open image"]
            }
            onClick={open}
            onContextMenu={(e) => {
              const source = src();
              if (source) openImageMenu(e, source);
            }}
          >
            <img
              src={src()}
              alt={props.alt ?? translationDictionary().Image}
              loading="lazy"
            />
          </button>
          {viewing() && (
            <Portal mount={document.body}>
              <ImageViewer
                sources={props.sources}
                start={index()}
                alt={props.alt}
                onClose={(last) => {
                  if (disposed) return;
                  const target = trigger;
                  props.onViewed?.(last);
                  if (disposed) return;
                  setViewing(false);
                  if (focusFrame !== undefined)
                    cancelAnimationFrame(focusFrame);
                  focusFrame = requestAnimationFrame(() => {
                    focusFrame = undefined;
                    if (
                      !disposed &&
                      !viewing() &&
                      target?.isConnected &&
                      trigger === target
                    )
                      target.focus();
                  });
                }}
              />
            </Portal>
          )}
        </>
      }
    >
      {null}
    </Show>
  );
}
export function ImageViewer(props: {
  sources: string[];
  start: number;
  alt?: string;
  onClose: (index: number) => void;
}) {
  const translationDictionary = useTranslationDictionary();
  let dialog: HTMLDialogElement | null = null;
  let disposed = false,
    closed = false,
    copyRequest = 0;
  onCleanup(() => {
    disposed = true;
    copyRequest++;
  });
  const count = createMemo(() => props.sources.length);
  // A changed image count clamps the position the viewer keeps.
  const [current, setIndex] = createSignal<number>((previous) =>
    imageIndex(previous ?? untrack(() => props.start), count()),
  );
  const index = createMemo(() => imageIndex(current(), count()));
  const src = createMemo(() => props.sources[index()]);
  const [actualSize, setActualSize] = createSignal(() => {
    src();
    return false;
  });
  const [copied, setCopied] = createSignal<string>();
  const multiple = createMemo(() => count() > 1);
  const caption = createMemo(() =>
    multiple()
      ? translationDictionary().imageN(index() + 1, count())
      : translationDictionary().Image,
  );
  onSettled(() => {
    const node = dialog;
    if (!node) return;
    if (node.isConnected && !node.open) node.showModal();
    return () => {
      if (node.open) node.close();
    };
  });
  function close() {
    if (disposed || closed) return;
    closed = true;
    copyRequest++;
    const last = index();
    if (dialog?.open) dialog.close();
    props.onClose(last);
  }
  function go(step: number) {
    const length = count();
    if (disposed || closed || !length) return;
    setIndex((value) => (imageIndex(value, length) + step + length) % length);
    setActualSize(false);
  }
  function copy() {
    const source = src();
    if (disposed || closed || !source) return;
    const request = ++copyRequest;
    void rpc.request
      .copyImage({ src: source })
      .then(() => {
        if (!disposed && !closed && request === copyRequest) setCopied(source);
      })
      .catch(showError);
  }
  function save() {
    const source = src();
    if (!disposed && !closed && source)
      void rpc.request.saveImage({ src: source }).catch(showError);
  }
  return (
    <dialog
      ref={(_element2) => (dialog = _element2)}
      class="image-viewer window-no-drag"
      aria-label={caption()}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClose={close}
      onKeyDown={(e) => {
        if (e.isComposing || e.keyCode === 229) return;
        if (multiple() && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
          e.preventDefault();
          go(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
      onClick={(e) => {
        if (!(e.target instanceof Element) || !e.target.closest("button"))
          close();
      }}
    >
      <header class="image-viewer-header">
        <strong>{caption()}</strong>
        <button
          type="button"
          aria-label={translationDictionary()["Copy image"]}
          onClick={copy}
        >
          {copied() === src() ? <Check size={18} /> : <Copy size={18} />}
        </button>
        <button
          type="button"
          aria-label={translationDictionary()["Save image"]}
          onClick={save}
        >
          <Download size={18} />
        </button>
        <button
          type="button"
          aria-label={translationDictionary()["Close image viewer"]}
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <div class="image-viewer-body">
        {multiple() && (
          <div class="image-viewer-thumbs">
            <For each={props.sources} keyed={false}>
              {(item, position) => (
                <button
                  type="button"
                  class="image-thumb"
                  aria-label={translationDictionary().imageN(
                    position + 1,
                    props.sources.length,
                  )}
                  aria-current={attributeValue(position === index())}
                  onClick={() => {
                    setIndex(position);
                    setActualSize(false);
                  }}
                >
                  <img src={item()} alt="" />
                </button>
              )}
            </For>
          </div>
        )}
        <div class="image-viewer-viewport">
          <button
            type="button"
            class="image-viewer-zoom"
            data-actual={attributeValue(actualSize())}
            aria-pressed={attributeValue(actualSize())}
            aria-label={translationDictionary()["Toggle actual size"]}
            onClick={() => setActualSize((value) => !value)}
            onContextMenu={(e) => {
              const source = src();
              if (source) openImageMenu(e, source);
            }}
          >
            <img src={src()} alt={props.alt ?? translationDictionary().Image} />
          </button>
        </div>
      </div>
      {multiple() && (
        <footer class="image-viewer-footer">
          <button
            type="button"
            aria-label={translationDictionary()["Previous image"]}
            onClick={() => go(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <output>
            {index() + 1} / {props.sources.length}
          </output>
          <button
            type="button"
            aria-label={translationDictionary()["Next image"]}
            onClick={() => go(1)}
          >
            <ChevronRight size={18} />
          </button>
        </footer>
      )}
    </dialog>
  );
}
