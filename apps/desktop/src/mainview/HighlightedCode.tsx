import type { JSX } from "@solidjs/web";
import type { ThemedToken } from "shiki/core";
import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  For,
  Show,
  untrack,
  useContext,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import {
  type HighlightSnapshot,
  retainedHighlight,
} from "./retained-highlighting";
import {
  SyntaxRangesContext,
  SyntaxText,
  syntaxRangesAvailable,
} from "./SyntaxText";
import {
  cachedHighlight,
  canHighlight,
  codeLanguage,
  highlightCode,
  languageFromPath,
  terminalText,
} from "./syntax-highlighting";
import { codeRuns, sameTokens, terminalRuns, tokenRuns } from "./token-runs";

export const SavedOutputContext = createContext<Accessor<boolean>>(() => false);
type TokenStyle = Pick<ThemedToken, "color" | "bgColor" | "fontStyle">;
type HighlightedLines = (ThemedToken[] | undefined)[];

function TokenRun(props: {
  token: TokenStyle;
  children: JSX.Element;
  plain?: boolean;
}) {
  return (
    <Show
      when={props.plain}
      fallback={
        <span
          class={[
            "syntax-token",
            {
              "syntax-italic": !!((props.token.fontStyle ?? 0) & 1),
              "syntax-bold": !!((props.token.fontStyle ?? 0) & 2),
              "syntax-underline": !!((props.token.fontStyle ?? 0) & 4),
              "syntax-strike": !!((props.token.fontStyle ?? 0) & 8),
            },
          ]}
          style={{
            color: props.token.color,
            "background-color": props.token.bgColor,
          }}
        >
          {props.children}
        </span>
      }
    >
      {props.children}
    </Show>
  );
}
function plainToken(token: TokenStyle, whitespace: boolean) {
  return !token.bgColor && !token.fontStyle && (!token.color || whitespace);
}

function useHighlightedLines(
  text: Accessor<string>,
  language: Accessor<string | undefined> = () => undefined,
): Accessor<HighlightedLines | undefined> {
  const saved = useContext(SavedOutputContext);
  const input = createMemo(() => [text(), language(), saved()] as const, {
    equals: shallow,
  });
  const [result, setResult] = createSignal<HighlightSnapshot>();
  createEffect(input, ([source, currentLanguage, currentSaved]) => {
    const controller = new AbortController();
    void highlightCode(
      source,
      currentLanguage,
      controller.signal,
      currentSaved,
    ).then((tokens) => {
      if (!controller.signal.aborted && tokens)
        setResult({ text: source, language: currentLanguage, tokens });
    });
    return () => controller.abort();
  });
  // A pending request or cache eviction must not erase the last exact snapshot.
  const snapshot = createMemo<HighlightSnapshot | undefined>((previous) => {
    const [source, currentLanguage, currentSaved] = input(),
      completed = result();
    const cached = cachedHighlight(source, currentLanguage, currentSaved);
    if (cached)
      return { text: source, language: currentLanguage, tokens: cached };
    if (completed?.text === source && completed.language === currentLanguage)
      return completed;
    return previous ?? completed;
  });
  return createMemo(() => {
    const [source, currentLanguage] = input(),
      previous = snapshot();
    return previous?.text === source && previous.language === currentLanguage
      ? previous.tokens
      : retainedHighlight(source, currentLanguage, previous);
  });
}

function TokenLine(props: {
  tokens?: ThemedToken[];
  text: string;
  compact?: boolean;
}) {
  const tokens = createMemo(() => props.tokens, { equals: sameTokens });
  const runs = createMemo(() => {
    const line = tokens();
    return line ? tokenRuns(line) : undefined;
  });
  return (
    <Show
      when={runs() === undefined}
      fallback={
        <For each={runs()} keyed={false}>
          {(token) => (
            <TokenRun
              token={token()}
              plain={
                !!props.compact && plainToken(token(), !token().content.trim())
              }
            >
              {token().content}
            </TokenRun>
          )}
        </For>
      }
    >
      {props.text}
    </Show>
  );
}

/** Callers retain their pre/code and scrolling containers. */
export function CodeText(props: { text: string; language?: string }) {
  const saved = useContext(SavedOutputContext),
    enabled = useContext(SyntaxRangesContext);
  // Fix the representation at mount to retain native Range endpoints.
  const ranges = untrack(
    () =>
      enabled() &&
      !!codeLanguage(props.language) &&
      canHighlight(props.text) &&
      syntaxRangesAvailable(),
  );
  const compact = untrack(() => saved());
  const tokens = useHighlightedLines(
    () => props.text,
    () => props.language,
  );
  const hasTokens = createMemo(() => !!tokens(), { lazy: true });
  const lines = createMemo(() => props.text.split("\n"), { lazy: true });
  const runs = createMemo(
    () => {
      const current = tokens();
      return current ? codeRuns(props.text, current) : undefined;
    },
    { lazy: true },
  );
  return (
    <Show
      when={ranges}
      fallback={
        !hasTokens() ? (
          props.text
        ) : compact ? (
          <For each={runs()} keyed={(run) => run.key}>
            {(run) => (
              <TokenRun
                token={run()}
                plain={plainToken(
                  run(),
                  run().parts.every((part) => !part.text.trim()),
                )}
              >
                <For each={run().parts} keyed={(part) => part.key}>
                  {(part) => <>{part().text}</>}
                </For>
              </TokenRun>
            )}
          </For>
        ) : (
          <For each={lines()} keyed={false}>
            {(line, index) => (
              <>
                <TokenLine tokens={tokens()?.[index]} text={line()} />
                {index < lines().length - 1 ? "\n" : ""}
              </>
            )}
          </For>
        )
      }
    >
      <SyntaxText
        text={
          codeLanguage(props.language) === "ansi"
            ? terminalText(props.text)
            : props.text
        }
        tokens={tokens()}
      />
    </Show>
  );
}

