import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
} from "@floating-ui/dom";
import { Portal } from "@solidjs/web";
import { createEffect, createMemo, createSignal } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { MessageSquareQuote } from "./lucide";
import { Button } from "./primitives/Button";

const highlightName = "pig-annotation";
const supportsHighlights = typeof CSS !== "undefined" && "highlights" in CSS;
const annotationUI = [
  "button, input, textarea, select",
  ".thinking > summary, .thinking.active",
  ".tool-verb, .tool-meta",
  ".tool-group > summary",
  ".response-footer",
].join(", ");

/** Annotate response content, never UI labels (even inside a larger selection). */
function responseSelection(root?: HTMLElement | null) {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return;
  const range = trimEnd(selection.getRangeAt(0).cloneRange());
  const owner = (node: Node) =>
    (node instanceof Element ? node : node.parentElement)?.closest(
      "article.message.assistant",
    );
  const article = owner(range.startContainer);
  const quote = selection.toString().trim();
  if (!article || article !== owner(range.endContainer) || !quote) return;
  if (root !== undefined && !root?.contains(article)) return;
  if (article.closest("[inert]")) return;
  if (
    Array.from(article.querySelectorAll(annotationUI)).some((element) =>
      range.intersectsNode(element),
    )
  )
    return;
  return {
    range,
    quote,
  };
}

/** Triple-click ends the range at offset 0 of the next block (e.g. the footer); pull it back to the last selected text. */
function trimEnd(range: Range) {
  const end = range.endContainer;
  if (range.collapsed || range.endOffset !== 0) return range;
  const walker = document.createTreeWalker(
    range.commonAncestorContainer,
    NodeFilter.SHOW_TEXT,
  );
  let last: Text | undefined;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    if (
      text.data.trim() &&
      end.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_PRECEDING &&
      range.comparePoint(text, text.length) === 0
    )
      last = text;
  }
  if (last) range.setEnd(last, last.length);
  return range;
}
type Target = {
  range: Range;
  quote: string;
};
const measure = (range: Range) => {
  const rects = range.getClientRects();
  // Anchor on the first selected line, where the eye starts reading.
  return rects.length ? rects[0] : range.getBoundingClientRect();
};

