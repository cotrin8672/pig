import FileText from "@lucide/solid/icons/file-text";
import { createMemo, For, Show } from "solid-js";
import { grepPattern, type parseGrepOutput } from "../shared/grep-output";
import "./grep.css";
function MatchText(props: {
  text: string;
  pattern?: ReturnType<typeof grepPattern>;
}) {
  const parts = createMemo(() => {
    const pattern = props.pattern,
      text = props.text;
    if (!pattern) return [{ offset: 0, text, match: false }];
    const segments: { offset: number; text: string; match: boolean }[] = [];
    let last = 0;
    for (const found of pattern.matchAll(text)) {
      if (!found[0] || found.index === undefined) continue;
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
      {(part) => (
        <Show when={part().match} fallback={part().text}>
          <mark>{part().text}</mark>
        </Show>
      )}
    </For>
  );
}

/** The surrounding ToolRow owns disclosure, search identity and scroll restoration. */
export function GrepOutput(props: {
  result: ReturnType<typeof parseGrepOutput>;
  args: Record<string, unknown>;
}) {
  const args = createMemo(() => props.args);
  const expression = createMemo(() => grepPattern(args()));
  return (
    <pre class="tool-code tool-grep-output">
      <For each={props.result.files} keyed={(file) => file.path}>
        {(item) => {
          const parts = createMemo(() =>
            item().path.replaceAll("\\", "/").split("/"),
          );
          const name = createMemo(() => parts().at(-1));
          return (
            <span class="tool-grep-file">
              <span class="tool-grep-file-head" aria-description={item().path}>
                <FileText size={12} aria-hidden="true" />
                <strong>{name()}</strong>
                <small>{parts().slice(0, -1).join("/")}</small>
                <span class="tool-grep-count">{item().matches}</span>
              </span>

              <For each={item().lines} keyed={false}>
                {(item) => (
                  <span
                    class={`tool-grep-line${item().match ? "" : " tool-grep-context"}`}
                  >
                    <span class="tool-grep-number">{item().line}</span>
                    <code>
                      {item().match ? (
                        <MatchText text={item().text} pattern={expression()} />
                      ) : (
                        item().text
                      )}
                    </code>
                  </span>
                )}
              </For>
            </span>
          );
        }}
      </For>

      {props.result.notices && (
        <span class="tool-grep-notice">{props.result.notices}</span>
      )}
    </pre>
  );
}
