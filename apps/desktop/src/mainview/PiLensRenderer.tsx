/** @jsxImportSource @solidjs/web */

// biome-ignore-all lint/suspicious/noArrayIndexKey: Graph rows, chain steps and line numbers are positional and may repeat.
import type { ChatRenderer, ChatRendererProps } from "@pig/chat-renderers";
import { Dynamic, type JSX } from "@solidjs/web";
import { createMemo, For, Show } from "solid-js";
import { attributeValue } from "./element-attributes";
import { CodeText } from "./HighlightedCode";
import { useTranslationDictionary } from "./i18n";
import {
  Aperture,
  ArrowRight,
  Box,
  Brackets,
  CircleCheck,
  CircleMinus,
  CirclePlus,
  CircleX,
  CornerDownRight,
  Crosshair,
  FileCog,
  FileText,
  Flame,
  Folder,
  Ghost,
  Hash,
  Import,
  Info,
  Lightbulb,
  LogIn,
  type LucideIcon,
  Network,
  RefreshCw,
  Replace,
  SquareFunction,
  TriangleAlert,
  Type,
  Variable,
} from "./lucide";
import { ToolResultContent } from "./MessageContent";
import {
  baseName,
  type LensBody,
  type LensItem,
  piLensBody,
  piLensSummary,
} from "./pi-lens-view";
import { languageFromPath } from "./syntax-highlighting";
import { ToolRow, toolTone } from "./ToolBlock";
import "./pi-lens.css";

export { piLensSummary };

// Exact registered names from pi-lens 4.4.x, not package-name/prefix guesses.
const tools = new Set([
  "read_symbol",
  "read_enclosing",
  "ast_grep_search",
  "ast_grep_replace",
  "ast_grep_outline",
  "lsp_navigation",
  "lens_diagnostics",
  "lens_diagnostic_mark",
  "symbol_search",
  "module_report",
  "project_report",
  "effective_config",
  "pi_lens_activate_tools",
]);

/** One glyph per symbol kind, severity or role; the class carries its colour. */
const glyphs: Record<string, LucideIcon> = {
  function: SquareFunction,
  method: SquareFunction,
  class: Box,
  struct: Type,
  type: Type,
  interface: Type,
  constant: Variable,
  variable: Variable,
  import: Import,
  error: CircleX,
  warning: TriangleAlert,
  info: Info,
  hint: Lightbulb,
  ref: CornerDownRight,
  origin: Crosshair,
  match: Brackets,
  change: Replace,
  file: FileText,
  next: ArrowRight,
  on: CircleCheck,
  off: CircleMinus,
  added: CirclePlus,
  config: FileCog,
  HUBS: Network,
  "ENTRY POINTS": LogIn,
  DIRECTORIES: Folder,
  cycle: RefreshCw,
  "RISK HOTSPOTS": Flame,
  "DEAD WEIGHT": Ghost,
};
const glyphClass = (item: LensItem) =>
  `lens-glyph lens-g-${item.tone ?? item.glyph.toLowerCase().replace(/\s+/g, "-")}`;
function Glyph(_props: { item: LensItem }) {
  const Icon = createMemo(() => glyphs[_props.item.glyph] ?? Hash);
  return (
    <Dynamic
      component={Icon()}
      size={12}
      class={glyphClass(_props.item)}
      aria-hidden="true"
    />
  );
}
const ROW = 24;
/** CSS custom properties are typed as plain style keys. */
const place = (vars: { [key: `--${string}`]: string }): JSX.CSSProperties =>
  vars;
