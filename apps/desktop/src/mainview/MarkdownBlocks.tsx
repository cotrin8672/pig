import { ComponentProps, Dynamic, JSX } from "@solidjs/web";
import type { Element, ElementContent } from "hast";
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  Show,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import {
  Info,
  Lightbulb,
  MessageSquareWarning,
  OctagonAlert,
  TriangleAlert,
} from "./lucide";
import type { AlertKind } from "./markdown-extensions";
import {
  cachedMermaid,
  officialMermaid,
  sanitizeSvg,
  workerMermaid,
} from "./mermaid-render";
import type { ExtraProps } from "./NativeMarkdownTree";
import { CopyButton } from "./patterns/CopyButton";
import { showError } from "./store";
import "./markdown-blocks.css";
const textOf = (node: ElementContent): string =>
  node.type === "text"
    ? node.value
    : node.type === "element"
      ? node.children.map(textOf).join("")
      : "";

/** Fenced code: language label and copy button above the unchanged `pre`. */
export function MarkdownPre(props: ComponentProps<"pre"> & ExtraProps) {
  const code = createMemo(() => {
    const node = props.node?.children[0];
    return node?.type === "element" && node.tagName === "code"
      ? node
      : undefined;
  });
  const language = createMemo(() => {
    const names = code()?.properties.className;
    return (Array.isArray(names) ? names : [])
      .map(String)
      .find((name) => name.startsWith("language-"))
      ?.slice(9);
  });
  const mermaid = createMemo(() => {
    const node = code();
    return language() === "mermaid" && node && "dataMermaid" in node.properties
      ? textOf(node).replace(/\n$/, "")
      : undefined;
  });
  return (
    <Show when={code()} fallback={<pre>{props.children}</pre>}>
      <CodeBlock language={language()} mermaid={mermaid()}>
        {props.children}
      </CodeBlock>
    </Show>
  );
}
function CodeBlock(_props2: {
  language?: string;
  mermaid?: string;
  children: JSX.Element;
}) {
  const translationDictionary = useTranslationDictionary();
  const host = {
    current: null,
  } as {
    current: HTMLDivElement | null;
  };
  const pre = {
    current: null,
  } as {
    current: HTMLPreElement | null;
  };
  const diagram = useMermaid(() => _props2.mermaid, host);
  const error = createMemo(() => {
    const value = diagram();
    return value && "error" in value ? value.error : undefined;
  });
  const svg = createMemo(() => {
    const value = diagram();
    return value && "svg" in value ? value.svg : undefined;
  });
  return (
    <div class="markdown-code" ref={(_element) => (host.current = _element)}>
      <div class="markdown-code-header">
        <span class="markdown-code-language">
          {_props2.language}
          {error() && (
            <span class="markdown-code-note" aria-description={error()}>
              {translationDictionary()["Diagram could not be rendered"]}
            </span>
          )}
        </span>
        <CopyButton
          class="markdown-code-copy"
          label={translationDictionary()["Copy code block"]}
          copiedLabel={translationDictionary().Copied}
          copy={() =>
            navigator.clipboard.writeText(
              _props2.mermaid ??
                pre.current?.textContent?.replace(/\n$/, "") ??
                "",
            )
          }
          onError={showError}
        />
      </div>
      <Show
        when={svg()}
        fallback={
          <pre ref={(_element2) => (pre.current = _element2)}>
            {_props2.children}
          </pre>
        }
      >
        {(svg) => <MermaidSvg svg={svg()} />}
      </Show>
    </div>
  );
}
const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
      })[c] ?? c,
  );

/** First row is the header (GFM tables always have one). */
export function tableToMarkdown(rows: string[][]): string {
  const cell = (text: string) =>
    text
      .replace(/\\/g, "\\\\")
      .replace(/\|/g, "\\|")
      .replace(/\s*\n\s*/g, " ");
  const line = (row: string[]) => `| ${row.map(cell).join(" | ")} |`;
  const [head = [], ...body] = rows;
  return [line(head), line(head.map(() => "---")), ...body.map(line)].join(
    "\n",
  );
}

/** Bare table so spreadsheets and documents paste cells without app styling. */
export function tableToHtml(rows: string[][]): string {
  const [head = [], ...body] = rows;
  const row = (cells: string[], tag: string) =>
    `<tr>${cells.map((c) => `<${tag}>${escapeHtml(c)}</${tag}>`).join("")}</tr>`;
  return `<table><thead>${row(head, "th")}</thead><tbody>${body.map((r) => row(r, "td")).join("")}</tbody></table>`;
}

