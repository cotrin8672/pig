import { isServer, type JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  omit,
  onSettled,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { ChatTextArea } from "./ChatTextArea";
import {
  ComposerInputHistory,
  type EditGroup,
  type EditorEdit,
  type EditorText,
} from "./composer-input-history";
import { frameTask } from "./thread-scroll";

type EditorView = {
  text: string;
  start: number;
  end: number;
  scrollTop: number;
  focused: boolean;
  restoreFocus?: boolean;
};
const views = new Map<string, EditorView>();
const mounted = new Map<string, HTMLTextAreaElement>();
const histories = new Map<string, ComposerInputHistory>();
// Recorded from scroll events: reading scrollTop while a pane unmounts forces a
// synchronous layout of the whole remaining document.
const scrollTops = new Map<string, number>();
// Retired owners still on screen are released when their editor unmounts.
const releasing = new Set<string>();
const noPastes: EditorText["pastes"] = [];
function editorView(input: HTMLTextAreaElement, key: string): EditorView {
  return {
    text: input.value,
    start: input.selectionStart,
    end: input.selectionEnd,
    scrollTop: scrollTops.get(key) ?? 0,
    focused: input.ownerDocument.activeElement === input,
  };
}
export function transferEditorView(from: string, to: string, prefix = "") {
  const input = mounted.get(from);
  const view = input ? editorView(input, from) : views.get(from);
  scrollTops.delete(from);
  if (view)
    views.set(to, {
      ...view,
      text: prefix + view.text,
      start: view.start + prefix.length,
      end: view.end + prefix.length,
      restoreFocus: !!input && view.focused,
    });
  views.delete(from);
  const history = histories.get(from);
  if (history && !prefix) histories.set(to, history);
  histories.delete(from);
}

/** A retired owner's editor can never be shown again; drop its text and Undo history. */
export function forgetEditorView(key: string) {
  if (mounted.has(key)) {
    releasing.add(key);
    return;
  }
  views.delete(key);
  histories.delete(key);
  scrollTops.delete(key);
}

/** Number of retained editor states, for lifetime tests. */
export const editorViewCount = () =>
  new Set([...views.keys(), ...histories.keys(), ...scrollTops.keys()]).size;
const listPrefix = /^([ \t]*)(?:(\d{1,9})\.|-)[ \t]+/;
function decoratedText(value: string) {
  const parts: JSX.Element[] = [];
  let end = 0;
  for (const match of value.matchAll(
    /^[ \t]*(\d{1,9}\.|-)(?=[ \t])|https?:\/\/[^\s<>"`）】。、]+/gim,
  )) {
    const marker = match[1];
    const text = marker ?? match[0].replace(/[.,;:!?)\]]+$/, "");
    const start = match.index + (marker ? match[0].length - marker.length : 0);
    parts.push(
      value.slice(end, start),
      <span
        class={marker ? "composer-list-marker" : "composer-url"}
        data-bullet={marker === "-" ? "true" : undefined}
      >
        {text}
      </span>,
    );
    end = start + text.length;
  }
  if (!parts.length) return null;
  parts.push(value.slice(end), "\u200b");
  return parts;
}
export function insertEditorNewline(
  input: HTMLTextAreaElement,
  change: (value: string) => void,
) {
  const { value, selectionStart: start, selectionEnd: end } = input;
  const before = value.slice(0, start);
  const lineStart = before.lastIndexOf("\n") + 1;
  const list =
    start === end && (end === value.length || value[end] === "\n")
      ? listPrefix.exec(before.slice(lineStart))
      : null;
  let from = start;
  let insert = "\n";
  if (list) {
    if (before.slice(lineStart + list[0].length).trim()) {
      insert += `${list[1]}${list[2] ? `${Number(list[2]) + 1}.` : "-"} `;
    } else {
      from = lineStart;
      insert = "";
    }
  }
  input.setRangeText(insert, from, end, "end");
  change(input.value);
}
export function sizeEditor(input: HTMLTextAreaElement) {
  const scrollTop = input.scrollTop;
  // CSS owns the one-line minimum, including the current font size and padding.
  input.style.height = "0px";
  input.style.height = `${Math.min(220, input.scrollHeight)}px`;
  input.scrollTop =
    scrollTop && input.scrollHeight > input.clientHeight ? scrollTop : 0;
}
type EditorHandlerName =
  | "onInput"
  | "onBeforeInput"
  | "onPaste"
  | "onKeyDown"
  | "onCompositionStart"
  | "onCompositionEnd"
  | "onSelect"
  | "onFocus"
  | "onBlur"
  | "onScroll";
