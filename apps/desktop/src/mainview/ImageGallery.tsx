import type { ChatRendererProps } from "@pig/chat-renderers";
import { Portal } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onSettled,
  untrack,
} from "solid-js";
import { ChatContent } from "./ChatContent";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { Check, ChevronLeft, ChevronRight, Copy, Download, X } from "./lucide";
import { rpc } from "./rpc";
import { showError } from "./store";

const imageIndex = (value: number, count: number) =>
  Math.max(0, Math.min(Math.trunc(value) || 0, count - 1));

// Right-click opens the native Copy/Save menu instead of the webview's default menu.
function openImageMenu(event: MouseEvent, src: string) {
  event.preventDefault();
  event.stopPropagation();
  rpc.send.imageMenu({
    src,
  });
}

/** One large preview plus a vertical thumbnail rail for multiple images (PI-Desktop style). */
export function ImageGallery(_props: ChatRendererProps<"image">["data"]) {
  return (
    <ChatContent
      kind="image"
      data={{
        sources: _props.sources,
        alt: _props.alt,
      }}
      builtin={BuiltinImageGallery}
    />
  );
}
export function BuiltinImageGallery(_props2: ChatRendererProps<"image">) {
  const translationDictionary = useTranslationDictionary();
  const [current, setCurrent] = createSignal(0);
  const sources = createMemo(() => _props2.data.sources);
  const alt = createMemo(() => _props2.data.alt);
  const index = createMemo(() => imageIndex(current(), sources().length));
  const src = createMemo(() => sources()[index()]);
  return (
    <>
      {!src() ? null : (
        <span class={`image-set${sources().length > 1 ? " is-multiple" : ""}`}>
          <ImagePreview
            sources={sources()}
            index={index()}
            alt={alt()}
            onViewed={setCurrent}
          />
          {sources().length > 1 && (
            <span class="image-thumbnails">
              {
                <For each={sources()} keyed={false}>
                  {(_item, _index) => (
                    <button
                      // biome-ignore lint/suspicious/noArrayIndexKey: Message images are immutable and ordered.
                      type="button"
                      class="image-thumb"
                      aria-label={attributeValue(
                        translationDictionary().imageN(
                          _index + 1,
                          sources().length,
                        ),
                      )}
                      aria-current={attributeValue(_index === index())}
                      onClick={() => setCurrent(_index)}
                      onContextMenu={(e) => openImageMenu(e, _item())}
                    >
                      <img src={_item()} alt="" loading="lazy" />
                    </button>
                  )}
                </For>
              }
            </span>
          )}
        </span>
      )}
    </>
  );
}