/** GFM table with a hover copy button: HTML for spreadsheets, Markdown as text. */
export function MarkdownTable(_props3: ComponentProps<"table">) {
  const translationDictionary = useTranslationDictionary();
  const table = {
    current: null,
  } as {
    current: HTMLTableElement | null;
  };
  return (
    <div class="markdown-table">
      <div class="markdown-table-scroll">
        <table ref={(_element3) => (table.current = _element3)}>
          {_props3.children}
        </table>
      </div>
      <CopyButton
        class="markdown-code-copy"
        label={translationDictionary()["Copy table"]}
        copiedLabel={translationDictionary().Copied}
        copy={() => {
          const rows = Array.from(table.current?.rows ?? [], (r) =>
            Array.from(r.cells, (c) => c.textContent?.trim() ?? ""),
          );
          return navigator.clipboard.write([
            new ClipboardItem({
              "text/html": new Blob([tableToHtml(rows)], {
                type: "text/html",
              }),
              "text/plain": new Blob([tableToMarkdown(rows)], {
                type: "text/plain",
              }),
            }),
          ]);
        }}
        onError={showError}
      />
    </div>
  );
}
type Diagram = ReturnType<typeof cachedMermaid>;

/** Worker-rendered SVG as soon as the fence closes; diagrams needing official
 * Mermaid (UI thread) wait until they come near the viewport. */
function useMermaid(
  source: Accessor<string | undefined>,
  host: {
    current: HTMLElement | null;
  },
): Accessor<Diagram> {
  const [state, setState] = createSignal<{
    source: string;
    diagram: Diagram;
  }>();
  createEffect(source, (value) => {
    if (!value || cachedMermaid(value)) return;
    let live = true;
    let observer: IntersectionObserver | undefined;
    const done = (diagram: Diagram) => {
      if (live)
        setState({
          source: value,
          diagram,
        });
    };
    void workerMermaid(value).then((diagram) => {
      if (!live) return;
      if (diagram) return done(diagram);
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.isIntersecting)) return;
          observer?.disconnect();
          void officialMermaid(value).then(done);
        },
        {
          rootMargin: "800px 0px",
        },
      );
      if (host.current) observer.observe(host.current);
    });
    return () => {
      live = false;
      observer?.disconnect();
    };
  });
  return createMemo(() => {
    const value = source(),
      current = state();
    return !value
      ? undefined
      : current?.source === value
        ? current.diagram
        : cachedMermaid(value);
  });
}
const shadowStyle =
  ":host{display:block}svg{display:block;max-width:100%;height:auto;margin:0 auto}";

/** Shadow root: the SVG's own <style>, ids and markers stay isolated per
 * diagram while theme variables still inherit for live recoloring. */
function MermaidSvg(_props4: { svg: string }) {
  const ref = {
    current: null,
  } as {
    current: HTMLDivElement | null;
  };
  createEffect(
    createMemo(() => [_props4.svg], {
      equals: shallow,
    }),
    () => {
      const _current = _props4.svg;
      const host = ref.current;
      if (!host) return;
      const root =
        host.shadowRoot ??
        host.attachShadow({
          mode: "open",
        });
      // DOMParser documents are inert (no script execution); sanitize, then adopt.
      const parsed = new DOMParser().parseFromString(
        _current,
        "text/html",
      ).body;
      const style = document.createElement("style");
      style.textContent = shadowStyle;
      root.replaceChildren(
        style,
        ...[...sanitizeSvg(parsed).children].map((child) =>
          document.importNode(child, true),
        ),
      );
    },
  );
  return (
    <div
      ref={(_element4) => (ref.current = _element4)}
      class="markdown-mermaid"
      role="img"
    />
  );
}
const alertIcons: Record<AlertKind, typeof Info> = {
  note: Info,
  tip: Lightbulb,
  important: MessageSquareWarning,
  warning: TriangleAlert,
  caution: OctagonAlert,
};
const alertLabels = {
  note: "Alert note",
  tip: "Alert tip",
  important: "Alert important",
  warning: "Alert warning",
  caution: "Alert caution",
} as const;

/** GitHub alerts (`> [!NOTE]` …), marked by markdown-extensions. */
export function MarkdownBlockquote(
  props: ComponentProps<"blockquote"> & ExtraProps,
) {
  const translationDictionary = useTranslationDictionary();
  const kind = createMemo(() => {
    const value = props.node?.properties.dataAlert;
    return typeof value === "string" && Object.hasOwn(alertIcons, value)
      ? (value as AlertKind)
      : undefined;
  });
  return (
    <blockquote
      class={kind() ? "markdown-alert" : undefined}
      data-alert={kind()}
    >
      <Show when={kind()}>
        {(kind) => (
          <p class="markdown-alert-title">
            <Dynamic
              component={alertIcons[kind()]}
              size={16}
              aria-hidden="true"
            />
            {translationDictionary()[alertLabels[kind()]]}
          </p>
        )}
      </Show>
      {props.children}
    </blockquote>
  );
}