const curve = (x1: number, y1: number, x2: number, y2: number) =>
  `M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;

/** origin → group → result, one result per row. */
function Graph(_props2: {
  body: Extract<
    LensBody,
    {
      type: "graph";
    }
  >;
}) {
  // A lone group is skipped unless it is a file the origin does not already name.
  const lone = createMemo(() => _props2.body.groups[0]);
  const tiered = createMemo(() => {
    const group = lone();
    return (
      _props2.body.groups.length > 1 ||
      (group?.isFile === true &&
        !_props2.body.root.startsWith(baseName(group.title)))
    );
  });
  const rows = createMemo(() =>
    _props2.body.groups.reduce((sum, g) => sum + g.items.length, 0),
  );
  const height = createMemo(() => rows() * ROW);
  const leafX = createMemo(() => (tiered() ? 58 : 34));
  const placed = createMemo(() => {
    let row = 0;
    return _props2.body.groups.map((group) => {
      const ys = group.items.map(() => row++ * ROW + ROW / 2);
      return { group, ys, y: (ys[0] + ys[ys.length - 1]) / 2 };
    });
  });
  // The root stays within the first ~8 rows, so a graph that scrolls still shows its origin.
  const rootY = createMemo(() => Math.min(height() / 2, 4 * ROW));
  return (
    <div class="lens-frame">
      <div
        class="lens-graph"
        style={place({
          "--lens-h": `${height()}px`,
        })}
      >
        <svg
          viewBox={`0 0 100 ${height()}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <For each={placed()} keyed={false}>
            {(group) => (
              <>
                {tiered() && <path d={curve(26, rootY(), 32, group().y)} />}
                <For each={group().group.items} keyed={false}>
                  {(item, index) => (
                    <path
                      class={glyphClass(item())}
                      d={
                        tiered()
                          ? curve(54, group().y, leafX(), group().ys[index])
                          : curve(26, rootY(), leafX(), group().ys[index])
                      }
                    />
                  )}
                </For>
              </>
            )}
          </For>
        </svg>
        <span
          class="lens-node lens-root"
          style={place({
            "--lens-y": `${rootY()}px`,
          })}
        >
          <Aperture size={12} aria-hidden="true" />
          <span>{_props2.body.root}</span>
        </span>
        {
          <For each={placed()} keyed={false}>
            {(_item3, _index3) => (
              <div>
                {tiered() && (
                  <span
                    class="lens-node lens-group"
                    style={place({
                      "--lens-y": `${_item3().y}px`,
                    })}
                    aria-description={attributeValue(_item3().group.title)}
                  >
                    <span>
                      {_item3().group.isFile
                        ? baseName(_item3().group.title)
                        : _item3().group.title}
                    </span>
                    <small>{_item3().group.items.length}</small>
                  </span>
                )}
                {
                  <For each={_item3().group.items} keyed={false}>
                    {(_item2, _index2) => {
                      const name = createMemo(() => {
                        const item = _item2();
                        return item.file ? baseName(item.file) : item.text;
                      });
                      return (
                        <span
                          class={`lens-node lens-leaf ${tiered() ? "tiered" : ""}`}
                          style={place({
                            "--lens-y": `${_item3().ys[_index2]}px`,
                          })}
                          aria-description={attributeValue(
                            _item2().file ?? _item2().text,
                          )}
                        >
                          <Glyph item={_item2()} />
                          <span>{name()}</span>
                          {_item2().loc && <small>{_item2().loc}</small>}
                        </span>
                      );
                    }}
                  </For>
                }
              </div>
            )}
          </For>
        }
      </div>
    </div>
  );
}
function Chain(_props3: { steps: JSX.Element[] }) {
  return (
    <div class="lens-chain">
      {
        <For each={_props3.steps} keyed={false}>
          {(_item4, _index4) => (
            <span class="lens-step">
              {_index4 > 0 && <ArrowRight size={12} aria-hidden="true" />}
              <span class="lens-node">{_item4()}</span>
            </span>
          )}
        </For>
      }
    </div>
  );
}
function Code(_props4: {
  body: Extract<
    LensBody,
    {
      type: "code";
    }
  >;
}) {
  const lines = createMemo(() => _props4.body.code.split("\n"));
  const steps: JSX.Element[] = [
    <code>{_props4.body.path}</code>,
    <span class="lens-symbol">
      <Glyph
        item={{
          glyph: _props4.body.kind,
          text: _props4.body.name,
        }}
      />
      {_props4.body.name}
    </span>,
    <>{`L${_props4.body.start}–${_props4.body.end}`}</>,
  ];
  return (
    <>
      <Chain steps={steps} />
      <pre class="lens-code">
        <span class="lens-gutter" aria-hidden="true">
          {
            <For each={lines()} keyed={false}>
              {(_item5, _index5) => (
                <span
                  class={
                    _props4.body.start + _index5 === _props4.body.mark
                      ? "marked"
                      : undefined
                  }
                >
                  {_props4.body.start + _index5}
                </span>
              )}
            </For>
          }
        </span>
        <code>
          <CodeText
            text={_props4.body.code}
            language={languageFromPath(_props4.body.path)}
          />
        </code>
      </pre>
    </>
  );
}
function Body(_props5: { body: LensBody }) {
  return (
    <>
      {_props5.body.type === "graph" ? (
        <Graph body={_props5.body} />
      ) : _props5.body.type === "code" ? (
        <Code body={_props5.body} />
      ) : (
        <div class="lens-frame">
          <Chain steps={_props5.body.steps} />
          {_props5.body.note && <p class="lens-note">{_props5.body.note}</p>}
        </div>
      )}
    </>
  );
}

/** pi-lens: one lens mark for every tool, results drawn as a relation map. */
export function PiLensRenderer(_props6: ChatRendererProps<"tool">) {
  const translationDictionary = useTranslationDictionary();
  const piLensTranslations = createMemo(() => translationDictionary().piLens);
  const _value = createMemo(() =>
    piLensSummary(_props6.data, piLensTranslations()),
  );
  const status = createMemo(() => {
    const result = _props6.data.state?.result;
    return result &&
      typeof result === "object" &&
      "isError" in result &&
      result.isError === true
      ? "error"
      : toolTone(_props6.data.state, _props6.data.live);
  });
  const body = createMemo(() =>
    status() === "done"
      ? piLensBody(_props6.data, piLensTranslations())
      : undefined,
  );
  return (
    <ToolRow
      defaultOpen={body() !== undefined}
      icon={<Aperture size={14} class="lens-mark" aria-label="pi-lens" />}
      verb={_value().verb}
      target={_value().target}
      meta={_value().meta}
      state={_props6.data.state}
      status={status()}
    >
      <Show
        when={body()}
        fallback={<ToolResultContent result={_props6.data.state?.result} />}
      >
        {(current) => <Body body={current()} />}
      </Show>
    </ToolRow>
  );
}
export const piLensRenderer: ChatRenderer<"tool"> = {
  id: "builtin:pi-lens",
  kind: "tool",
  match: (data) => !data.card && tools.has(data.call.name),
  component: PiLensRenderer,
};
