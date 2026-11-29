import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  onSettled,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";

// DOM ranges are transient UI state, never part of the saved draft or agent prompt.
const ranges = new Map<string, Range>();
const bound = new Map<string, Range>();
const saved = "pig-annotation-saved";
const active = "pig-annotation-active";
const supported = () => typeof CSS !== "undefined" && "highlights" in CSS;
const listeners = new Set<() => void>();
let revision = 0;
export const annotationRevision = () => revision;
export function subscribeAnnotationRanges(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function changed() {
  revision++;
  for (const listener of listeners) listener();
}

/** Protect exact selections from lazy unmounts until their draft cards are removed. */
export function hasAnnotationRange(element: Element | null) {
  if (!element || !ranges.size) return false;
  const bodies = Array.from(element.children).filter(
    (child) => child.tagName !== "SUMMARY",
  );
  for (const range of ranges.values())
    if (
      !range.collapsed &&
      range.startContainer.isConnected &&
      bodies.some((body) => range.intersectsNode(body))
    )
      return true;
  return false;
}
export function rememberAnnotationRange(id: string, range: Range) {
  if (supported()) {
    ranges.set(id, range.cloneRange());
    changed();
  }
}
function paint() {
  if (!supported()) return;
  const connected = [...bound.values()].filter(
    (range) => range.startContainer.isConnected && !range.collapsed,
  );
  if (connected.length) CSS.highlights.set(saved, new Highlight(...connected));
  else CSS.highlights.delete(saved);
}

/** Bind a draft card to its exact source selection, without wrapping Markdown DOM. */
export function useAnnotationHighlight(id: Accessor<string>) {
  let card: HTMLLIElement | null = null,
    owned: { id: string; range: Range } | undefined;
  const [version, setVersion] = createSignal(revision);
  const forget = () => {
    const previous = owned;
    owned = undefined;
    if (!previous || ranges.get(previous.id) !== previous.range) return;
    ranges.delete(previous.id);
    changed();
  };
  onSettled(() => {
    const stop = subscribeAnnotationRanges(() => setVersion(revision));
    setVersion(revision);
    return () => {
      stop();
      forget();
    };
  });
  const binding = createMemo(
    () => {
      version();
      const key = id();
      return [key, ranges.get(key)] as const;
    },
    { equals: shallow },
  );
  createEffect(binding, ([key, range]) => {
    if (owned?.id !== key || owned.range !== range) forget();
    owned = range ? { id: key, range } : undefined;
    const element = card;
    if (!range || !element || !supported()) return;
    bound.set(key, range);
    paint();
    const emphasize = () => {
      if (!range.startContainer.isConnected || range.collapsed) return;
      const highlight = new Highlight(range);
      highlight.priority = 1;
      CSS.highlights.set(active, highlight);
    };
    const soften = () => {
      // Another card may already have taken focus.
      if (CSS.highlights.get(active)?.has(range)) CSS.highlights.delete(active);
    };
    const clickSource = (event: MouseEvent) => {
      if (
        !range.startContainer.isConnected ||
        range.collapsed ||
        !document.getSelection()?.isCollapsed ||
        !(event.target instanceof Element) ||
        event.target.closest("a, button, input, textarea, summary") ||
        !event.target.closest("article.message.assistant")
      )
        return;
      const hit = [...range.getClientRects()].some(
        (rect) =>
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom,
      );
      if (!hit) return;
      element.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
      element.focus({
        preventScroll: true,
      });
    };
    element.addEventListener("mouseenter", emphasize);
    element.addEventListener("mouseleave", soften);
    element.addEventListener("focusin", emphasize);
    element.addEventListener("focusout", soften);
    document.addEventListener("click", clickSource);
    if (element.matches(":hover, :focus-within")) emphasize();
    return () => {
      element.removeEventListener("mouseenter", emphasize);
      element.removeEventListener("mouseleave", soften);
      element.removeEventListener("focusin", emphasize);
      element.removeEventListener("focusout", soften);
      document.removeEventListener("click", clickSource);
      soften();
      if (bound.get(key) === range) bound.delete(key);
      paint();
    };
  });
  return (element: HTMLLIElement) => {
    card = element;
  };
}