function lineTone(line: string) {
  const head = line.trimStart()[0];
  if (head === "✓" || head === "✔") return "ok";
  if (head === "✗" || head === "✘" || head === "×") return "bad";
  return undefined;
}
export function TerminalOutput(props: { text: string }) {
  const colored = createMemo(() => terminalText(props.text, true));
  const plain = createMemo(() => terminalText(colored()));
  const tokens = useHighlightedLines(
    () => props.text,
    () => (colored() !== plain() ? "ansi" : undefined),
  );
  const lines = createMemo(() => plain().split("\n")),
    runs = createMemo(() => terminalRuns(lines()), { lazy: true });
  return (
    <Show
      when={colored() === plain() && lines().length > 200}
      fallback={
        <For each={lines()} keyed={false}>
          {(line, index) => (
            <span class={lineTone(line())}>
              <TokenLine tokens={tokens()?.[index]} text={line()} />
              {index < lines().length - 1 ? "\n" : ""}
            </span>
          )}
        </For>
      }
    >
      <For each={runs()} keyed={(run) => run.start}>
        {(run) => <span class={run().tone}>{run().text}</span>}
      </For>
    </Show>
  );
}

type DiffLine = {
  prefix: string;
  text: string;
  tone?: "add" | "del";
  code: boolean;
};
export function diffHunks(text: string, numbered = false): DiffLine[][] {
  const groups: DiffLine[][] = [];
  let hunk: DiffLine[] = [];
  for (const raw of text.split("\n")) {
    const code = /^[ +-]/.test(raw) && !/^(?:--- |\+\+\+ | *\.\.\.$)/.test(raw);
    const match = code && numbered ? /^([ +-] *\d+ )(.*)$/.exec(raw) : null;
    const line: DiffLine = {
      prefix: code ? (match?.[1] ?? raw[0]) : "",
      text: code ? (match?.[2] ?? raw.slice(1)) : raw,
      tone: raw[0] === "+" ? "add" : raw[0] === "-" ? "del" : undefined,
      code,
    };
    if (!code) {
      if (hunk.length) groups.push(hunk);
      groups.push([line]);
      hunk = [];
    } else hunk.push(line);
  }
  if (hunk.length) groups.push(hunk);
  return groups;
}

function DiffRow(props: {
  line: DiffLine;
  tokens?: ThemedToken[];
  newline: boolean;
  compact: boolean;
  highlighted: boolean;
}) {
  const enabled = useContext(SyntaxRangesContext);
  const ranges = untrack(
    () => enabled() && props.highlighted && syntaxRangesAvailable(),
  );
  const tokens = createMemo(() => props.tokens, { equals: sameTokens });
  const rangeTokens = createMemo(() => {
    const current = tokens();
    return current ? [current] : undefined;
  });
  return (
    <>
      <span class={props.line.tone ?? ""}>
        {props.line.prefix}
        {ranges ? (
          <SyntaxText text={props.line.text} tokens={rangeTokens()} />
        ) : (
          <TokenLine
            tokens={tokens()}
            text={props.line.text}
            compact={props.compact}
          />
        )}
      </span>
      {props.newline ? "\n" : ""}
    </>
  );
}
type ProjectedDiffRow = {
  line: DiffLine;
  side: "before" | "after" | undefined;
  tokenIndex: number;
};
function DiffChunk(props: {
  lines: DiffLine[];
  language?: string;
  last: boolean;
}) {
  const saved = useContext(SavedOutputContext),
    compact = untrack(() => saved());
  // Source and token offsets are one pure projection, never rendering counters.
  const projection = createMemo(() => {
    const before: string[] = [],
      after: string[] = [];
    const rows = props.lines.map((line): ProjectedDiffRow => {
      const side = !line.code
        ? undefined
        : line.tone === "del"
          ? "before"
          : "after";
      const tokenIndex = side === "before" ? before.length : after.length;
      if (line.code && line.tone !== "add") before.push(line.text);
      if (line.code && line.tone !== "del") after.push(line.text);
      return { line, side, tokenIndex };
    });
    return {
      rows,
      before: props.language ? before.join("\n") : "",
      after: props.language ? after.join("\n") : "",
    };
  });
  const before = useHighlightedLines(
    () => projection().before,
    () => props.language,
  );
  const after = useHighlightedLines(
    () => projection().after,
    () => props.language,
  );
  return (
    <For each={projection().rows} keyed={false}>
      {(row, index) => {
        const tokens = createMemo(
          () => {
            const current = row();
            return current.side === "before"
              ? before()?.[current.tokenIndex]
              : current.side === "after"
                ? after()?.[current.tokenIndex]
                : undefined;
          },
          { equals: sameTokens },
        );
        return (
          <DiffRow
            line={row().line}
            tokens={tokens()}
            compact={compact}
            highlighted={!!props.language}
            newline={!props.last || index < projection().rows.length - 1}
          />
        );
      }}
    </For>
  );
}
export function HighlightedDiff(props: {
  text: string;
  path?: string;
  numbered?: boolean;
}) {
  const groups = createMemo(() =>
    diffHunks(props.text, props.numbered ?? false),
  );
  const language = createMemo(() =>
    canHighlight(props.text) ? languageFromPath(props.path ?? "") : undefined,
  );
  return (
    <pre class="tool-diff">
      <For each={groups()} keyed={false}>
        {(group, index) => (
          <DiffChunk
            lines={group()}
            language={language()}
            last={index === groups().length - 1}
          />
        )}
      </For>
    </pre>
  );
}
