import type { ThemedToken } from "shiki/core";
import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  For,
  onSettled,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { MarkdownText } from "./NativeMarkdownTree";
import { registerSyntaxPaint } from "./syntax-paint";
import { syntaxLines, syntaxParts } from "./syntax-text";

// Trusted custom renderers keep their original representation.
export const SyntaxRangesContext = createContext<Accessor<boolean>>(() => true);
export const syntaxRangesAvailable = () =>
  typeof CSS !== "undefined" &&
  "highlights" in CSS &&
  typeof Highlight === "function";
const SyntaxPart = function SyntaxPart(_props: {
  text: string;
  style?: ThemedToken;
  line: number;
}) {
  const flags = createMemo(() => _props.style?.fontStyle ?? 0);
  return (
    <span
      data-syntax-line={_props.line}
      class={
        _props.style
          ? [
              "syntax-token",
              flags() & 1 ? "syntax-italic" : "",
              flags() & 2 ? "syntax-bold" : "",
              flags() & 4 ? "syntax-underline" : "",
              flags() & 8 ? "syntax-strike" : "",
            ]
              .filter(Boolean)
              .join(" ")
          : "syntax-text"
      }
      style={
        _props.style
          ? {
              color: _props.style.color,
              "background-color": _props.style.bgColor,
            }
          : undefined
      }
    >
      <MarkdownText value={_props.text} />
    </span>
  );
};
const SyntaxLine = function SyntaxLine(_props2: {
  text: string;
  newline: boolean;
  tokens?: ThemedToken[];
  index: number;
}) {
  return (
    <>
      <For each={syntaxParts(_props2.text, _props2.tokens)} keyed={false}>
        {(_item) => <SyntaxPart {..._item()} line={_props2.index} />}
      </For>

      {_props2.newline ? "\n" : ""}
    </>
  );
};

/** Retain text leaves and syntax ranges across native token updates. */
export function SyntaxText(_props3: {
  text: string;
  tokens?: (ThemedToken[] | undefined)[];
}) {
  let element: HTMLSpanElement | null = null;
  let painter: ReturnType<typeof registerSyntaxPaint> | undefined;
  const lines = createMemo(() => syntaxLines(_props3.text));
  onSettled(() => {
    if (!element) return;
    const current = registerSyntaxPaint(element);
    painter = current;
    current.update(lines(), _props3.tokens);
    return () => {
      current.dispose();
      painter = undefined;
    };
  });
  createEffect(
    createMemo(() => [lines(), _props3.tokens] as const, {
      equals: shallow,
    }),
    ([_current2, _current3]) => {
      painter?.update(_current2, _current3);
    },
  );
  return (
    <span ref={(_element2) => (element = _element2)} class="syntax-source">
      <For each={lines()} keyed={false}>
        {(_item2, _index2) => (
          <SyntaxLine
            {..._item2()}
            tokens={_props3.tokens?.[_index2]}
            index={_index2}
          />
        )}
      </For>
    </span>
  );
}