type ComposerEditorProps = Omit<
  JSX.IntrinsicElements["textarea"],
  "ref" | "value" | EditorHandlerName
> & {
  [K in EditorHandlerName]?: Extract<
    JSX.IntrinsicElements["textarea"][K],
    (...args: never[]) => void
  >;
} & {
  viewKey: string;
  inputRef?: {
    current: HTMLTextAreaElement | null;
  };
  value: string;
  pastes?: EditorText["pastes"];
  onRestore: (edit: EditorText) => void;
  messageHistory?: () => string[];
  onCaretChange?: (input: HTMLTextAreaElement) => void;
};
export function ComposerEditor(props: ComposerEditorProps) {
  const inputProps = omit(
    props,
    "viewKey",
    "inputRef",
    "value",
    "pastes",
    "onRestore",
    "messageHistory",
    "onCaretChange",
    "onInput",
    "onBeforeInput",
    "onPaste",
    "onKeyDown",
    "onCompositionStart",
    "onCompositionEnd",
    "onSelect",
    "onFocus",
    "onBlur",
    "onScroll",
  );
  const pastes = () => props.pastes ?? noPastes;
  const localRef = {
    current: null as HTMLTextAreaElement | null,
  };
  const target = createMemo(() => props.inputRef ?? localRef);
  const paint = createMemo(() => decoratedText(props.value));
  let field: HTMLTextAreaElement | undefined,
    mirror: HTMLDivElement | undefined;
  type EditorBinding = {
    key: string;
    input: HTMLTextAreaElement;
    target: {
      current: HTMLTextAreaElement | null;
    };
    history: ComposerInputHistory;
    caret?: (input: HTMLTextAreaElement) => void;
    dispose: () => void;
  };
  let bound: EditorBinding | undefined;
  const history = createMemo(() => {
    let value = histories.get(props.viewKey);
    if (!value) {
      value = new ComposerInputHistory({
        text: props.value,
        pastes: pastes(),
        start: props.value.length,
        end: props.value.length,
      });
      histories.set(props.viewKey, value);
    }
    return value;
  });
  let pendingGroup: EditGroup | undefined,
    restoring: EditorEdit | undefined,
    composing = false,
    endingComposition = false;
  const [compositionTick, setCompositionTick] = createSignal(0);
  function remember(
    input: HTMLTextAreaElement,
    key = bound?.key ?? props.viewKey,
  ) {
    views.set(key, editorView(input, key));
  }
  function restore(edit: EditorEdit) {
    if (field?.value === edit.text) {
      field.setSelectionRange(edit.start, edit.end);
      restoring = undefined;
    } else restoring = edit;
    props.onRestore({
      text: edit.text,
      pastes: edit.pastes,
    });
  }
  function releaseEditor(continuing = false) {
    const previous = bound;
    if (!previous) return;
    bound = undefined;
    previous.dispose();
    if (!continuing)
      previous.input.parentElement?.removeAttribute("data-composing");
    if (mounted.get(previous.key) === previous.input)
      mounted.delete(previous.key);
    if (releasing.delete(previous.key)) forgetEditorView(previous.key);
    else remember(previous.input, previous.key);
    if (previous.target.current === previous.input)
      previous.target.current = null;
  }
  onSettled(() => () => {
    releaseEditor();
    field = undefined;
    mirror = undefined;
  });
  createEffect(
    createMemo(
      () => ({
        key: props.viewKey,
        value: props.value,
        pastes: pastes(),
        history: history(),
        target: target(),
        caret: props.onCaretChange,
        compositionTick: compositionTick(),
      }),
      {
        equals: shallow,
      },
    ),
    (next) => {
      const input = field;
      if (!input) return;
      const ownerChanged =
        !bound || bound.key !== next.key || bound.input !== input;
      // An explicit history transfer continues the same editor, including IME.
      const continuing =
        ownerChanged &&
        bound?.input === input &&
        bound.history === next.history;
      if (ownerChanged) {
        // Save the previous DOM before applying the next owner's value.
        releaseEditor(continuing);
        if (!continuing) {
          pendingGroup = undefined;
          restoring = undefined;
          composing = endingComposition = false;
        }
        const owner: EditorBinding = {
          key: next.key,
          input,
          target: next.target,
          history: next.history,
          caret: next.caret,
          dispose: () => {},
        };
        bound = owner;
        mounted.set(owner.key, input);
        const resize = frameTask(() => sizeEditor(input));
        let width = input.clientWidth;
        const observer = new ResizeObserver(() => {
          if (width === input.clientWidth) return;
          width = input.clientWidth;
          resize.schedule();
        });
        observer.observe(input);
        const notifyCaret = () => {
          if (bound !== owner || input.ownerDocument.activeElement !== input)
            return;
          if (
            !composing &&
            !endingComposition &&
            input.value === owner.history.current.text
          )
            owner.history.select(input.selectionStart, input.selectionEnd);
          remember(input, owner.key);
          owner.caret?.(input);
        };
        const document = input.ownerDocument;
        document.addEventListener("selectionchange", notifyCaret, true);
        input.addEventListener("keyup", notifyCaret);
        input.addEventListener("pointerup", notifyCaret);
        owner.dispose = () => {
          document.removeEventListener("selectionchange", notifyCaret, true);
          input.removeEventListener("keyup", notifyCaret);
          input.removeEventListener("pointerup", notifyCaret);
          observer.disconnect();
          resize.dispose();
        };
        queueMicrotask(notifyCaret);
      }
      const current = bound;
      if (!current) return;
      if (current.target !== next.target) {
        if (current.target.current === input) current.target.current = null;
        current.target = next.target;
      }
      current.history = next.history;
      current.caret = next.caret;
      current.target.current = input;
      if (
        (!ownerChanged || continuing) &&
        composing &&
        input.value !== next.value
      )
        return;
      if (input.value !== next.value) input.value = next.value;
      if (restoring?.text === next.value) {
        input.setSelectionRange(restoring.start, restoring.end);
        restoring = undefined;
      }
      sizeEditor(input);
      if (ownerChanged && !continuing) {
        const view = views.get(next.key);
        if (view?.text === next.value) {
          if (view.restoreFocus)
            input.focus({
              preventScroll: true,
            });
          input.setSelectionRange(view.start, view.end);
          input.scrollTop = view.scrollTop;
          view.restoreFocus = false;
        } else input.setSelectionRange(next.value.length, next.value.length);
      }
      next.history.record(
        {
          text: next.value,
          pastes: next.pastes,
          start: input.selectionStart,
          end: input.selectionEnd,
        },
        pendingGroup,
      );
      pendingGroup = undefined;
      scrollTops.set(next.key, input.scrollTop);
      remember(input, next.key);
      if (mirror) mirror.scrollTop = input.scrollTop;
    },
  );
  return (
    <div class="composer-editor-field">
      {paint() && (
        <div
          aria-hidden="true"
          ref={(node) => {
            mirror = node;
          }}
          class="composer-editor-paint"
        >
          {paint()}
        </div>
      )}
      <ChatTextArea
        {...inputProps}
        {...(isServer
          ? {
              value: props.value,
            }
          : {})}
        ref={(node) => {
          field = node;
          target().current = node;
        }}
        rows={1}
        onBeforeInput={(event) => {
          if (
            !composing &&
            !event.isComposing &&
            event.inputType !== "insertCompositionText" &&
            event.inputType !== "deleteCompositionText"
          )
            history().select(
              event.currentTarget.selectionStart,
              event.currentTarget.selectionEnd,
            );
          props.onBeforeInput?.(event);
        }}
        onInput={(event) => {
          const input = event.currentTarget;
          if (
            !composing &&
            !event.isComposing &&
            event.inputType === "insertText" &&
            event.data === " "
          ) {
            const caret = input.selectionStart,
              start = input.value.slice(0, caret).lastIndexOf("\n") + 1;
            if (/^(?:\d{1,9}\.|-) $/.test(input.value.slice(start, caret)))
              input.setRangeText("  ", start, start, "preserve");
          }
          pendingGroup =
            event.isComposing ||
            composing ||
            endingComposition ||
            event.inputType === "insertCompositionText"
              ? "composition"
              : event.inputType === "insertText"
                ? "typing"
                : "edit";
          remember(input);
          props.onInput?.(event);
        }}
        onPaste={(event) => {
          history().select(
            event.currentTarget.selectionStart,
            event.currentTarget.selectionEnd,
          );
          props.onPaste?.(event);
        }}
        onKeyDown={(event) => {
          if (
            composing ||
            endingComposition ||
            event.isComposing ||
            event.keyCode === 229
          )
            return;
          history().select(
            event.currentTarget.selectionStart,
            event.currentTarget.selectionEnd,
          );
          props.onKeyDown?.(event);
          if (event.defaultPrevented) return;
          const input = event.currentTarget,
            key = event.key.toLowerCase();
          if (
            (key === "backspace" || key === "delete") &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey &&
            !event.shiftKey &&
            input.selectionStart === input.selectionEnd
          ) {
            const caret = input.selectionStart,
              before = input.value.slice(0, caret),
              start = before.lastIndexOf("\n") + 1;
            const prefix = listPrefix.exec(before.slice(start));
            if (
              start === caret &&
              start > 0 &&
              (caret === input.value.length || input.value[caret] === "\n") &&
              listPrefix.test(
                before.slice(
                  before.lastIndexOf("\n", start - 2) + 1,
                  start - 1,
                ),
              )
            ) {
              event.preventDefault();
              pendingGroup = "edit";
              input.setRangeText("", caret - 1, caret, "end");
              props.onRestore({
                text: input.value,
                pastes: pastes(),
              });
              return;
            }
            if (
              prefix &&
              start + prefix[0].length === caret &&
              (key === "backspace" ||
                caret === input.value.length ||
                input.value[caret] === "\n")
            ) {
              event.preventDefault();
              pendingGroup = "edit";
              input.setRangeText("", start, caret, "end");
              props.onRestore({
                text: input.value,
                pastes: pastes(),
              });
              return;
            }
          }
          if (
            (event.ctrlKey || event.metaKey) &&
            !event.altKey &&
            (key === "z" || (key === "y" && !event.shiftKey))
          ) {
            event.preventDefault();
            const edit = history().undo(key === "y" || event.shiftKey);
            if (edit) restore(edit);
            return;
          }
          if (
            !props.messageHistory ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            event.shiftKey ||
            input.selectionStart !== input.selectionEnd
          )
            return;
          const direction =
            event.key === "ArrowUp" && input.selectionStart === 0
              ? -1
              : event.key === "ArrowDown" &&
                  (input.selectionEnd === input.value.length ||
                    input.selectionEnd === 0)
                ? 1
                : undefined;
          if (!direction) return;
          const edit = history().recall(direction, props.messageHistory);
          if (edit) {
            event.preventDefault();
            restore(edit);
          }
        }}
        onCompositionStart={(event) => {
          event.currentTarget.parentElement?.setAttribute("data-composing", "");
          history().select(
            event.currentTarget.selectionStart,
            event.currentTarget.selectionEnd,
          );
          history().breakGroup();
          composing = true;
          endingComposition = false;
          props.onCompositionStart?.(event);
        }}
        onCompositionEnd={(event) => {
          event.currentTarget.parentElement?.removeAttribute("data-composing");
          composing = false;
          endingComposition = true;
          const owner = bound;
          props.onCompositionEnd?.(event);
          setCompositionTick((value) => value + 1);
          queueMicrotask(() => {
            if (bound === owner) endingComposition = false;
          });
        }}
        onSelect={(event) => {
          if (
            !composing &&
            !endingComposition &&
            event.currentTarget.value === history().current.text
          )
            history().select(
              event.currentTarget.selectionStart,
              event.currentTarget.selectionEnd,
            );
          remember(event.currentTarget);
          props.onSelect?.(event);
        }}
        onFocus={(event) => {
          remember(event.currentTarget);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          remember(event.currentTarget);
          props.onBlur?.(event);
        }}
        onScroll={(event) => {
          if (mirror) mirror.scrollTop = event.currentTarget.scrollTop;
          scrollTops.set(
            bound?.key ?? props.viewKey,
            event.currentTarget.scrollTop,
          );
          remember(event.currentTarget);
          props.onScroll?.(event);
        }}
      />
    </div>
  );
}
