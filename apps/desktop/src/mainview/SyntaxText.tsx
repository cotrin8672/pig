import type { ThemedToken } from "shiki/core";
import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  For,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { registerSyntaxPaint } from "./syntax-paint";
import { syntaxLines, syntaxParts, updateSyntaxText } from "./syntax-text";
import { sameTokens } from "./token-runs";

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
  const element = {
    current: null,
  } as {
    current: HTMLSpanElement | null;
  };
  const node = {
    current: undefined,
  } as {
    current: Text | undefined | undefined;
  };
  createEffect(
    createMemo(() => [_props.text], {
      equals: shallow,
    }),
    () => {
      const _current = _props.text;
      if (!element.current) return;
      if (!node.current) {
        node.current = document.createTextNode(_current);
        element.current.append(node.current);
      } else updateSyntaxText(node.current, _current);
    },
  );
  const flags = createMemo(() => _props.style?.fontStyle ?? 0);
  return (
    <span
      ref={(_element) => (element.current = _element)}
      data-syntax-line={attributeValue(_props.line)}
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
    />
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
      {
        <For each={syntaxParts(_props2.text, _props2.tokens)} keyed={false}>
          {(_item, _index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: Font runs retain their ordered slots within one source line.
            <SyntaxPart {..._item()} line={_props2.index} />
          )}
        </For>
      }
      {_props2.newline ? "\n" : ""}
    </>
  );
};

/** Own only the text leaves; React continues to own all surrounding UI/state. */
export function SyntaxText(_props3: {
  text: string;
  tokens?: (ThemedToken[] | undefined)[];
}) {
  const element = {
    current: null,
  } as {
    current: HTMLSpanElement | null;
  };
  const painter = {
    current: undefined,
  } as {
    current: ReturnType<typeof registerSyntaxPaint> | undefined | undefined;
  };
  const lines = createMemo(() => syntaxLines(_props3.text));
  createEffect(
    () => [],
    () => {
      if (!element.current) return;
      const current = registerSyntaxPaint(element.current);
      painter.current = current;
      return () => {
        current.dispose();
        painter.current = undefined;
      };
    },
  );
  createEffect(
    createMemo(() => [lines(), _props3.tokens], {
      equals: shallow,
    }),
    () => {
      const _current2 = lines(),
        _current3 = _props3.tokens;
      painter.current?.update(_current2, _current3);
    },
  );
  return (
    <span
      ref={(_element2) => (element.current = _element2)}
      class="syntax-source"
    >
      {
        <For each={lines()} keyed={false}>
          {(_item2, _index2) => (
            <SyntaxLine
              // biome-ignore lint/suspicious/noArrayIndexKey: Source line slots remain stable while streaming.
              {..._item2()}
              tokens={_props3.tokens?.[_index2]}
              index={_index2}
            />
          )}
        </For>
      }
    </span>
  );
}
