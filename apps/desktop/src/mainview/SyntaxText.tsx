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
const SyntaxPart = function SyntaxPart(props: {
  text: string;
  style?: ThemedToken;
  line: number;
}) {
  const flags = createMemo(() => props.style?.fontStyle ?? 0);
  return (
    <span
      data-syntax-line={props.line}
      class={
        props.style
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
        props.style
          ? {
              color: props.style.color,
              "background-color": props.style.bgColor,
            }
          : undefined
      }
    >
      <MarkdownText value={props.text} />
    </span>
  );
};
const SyntaxLine = function SyntaxLine(props: {
  text: string;
  newline: boolean;
  tokens?: ThemedToken[];
  index: number;
}) {
  return (
    <>
      <For each={syntaxParts(props.text, props.tokens)} keyed={false}>
        {(item) => <SyntaxPart {...item()} line={props.index} />}
      </For>

      {props.newline ? "\n" : ""}
    </>
  );
};

/** Retain text leaves and syntax ranges across native token updates. */
export function SyntaxText(props: {
  text: string;
  tokens?: (ThemedToken[] | undefined)[];
}) {
  let element: HTMLSpanElement | null = null;
  let painter: ReturnType<typeof registerSyntaxPaint> | undefined;
  const lines = createMemo(() => syntaxLines(props.text));
  onSettled(() => {
    if (!element) return;
    const current = registerSyntaxPaint(element);
    painter = current;
    current.update(lines(), props.tokens);
    return () => {
      current.dispose();
      painter = undefined;
    };
  });
  createEffect(
    createMemo(() => [lines(), props.tokens] as const, {
      equals: shallow,
    }),
    ([currentLines, tokens]) => {
      painter?.update(currentLines, tokens);
    },
  );
  return (
    <span ref={(_element2) => (element = _element2)} class="syntax-source">
      <For each={lines()} keyed={false}>
        {(item, index) => (
          <SyntaxLine
            {...item()}
            tokens={props.tokens?.[index]}
            index={index}
          />
        )}
      </For>
    </span>
  );
}
