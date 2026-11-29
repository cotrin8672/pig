/** @jsxImportSource @solidjs/web */

import { createMemo, For } from "solid-js";
import { grepPattern, type parseGrepOutput } from "../shared/grep-output";
import { attributeValue } from "./element-attributes";
import { FileText } from "./lucide";
import "./grep.css";
function MatchText(_props: { text: string; pattern?: RegExp }) {
  const parts = createMemo(() => {
    const pattern = _props.pattern,
      text = _props.text;
    if (!pattern) return [{ offset: 0, text, match: false }];
    const segments: { offset: number; text: string; match: boolean }[] = [];
    let last = 0;
    for (const found of text.matchAll(pattern)) {
      if (!found[0]) continue;
      segments.push(
        { offset: last, text: text.slice(last, found.index), match: false },
        { offset: found.index, text: found[0], match: true },
      );
      last = found.index + found[0].length;
    }
    segments.push({ offset: last, text: text.slice(last), match: false });
    return segments;
  });
  return (
    <For each={parts()} keyed={(part) => `${part.match}:${part.offset}`}>
      {(part) => <>{part().match ? <mark>{part().text}</mark> : part().text}</>}
    </For>
  );
}

/** The surrounding ToolRow owns disclosure, search identity and scroll restoration. */
export function GrepOutput(_props2: {
  result: ReturnType<typeof parseGrepOutput>;
  args: Record<string, unknown>;
}) {
  const _value = createMemo(() => _props2.args);
  const expression = createMemo(() =>
    grepPattern({
      pattern: _value().pattern,
      literal: _value().literal,
      ignoreCase: _value().ignoreCase,
    }),
  );
  return (
    <pre class="tool-code tool-grep-output">
      {
        <For each={_props2.result.files} keyed={(file) => file.path}>
          {(_item2, _index2) => {
            const parts = createMemo(() =>
              _item2().path.replaceAll("\\", "/").split("/"),
            );
            const name = createMemo(() => parts().at(-1));
            return (
              <span class="tool-grep-file">
                <span
                  class="tool-grep-file-head"
                  aria-description={attributeValue(_item2().path)}
                >
                  <FileText size={12} aria-hidden="true" />
                  <strong>{name()}</strong>
                  <small>{parts().slice(0, -1).join("/")}</small>
                  <span class="tool-grep-count">{_item2().matches}</span>
                </span>
                {
                  <For each={_item2().lines} keyed={false}>
                    {(_item, _index) => (
                      <span
                        // biome-ignore lint/suspicious/noArrayIndexKey: Ordered output can repeat line numbers.
                        class={`tool-grep-line${_item().match ? "" : " tool-grep-context"}`}
                      >
                        <span class="tool-grep-number">{_item().line}</span>
                        <code>
                          {_item().match ? (
                            <MatchText
                              text={_item().text}
                              pattern={expression()}
                            />
                          ) : (
                            _item().text
                          )}
                        </code>
                      </span>
                    )}
                  </For>
                }
              </span>
            );
          }}
        </For>
      }
      {_props2.result.notices && (
        <span class="tool-grep-notice">{_props2.result.notices}</span>
      )}
    </pre>
  );
}