/** Shared trigger and viewer for message images and unsent attachments. */
export function ImagePreview(_props3: {
  sources: string[];
  index?: number;
  alt?: string;
  onViewed?: (index: number) => void;
}) {
  const translationDictionary = useTranslationDictionary();
  const [viewing, setViewing] = createSignal(false);
  const trigger: { current: HTMLButtonElement | null } = {
    current: null,
  };
  let disposed = false,
    focusFrame: number | undefined;
  const index = createMemo(() =>
    imageIndex(_props3.index ?? 0, _props3.sources.length),
  );
  const src = createMemo(() => _props3.sources[index()]);
  const available = createMemo(() => !!src());
  createEffect(available, (next) => {
    if (!next) setViewing(false);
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
    <>
      {!src() ? null : (
        <>
          <button
            type="button"
            class="image-preview"
            ref={(_element) => (trigger.current = _element)}
            aria-label={attributeValue(
              _props3.alt
                ? `${translationDictionary()["Open image"]}: ${_props3.alt}`
                : translationDictionary()["Open image"],
            )}
            onClick={open}
            onContextMenu={(e) => {
              const source = src();
              if (source) openImageMenu(e, source);
            }}
          >
            <img
              src={src()}
              alt={_props3.alt ?? translationDictionary().Image}
              loading="lazy"
            />
          </button>
          {viewing() && (
            <Portal mount={document.body}>
              {
                <ImageViewer
                  sources={_props3.sources}
                  start={index()}
                  alt={_props3.alt}
                  onClose={(last) => {
                    if (disposed) return;
                    const target = trigger.current;
                    _props3.onViewed?.(last);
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
                        trigger.current === target
                      )
                        target.focus();
                    });
                  }}
                />
              }
            </Portal>
          )}
        </>
      )}
    </>
  );
}
export function ImageViewer(_props4: {
  sources: string[];
  start: number;
  alt?: string;
  onClose: (index: number) => void;
}) {
  const translationDictionary = useTranslationDictionary();
  const dialog: { current: HTMLDialogElement | null } = {
    current: null,
  };
  let disposed = false,
    closed = false,
    copyRequest = 0;
  onCleanup(() => {
    disposed = true;
    copyRequest++;
  });
  const [current, setIndex] = createSignal(untrack(() => _props4.start));
  const [actualSize, setActualSize] = createSignal(false);
  const [copied, setCopied] = createSignal<string>();
  const count = createMemo(() => _props4.sources.length);
  const index = createMemo(() => imageIndex(current(), count()));
  const src = createMemo(() => _props4.sources[index()]);
  const multiple = createMemo(() => count() > 1);
  const caption = createMemo(() =>
    multiple()
      ? translationDictionary().imageN(index() + 1, count())
      : translationDictionary().Image,
  );
  createEffect(count, (length) => {
    setIndex((value) => imageIndex(value, length));
  });
  createEffect(src, () => {
    setActualSize(false);
  });
  onSettled(() => {
    const node = dialog.current;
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
    if (dialog.current?.open) dialog.current.close();
    _props4.onClose(last);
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
      ref={(_element2) => (dialog.current = _element2)}
      class="image-viewer window-no-drag"
      aria-label={attributeValue(caption())}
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
          aria-label={attributeValue(translationDictionary()["Copy image"])}
          onClick={copy}
        >
          {copied() === src() ? <Check size={18} /> : <Copy size={18} />}
        </button>
        <button
          type="button"
          aria-label={attributeValue(translationDictionary()["Save image"])}
          onClick={save}
        >
          <Download size={18} />
        </button>
        <button
          type="button"
          aria-label={attributeValue(
            translationDictionary()["Close image viewer"],
          )}
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <div class="image-viewer-body">
        {multiple() && (
          <div class="image-viewer-thumbs">
            {
              <For each={_props4.sources} keyed={false}>
                {(_item2, _index2) => (
                  <button
                    // biome-ignore lint/suspicious/noArrayIndexKey: Message images are immutable and ordered.
                    type="button"
                    class="image-thumb"
                    aria-label={attributeValue(
                      translationDictionary().imageN(
                        _index2 + 1,
                        _props4.sources.length,
                      ),
                    )}
                    aria-current={attributeValue(_index2 === index())}
                    onClick={() => {
                      setIndex(_index2);
                      setActualSize(false);
                    }}
                  >
                    <img src={_item2()} alt="" />
                  </button>
                )}
              </For>
            }
          </div>
        )}
        <div class="image-viewer-viewport">
          <button
            type="button"
            class="image-viewer-zoom"
            data-actual={attributeValue(actualSize())}
            aria-pressed={attributeValue(actualSize())}
            aria-label={attributeValue(
              translationDictionary()["Toggle actual size"],
            )}
            onClick={() => setActualSize((value) => !value)}
            onContextMenu={(e) => {
              const source = src();
              if (source) openImageMenu(e, source);
            }}
          >
            <img
              src={src()}
              alt={_props4.alt ?? translationDictionary().Image}
            />
          </button>
        </div>
      </div>
      {multiple() && (
        <footer class="image-viewer-footer">
          <button
            type="button"
            aria-label={attributeValue(
              translationDictionary()["Previous image"],
            )}
            onClick={() => go(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <output>
            {index() + 1} / {_props4.sources.length}
          </output>
          <button
            type="button"
            aria-label={attributeValue(translationDictionary()["Next image"])}
            onClick={() => go(1)}
          >
            <ChevronRight size={18} />
          </button>
        </footer>
      )}
    </dialog>
  );
}
