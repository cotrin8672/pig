import type { LucideIcon } from "@lucide/solid";
import Aperture from "@lucide/solid/icons/aperture";
import ArrowRight from "@lucide/solid/icons/arrow-right";
import Box from "@lucide/solid/icons/box";
import Brackets from "@lucide/solid/icons/brackets";
import CircleCheck from "@lucide/solid/icons/circle-check";
import CircleMinus from "@lucide/solid/icons/circle-minus";
import CirclePlus from "@lucide/solid/icons/circle-plus";
import CircleX from "@lucide/solid/icons/circle-x";
import CornerDownRight from "@lucide/solid/icons/corner-down-right";
import Crosshair from "@lucide/solid/icons/crosshair";
import FileCog from "@lucide/solid/icons/file-cog";
import FileText from "@lucide/solid/icons/file-text";
import Flame from "@lucide/solid/icons/flame";
import Folder from "@lucide/solid/icons/folder";
import Ghost from "@lucide/solid/icons/ghost";
import Hash from "@lucide/solid/icons/hash";
import Import from "@lucide/solid/icons/import";
import Info from "@lucide/solid/icons/info";
import Lightbulb from "@lucide/solid/icons/lightbulb";
import LogIn from "@lucide/solid/icons/log-in";
import Network from "@lucide/solid/icons/network";
import RefreshCw from "@lucide/solid/icons/refresh-cw";
import Replace from "@lucide/solid/icons/replace";
import SquareFunction from "@lucide/solid/icons/square-function";
import TriangleAlert from "@lucide/solid/icons/triangle-exclamation-point";
import Type from "@lucide/solid/icons/type";
import Variable from "@lucide/solid/icons/variable";
import type { ChatRenderer, ChatRendererProps } from "@pig/chat-renderers";
import { Dynamic, type JSX } from "@solidjs/web";
import { createMemo, For, Show } from "solid-js";
import { CodeText } from "./HighlightedCode";
import { useTranslationDictionary } from "./i18n";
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
function Glyph(props: { item: LensItem }) {
  const Icon = createMemo(() => glyphs[props.item.glyph] ?? Hash);
  return (
    <Dynamic
      component={Icon()}
      size={12}
      class={glyphClass(props.item)}
      aria-hidden="true"
    />
  );
}
const ROW = 24;
const curve = (x1: number, y1: number, x2: number, y2: number) =>
  `M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;

/** origin → group → result, one result per row. */
function Graph(props: { body: Extract<LensBody, { type: "graph" }> }) {
  // A lone group is skipped unless it is a file the origin does not already name.
  const lone = createMemo(() => props.body.groups[0]);
  const tiered = createMemo(() => {
    const group = lone();
    return (
      props.body.groups.length > 1 ||
      (group?.isFile === true &&
        !props.body.root.startsWith(baseName(group.title)))
    );
  });
  const rows = createMemo(() =>
    props.body.groups.reduce((sum, g) => sum + g.items.length, 0),
  );
  const height = createMemo(() => rows() * ROW);
  const leafX = createMemo(() => (tiered() ? 58 : 34));
  const placed = createMemo(() => {
    let row = 0;
    return props.body.groups.map((group) => {
      const ys = group.items.map(() => row++ * ROW + ROW / 2);
      return { group, ys, y: (ys[0] + ys[ys.length - 1]) / 2 };
    });
  });
  // The root stays within the first ~8 rows, so a graph that scrolls still shows its origin.
  const rootY = createMemo(() => Math.min(height() / 2, 4 * ROW));
  return (
    <div class="lens-frame">
      <div class="lens-graph" style={{ "--lens-h": `${height()}px` }}>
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
          style={{ "--lens-y": `${rootY()}px` }}
        >
          <Aperture size={12} aria-hidden="true" />
          <span>{props.body.root}</span>
        </span>

        <For each={placed()} keyed={false}>
          {(item) => (
            <div>
              {tiered() && (
                <span
                  class="lens-node lens-group"
                  style={{ "--lens-y": `${item().y}px` }}
                  aria-description={item().group.title}
                >
                  <span>
                    {item().group.isFile
                      ? baseName(item().group.title)
                      : item().group.title}
                  </span>
                  <small>{item().group.items.length}</small>
                </span>
              )}

              <For each={item().group.items} keyed={false}>
                {(entry, index) => {
                  const name = createMemo(() => {
                    const item = entry();
                    return item.file ? baseName(item.file) : item.text;
                  });
                  return (
                    <span
                      class={`lens-node lens-leaf ${tiered() ? "tiered" : ""}`}
                      style={{ "--lens-y": `${item().ys[index]}px` }}
                      aria-description={entry().file ?? entry().text}
                    >
                      <Glyph item={entry()} />
                      <span>{name()}</span>
                      {entry().loc && <small>{entry().loc}</small>}
                    </span>
                  );
                }}
              </For>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}
function Chain(props: { steps: JSX.Element[] }) {
  return (
    <div class="lens-chain">
      <For each={props.steps} keyed={false}>
        {(item, index) => (
          <span class="lens-step">
            {index > 0 && <ArrowRight size={12} aria-hidden="true" />}
            <span class="lens-node">{item()}</span>
          </span>
        )}
      </For>
    </div>
  );
}
function Code(props: { body: Extract<LensBody, { type: "code" }> }) {
  const lines = createMemo(() => props.body.code.split("\n"));
  const steps: JSX.Element[] = [
    <code>{props.body.path}</code>,
    <span class="lens-symbol">
      <Glyph item={{ glyph: props.body.kind, text: props.body.name }} />
      {props.body.name}
    </span>,
    `L${props.body.start}–${props.body.end}`,
  ];
  return (
    <>
      <Chain steps={steps} />
      <pre class="lens-code">
        <span class="lens-gutter" aria-hidden="true">
          <For each={lines()} keyed={false}>
            {(item, index) => (
              <span
                class={
                  props.body.start + index === props.body.mark
                    ? "marked"
                    : undefined
                }
              >
                {props.body.start + index}
              </span>
            )}
          </For>
        </span>
        <code>
          <CodeText
            text={props.body.code}
            language={languageFromPath(props.body.path)}
          />
        </code>
      </pre>
    </>
  );
}
function Body(props: { body: LensBody }) {
  return (
    <>
      {props.body.type === "graph" ? (
        <Graph body={props.body} />
      ) : props.body.type === "code" ? (
        <Code body={props.body} />
      ) : (
        <div class="lens-frame">
          <Chain steps={props.body.steps} />
          {props.body.note && <p class="lens-note">{props.body.note}</p>}
        </div>
      )}
    </>
  );
}

/** pi-lens: one lens mark for every tool, results drawn as a relation map. */
export function PiLensRenderer(props: ChatRendererProps<"tool">) {
  const translationDictionary = useTranslationDictionary();
  const piLensTranslations = () => translationDictionary().piLens;
  const summary = createMemo(() =>
    piLensSummary(props.data, piLensTranslations()),
  );
  const status = createMemo(() => {
    const result = props.data.state?.result;
    return result &&
      typeof result === "object" &&
      "isError" in result &&
      result.isError === true
      ? "error"
      : toolTone(props.data.state, props.data.live);
  });
  const body = createMemo(() =>
    status() === "done"
      ? piLensBody(props.data, piLensTranslations())
      : undefined,
  );
  return (
    <ToolRow
      defaultOpen={body() !== undefined}
      icon={<Aperture size={14} class="lens-mark" aria-label="pi-lens" />}
      verb={summary().verb}
      target={summary().target}
      meta={summary().meta}
      state={props.data.state}
      status={status()}
    >
      <Show
        when={body()}
        fallback={<ToolResultContent result={props.data.state?.result} />}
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