/** Select text in an agent response, then attach a comment on it. */
export function AnnotationPopover(_props: {
  onAdd(
    annotation: {
      quote: string;
      comment: string;
    },
    range: Range,
  ): void;
  selectionRoot?: {
    current: HTMLElement | null;
  };
}) {
  const translationDictionary = useTranslationDictionary();
  const [target, setTarget] = createSignal<Target>();
  const [editing, setEditing] = createSignal(false);
  const [comment, setComment] = createSignal("");
  const panel = {
    current: null,
  } as {
    current: HTMLDivElement | null;
  };
  createEffect(
    createMemo(() => [target()], {
      equals: shallow,
    }),
    () => {
      const _current = target();
      const element = panel.current;
      if (!element || !_current) return;
      const start = _current.range.startContainer;
      const reference = {
        contextElement:
          (start instanceof Element ? start : start.parentElement) ?? undefined,
        getBoundingClientRect: () => measure(_current.range),
      };
      let revision = 0;
      const stop = autoUpdate(reference, element, async () => {
        const current = ++revision;
        const { x, y, placement, middlewareData } = await computePosition(
          reference,
          element,
          {
            strategy: "fixed",
            placement: "top",
            middleware: [
              offset(10),
              flip({
                padding: 8,
              }),
              shift({
                padding: 8,
              }),
            ],
          },
        );
        if (current !== revision) return;
        Object.assign(element.style, {
          left: `${x}px`,
          top: `${y}px`,
          visibility: "visible",
        });
        element.style.setProperty(
          "--tail-x",
          `clamp(16px, calc(50% - ${middlewareData.shift?.x ?? 0}px), calc(100% - 16px))`,
        );
        element.dataset.side = placement === "top" ? "above" : "below";
      });
      return () => {
        revision++;
        stop();
      };
    },
  );
  createEffect(
    createMemo(() => [_props.selectionRoot], {
      equals: shallow,
    }),
    () => {
      const _current2 = _props.selectionRoot;
      let selecting = false;
      const update = () => {
        if (editing() || selecting) return;
        const found = responseSelection(_current2?.current);
        setTarget(found);
      };
      const startSelection = (event: PointerEvent) => {
        if (
          event.button !== 0 ||
          editing() ||
          panel.current?.contains(event.target as Node)
        )
          return;
        selecting = true;
        setTarget(undefined);
        // Pressing inside a selection would start a native text drag (the
        // selection stays put and pointerup never arrives). Response text is
        // read-only, so drop the selection first and let the press re-select.
        if (
          !event.shiftKey &&
          (event.target as Element).closest?.("article.message.assistant")
        )
          document.getSelection()?.removeAllRanges();
      };
      const finishSelection = () => {
        if (!selecting) return;
        selecting = false;
        update();
      };
      const cancelSelection = () => {
        selecting = false;
        if (!editing()) setTarget(undefined);
      };
      // Pages cover the chat by making it inert without unmounting it; the
      // selection survives there, so drop the bubble instead of floating it
      // over the covering page.
      const covered = new MutationObserver(() => {
        if (!_current2?.current?.closest("[inert]")) return;
        setEditing(false);
        setComment("");
        setTarget(undefined);
      });
      covered.observe(document.body, {
        attributes: true,
        attributeFilter: ["inert"],
        subtree: true,
      });
      document.addEventListener("selectionchange", update);
      document.addEventListener("pointerdown", startSelection, true);
      document.addEventListener("pointerup", finishSelection, true);
      document.addEventListener("pointercancel", cancelSelection, true);
      window.addEventListener("blur", cancelSelection);
      return () => {
        covered.disconnect();
        document.removeEventListener("selectionchange", update);
        document.removeEventListener("pointerdown", startSelection, true);
        document.removeEventListener("pointerup", finishSelection, true);
        document.removeEventListener("pointercancel", cancelSelection, true);
        window.removeEventListener("blur", cancelSelection);
      };
    },
  );

  // Focusing the comment field drops the native selection; paint the range instead.
  createEffect(
    createMemo(() => [editing(), target()], {
      equals: shallow,
    }),
    () => {
      const _current3 = editing(),
        _current4 = target();
      if (!supportsHighlights || !_current3 || !_current4) return;
      CSS.highlights.set(highlightName, new Highlight(_current4.range));
      return () => {
        CSS.highlights.delete(highlightName);
      };
    },
  );
  createEffect(
    createMemo(() => [editing()], {
      equals: shallow,
    }),
    () => {
      const _current5 = editing();
      if (!_current5) return;
      const close = (event: PointerEvent) => {
        if (
          event.target instanceof Element &&
          event.target.closest(".annotation-popover")
        )
          return;
        setEditing(false);
        setComment("");
        setTarget(undefined);
      };
      document.addEventListener("pointerdown", close);
      return () => document.removeEventListener("pointerdown", close);
    },
  );
  function cancel() {
    setEditing(false);
    setComment("");
    setTarget(undefined);
  }
  function add() {
    const selectedTarget = target();
    if (!selectedTarget) return;
    const { quote, range } = selectedTarget;
    const text = comment().trim();
    cancel();
    document.getSelection()?.removeAllRanges();
    _props.onAdd(
      {
        quote,
        comment: text,
      },
      range,
    );
  }
  return (
    <>
      {!target() ? null : (
        <Portal mount={document.body}>
          {
            <div
              ref={(_element) => (panel.current = _element)}
              class="annotation-popover"
              data-editing={attributeValue(editing() || undefined)}
              style={{
                visibility: "hidden",
              }}
            >
              {editing() ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    add();
                  }}
                >
                  <textarea
                    // biome-ignore lint/a11y/noAutofocus: the popover exists only to take this comment.
                    autofocus
                    aria-label={attributeValue(translationDictionary().Comment)}
                    placeholder={
                      translationDictionary()["Comment on this passage…"]
                    }
                    value={comment()}
                    rows={3}
                    onInput={(event) => setComment(event.currentTarget.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        event.preventDefault();
                        cancel();
                      } else if (
                        event.key === "Enter" &&
                        !event.shiftKey &&
                        !event.isComposing
                      ) {
                        event.preventDefault();
                        add();
                      }
                    }}
                  />
                  <div class="annotation-popover-actions">
                    <button type="button" onClick={cancel}>
                      {translationDictionary().Cancel}
                    </button>
                    <Button type="submit" variant="primary">
                      {translationDictionary()["Add comment"]}
                    </Button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  // Keep the selection alive until the click lands.
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => setEditing(true)}
                >
                  <MessageSquareQuote size={16} aria-hidden="true" />
                  {translationDictionary().Annotate}
                </button>
              )}
            </div>
          }
        </Portal>
      )}
    </>
  );
}
