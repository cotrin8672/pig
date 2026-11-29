import type { ToolCall } from "@earendil-works/pi-ai";
import type { ChatRenderData, ChatRendererProps } from "@pig/chat-renderers";
import type { JSX } from "@solidjs/web";
import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  merge,
  Show,
  Switch,
  untrack,
  useContext,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { ToolCard, ToolCardBlock } from "../../../../packages/config/src";
import { parseGrepOutput } from "../shared/grep-output";
import { type McpAppRef, mcpAppRef } from "../shared/mcp-app";
import {
  diffStats,
  resultText,
  SHELL_TOOLS,
  shellOutcome,
} from "../shared/tool-view";
import type { Transcript } from "../shared/transcript";
import { webSearchErrors, webSources } from "../shared/web-sources";
import { WIDGET_TOOLS, widgetFromTool } from "../shared/widget";
import {
  annotationRevision,
  hasAnnotationRange,
  subscribeAnnotationRanges,
} from "./annotation-highlights";
import { ChatContent } from "./ChatContent";
import { useDisclosureScroll } from "./disclosure-scroll";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { createExternal } from "./external-state";
import { GrepOutput } from "./GrepOutput";
import {
  CodeText,
  HighlightedDiff as Diff,
  SavedOutputContext,
  TerminalOutput,
} from "./HighlightedCode";
import { useTranslationDictionary } from "./i18n";
import {
  Brain,
  ChevronRight,
  FilePlus,
  FileText,
  Folder,
  Globe,
  Layers,
  Pencil,
  Plug,
  Search,
  Shapes,
  SquareFunction,
  Terminal,
} from "./lucide";
import { McpAppContext, McpAppPreview } from "./McpAppPreview";
import { Markdown, MessageContent, ToolResultContent } from "./MessageContent";
import {
  createDisclosureMotion,
  DisclosureContext,
  DisclosureScope,
} from "./patterns/LazyDetails";
import { Spinner } from "./primitives/Spinner";
import { rpc } from "./rpc";
import { SyntaxRangesContext } from "./SyntaxText";
import { languageFromPath, terminalText } from "./syntax-highlighting";
import { type TooltipAnchor, useTooltip } from "./Tooltip";
import { WidgetFrame } from "./WidgetFrame";
import { tauriWidgets } from "./widget-frame";

type ToolState = Transcript["tools"][string] | undefined;
type Tone = "running" | "done" | "error";
const noArgs: Record<string, unknown> = {};

// A call without a final result is still running while the agent is live; afterwards it was interrupted.
const tone = (state: ToolState, live: boolean): Tone =>
  state?.status === "done" || state?.status === "error"
    ? state.status
    : live
      ? "running"
      : "error";
const str = (value: unknown) => (typeof value === "string" ? value : "");
const resultContent = (result: unknown) =>
  result &&
  typeof result === "object" &&
  "content" in result &&
  Array.isArray(result.content)
    ? (result.content as Exclude<
        Parameters<typeof MessageContent>[0]["content"],
        string
      >)
    : undefined;
const Chevron = () => <ChevronRight size={12} class="tool-chevron" />;
const ToolCallContext = createContext<Accessor<string | undefined>>(
  () => undefined,
);

/** Keep disclosure state and search identity on the original details node. */
function Details(_props: {
  class: string;
  name?: string;
  defaultOpen?: boolean;
  summary: JSX.Element;
  preview?: JSX.Element;
  children: () => JSX.Element;
}) {
  _props = merge(
    {
      name: "body",
      defaultOpen: false,
    },
    _props,
  );
  const toolCallId = useContext(ToolCallContext);
  const parent = useContext(DisclosureContext);
  const localValues: Record<string, boolean> = untrack(() => ({}));
  const values = createMemo(() => parent().values ?? localValues);
  const _value = createMemo(() => parent());
  const key = createMemo(() => `${_value().scope}/${_props.name}`);
  const initialDefault = untrack(() => _props.defaultOpen ?? false);
  const reveal = createMemo(() => _value().reveal);
  const [open, setOpen] = createSignal<boolean>(() => {
    const owner = values(),
      name = key();
    return !!reveal() || (owner[name] ?? initialDefault);
  });
  const scroll = useDisclosureScroll(values, key, open);
  const annotationTick = createExternal(
    subscribeAnnotationRanges,
    annotationRevision,
  );
  const motion = createDisclosureMotion();
  const keepBody = createMemo(() => {
    annotationTick();
    return open() || motion.moving() || hasAnnotationRange(scroll.element());
  });
  createEffect(
    createMemo(() => [reveal(), key(), values()] as const, {
      equals: shallow,
    }),
    ([serial, name, owner]) => {
      if (serial) owner[name] = true;
    },
  );
  return (
    <details
      ref={scroll.ref}
      class={_props.class}
      data-disclosure={attributeValue(_props.name)}
      data-tool-call-id={attributeValue(toolCallId())}
      data-moving={attributeValue(motion.moving() || undefined)}
      open={open()}
      onToggle={(event) => {
        const next = event.currentTarget.open;
        motion.toggle(event.currentTarget);
        values()[key()] = next;
        setOpen(next);
      }}
    >
      {_props.summary}
      {_props.preview}
      <DisclosureContext
        value={() => ({
          values: values(),
          scope: _value().scope,
          reveal: _value().reveal,
        })}
      >
        {keepBody() && _props.children()}
      </DisclosureContext>
    </details>
  );
}
function Output(_props2: { state: ToolState; language?: string }) {
  const content = createMemo(() => resultContent(_props2.state?.result));
  return (
    <Show when={content()?.length ? content() : undefined}>
      {(blocks) => (
        <div class="tool-output">
          <MessageContent
            content={blocks()}
            markdown={false}
            language={_props2.language}
          />
        </div>
      )}
    </Show>
  );
}

/** One-line row; expands to its body. */
function Row(_props3: {
  icon: JSX.Element;
  verb: string;
  target: string;
  meta?: JSX.Element;
  /** Tooltip props for the target, e.g. the full shell command. */
  targetTip?: JSX.HTMLAttributes<HTMLElement>;
  /** Shimmer the target while running, for long asynchronous calls. */
  shimmer?: boolean;
  state: ToolState;
  status: Tone;
  defaultOpen?: boolean;
  children?: JSX.Element;
}) {
  const translationDictionary = useTranslationDictionary();
  return (
    <Details
      class={`tool-row ${_props3.status}`}
      defaultOpen={_props3.defaultOpen}
      summary={
        <summary>
          {_props3.icon}
          <span class="tool-verb">{_props3.verb}</span>
          <code
            class={
              _props3.shimmer && _props3.status === "running"
                ? "tool-target thinking-shimmer"
                : "tool-target"
            }
            aria-description={attributeValue(_props3.target)}
            {..._props3.targetTip}
          >
            {_props3.target}
          </code>
          <span class="tool-meta">
            {_props3.status === "running" ? (
              <Spinner size={12} />
            ) : _props3.status === "error" ? (
              <span class="tool-failed">{translationDictionary().Failed}</span>
            ) : (
              _props3.meta
            )}
            <Chevron />
          </span>
        </summary>
      }
    >
      {() => (
        <div class="tool-body">
          {_props3.children ?? <Output state={_props3.state} />}
        </div>
      )}
    </Details>
  );
}
function Grep(_props4: {
  args: Record<string, unknown>;
  state: ToolState;
  status: Tone;
}) {
  const translationDictionary = useTranslationDictionary();
  const raw = createMemo(() => resultText(_props4.state?.result));
  // Failed searches and non-text extension results retain the original literal output.
  const content = createMemo(() => resultContent(_props4.state?.result));
  const canGroup = createMemo(() => {
    const blocks = content();
    return (
      _props4.status !== "error" &&
      blocks !== undefined &&
      blocks.every((block) => block.type === "text")
    );
  });
  const result = createMemo(() => parseGrepOutput(canGroup() ? raw() : ""));
  return (
    <Row
      defaultOpen
      icon={<Search size={14} />}
      verb={translationDictionary().Search}
      target={[
        str(_props4.args.pattern),
        str(_props4.args.path),
        str(_props4.args.glob),
      ]
        .filter(Boolean)
        .join("  ")}
      meta={
        result().files.length > 0
          ? translationDictionary().grepSummary(
              result().files.length,
              result().matches,
            )
          : undefined
      }
      state={_props4.state}
      status={_props4.status}
    >
      {result().files.length > 0 ? (
        <GrepOutput result={result()} args={_props4.args} />
      ) : _props4.status === "done" &&
        !resultContent(_props4.state?.result)?.length ? (
        <pre class="tool-code">
          {translationDictionary()["No matches found"]}
        </pre>
      ) : (
        <Output state={_props4.state} />
      )}
    </Row>
  );
}

/** "2.1s" while short, whole seconds and minutes once the run is long. */
export function shellDuration(seconds: number) {
  if (seconds < 10) return `${(Math.floor(seconds * 10) / 10).toFixed(1)}s`;
  const whole = Math.floor(seconds);
  if (whole < 60) return `${whole}s`;
  const minutes = Math.floor(whole / 60);
  return minutes < 60
    ? `${minutes}m ${whole % 60}s`
    : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** The SDK shell tools report their run time in `structuredContent`; history does not keep it. */
function wallTime(result: unknown) {
  const seconds =
    result && typeof result === "object" && "structuredContent" in result
      ? (
          result.structuredContent as {
            wall_time_seconds?: unknown;
          } | null
        )?.wall_time_seconds
      : undefined;
  return typeof seconds === "number" && Number.isFinite(seconds)
    ? seconds
    : undefined;
}
type Dictionary = ReturnType<ReturnType<typeof useTranslationDictionary>>;
/** Full command plus run facts for a clipped shell header. */
export function shellTip(
  translationDictionary: Dictionary,
  {
    command,
    language,
    status,
    exitCode,
    seconds,
    timeout,
    lines,
  }: {
    command: string;
    language: string;
    status: Tone;
    exitCode?: number;
    seconds?: number;
    timeout?: number;
    lines: number;
  },
): TooltipAnchor {
  const state =
    status === "running"
      ? translationDictionary.Running
      : status === "done"
        ? `${translationDictionary.Succeeded} · exit 0`
        : exitCode === undefined
          ? translationDictionary.Failed
          : `${translationDictionary.Failed} · exit ${exitCode}`;
  const rows: [string, JSX.Element][] = [
    [
      translationDictionary.Status,
      <span class={`tooltip-state ${status}`}>{state}</span>,
    ],
  ];
  if (seconds !== undefined)
    rows.push([translationDictionary["Run time"], shellDuration(seconds)]);
  rows.push([
    translationDictionary.Shell,
    language === "powershell" ? "PowerShell" : "bash",
  ]);
  if (timeout)
    rows.push([translationDictionary.Timeout, shellDuration(timeout)]);
  if (status !== "running")
    rows.push([
      translationDictionary.Output,
      translationDictionary.outputLines(lines),
    ]);
  return {
    tier: "detail",
    side: "bottom",
    label: "",
    code: command,
    rows,
  };
}

/** Common web search tool names across extensions (web_search, codex_search, brave_search, …). */
export const isWebSearch = (name: string) =>
  /(^|_)web_?search$|^search_?web$|^(codex|brave|exa|tavily)_search$/i.test(
    name,
  );
/** Search tools take one `query` or several `queries`. */
export const searchQueries = (args: Record<string, unknown>) =>
  (Array.isArray(args.queries) ? args.queries : [args.query]).filter(
    (query): query is string => typeof query === "string" && query !== "",
  );

/** The site's own icon; no third-party favicon service sees what was searched. */
function Favicon(props: { host: string }) {
  const [failed, setFailed] = createSignal(false);
  return (
    <Show when={!failed()} fallback={<Globe size={12} class="web-favicon" />}>
      <img
        class="web-favicon"
        src={`https://${props.host}/favicon.ico`}
        alt=""
        loading="lazy"
        referrerpolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    </Show>
  );
}
function WebSearch(props: {
  args: Record<string, unknown>;
  state: ToolState;
  status: Tone;
}) {
  const translationDictionary = useTranslationDictionary();
  const sources = createMemo(() =>
    props.status === "error" ? [] : webSources(props.state?.result),
  );
  const errors = createMemo(() => webSearchErrors(props.state?.result));
  // Only a search seen running animates its arriving sites; history renders still.
  const animate = untrack(() => props.status === "running");
  return (
    <Row
      defaultOpen
      shimmer
      icon={<Globe size={ICON} />}
      verb={translationDictionary()["Web search"]}
      target={searchQueries(props.args).join(" · ")}
      meta={
        sources().length > 0 && (
          <>
            <span class="web-favicon-stack" aria-hidden="true">
              <For each={sources().slice(0, 4)} keyed={(source) => source.url}>
                {(source) => <Favicon host={source().host} />}
              </For>
            </span>
            {translationDictionary().webSources(sources().length)}
          </>
        )
      }
      state={props.state}
      status={props.status}
    >
      <Show when={props.status === "running"}>
        <div class="web-sources" aria-hidden="true">
          <For each={[96, 132, 80]} keyed={false}>
            {(width) => (
              <span
                class="web-source skeleton"
                style={{ width: `${width()}px` }}
              />
            )}
          </For>
        </div>
      </Show>
      <Show when={sources().length > 0}>
        <div class={animate ? "web-sources animate" : "web-sources"}>
          <For each={sources()} keyed={(source) => source.url}>
            {(source, index) => (
              <a
                class="web-source"
                href={source().url}
                style={{ "--i": index() }}
                onClick={(event) => {
                  event.preventDefault();
                  rpc.send.openExternal({ url: source().url });
                }}
              >
                <Favicon host={source().host} />
                <span class="web-source-title">{source().title}</span>
                <Show when={source().title !== source().host}>
                  <span class="web-source-host">{source().host}</span>
                </Show>
              </a>
            )}
          </For>
        </div>
      </Show>
      <Show when={props.status === "error" || sources().length === 0}>
        <Output state={props.state} />
      </Show>
      <Show
        when={
          props.status !== "error" &&
          sources().length > 0 &&
          errors().length > 0
        }
      >
        <pre class="tool-code">{errors().join("\n")}</pre>
      </Show>
    </Row>
  );
}

/** First script line for the header, skipping the `// @options:` line. */
export const codeSummary = (code: string) =>
  code
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith("// @options:")) ?? "";

// Multi-line commands collapse into one header line even when they fit.
const clipped = (el: HTMLElement, command: string) =>
  el.scrollWidth > el.clientWidth || command.includes("\n");
function Shell(_props5: {
  command: string;
  state: ToolState;
  status: Tone;
  language: string;
  timeout?: number;
}) {
  const translationDictionary = useTranslationDictionary();
  const tooltip = useTooltip();
  const _value2 = createMemo(() =>
    shellOutcome(resultText(_props5.state?.result)),
  );
  const text = createMemo(() => terminalText(_value2().output).trimEnd());
  const lines = createMemo(() => (text() ? text().split("\n") : []));
  const seconds = createMemo(() => wallTime(_props5.state?.result));
  const tip = createMemo(() => {
    const props = tooltip(() =>
      shellTip(translationDictionary(), {
        command: _props5.command,
        language: _props5.language,
        status: _props5.status,
        exitCode: _value2().exitCode,
        seconds: seconds(),
        timeout: _props5.timeout,
        lines: lines().length,
      }),
    );
    return {
      ...props,
      onPointerEnter: (
        event: PointerEvent & { currentTarget: HTMLElement },
      ) => {
        if (clipped(event.currentTarget, _props5.command))
          props.onPointerEnter?.(event);
      },
    };
  });
  return (
    <Row
      defaultOpen={_props5.language === "bash"}
      icon={<Terminal size={ICON} />}
      verb={translationDictionary()["Run command"]}
      target={_props5.command}
      targetTip={tip()}
      meta={
        seconds() !== undefined && (
          <span class="tool-term-time">{shellDuration(seconds()!)}</span>
        )
      }
      state={_props5.state}
      status={_props5.status}
    >
      <pre class="tool-term-output">
        {lines().length > 0 && (
          <TerminalOutput text={_value2().output.trimEnd()} />
        )}
        {/* Empty, so copying and the output text stay exactly the log. */}
        {_props5.status === "running" ? (
          <span class="tool-term-caret" aria-hidden="true" />
        ) : (
          lines().length === 0 && translationDictionary()["No output"]
        )}
      </pre>
    </Row>
  );
}

/** Fixed templates for config-provided tool cards; card data never becomes markup. */
function CardBlock(props: { block: ToolCardBlock }) {
  return (
    <Switch>
      <Match when={props.block.type === "text" ? props.block : undefined}>
        {(block) => (
          <>
            {block().format === "markdown" ? (
              <div class="prose">
                <Markdown text={block().text} />
              </div>
            ) : (
              <pre class="tool-code">{block().text}</pre>
            )}
          </>
        )}
      </Match>
      <Match when={props.block.type === "code" ? props.block : undefined}>
        {(block) => <pre class="tool-code">{block().text}</pre>}
      </Match>
      <Match when={props.block.type === "terminal" ? props.block : undefined}>
        {(block) => (
          <pre class="tool-code">
            <TerminalOutput text={block().text} />
          </pre>
        )}
      </Match>
      <Match when={props.block.type === "diff" ? props.block : undefined}>
        {(block) => <Diff text={block().text} />}
      </Match>
      <Match when={props.block.type === "facts" ? props.block : undefined}>
        {(block) => (
          <dl class="tool-facts">
            <For each={block().items} keyed={false}>
              {(item) => (
                <div>
                  <dt>{item().label}</dt>
                  <dd>{item().value}</dd>
                </div>
              )}
            </For>
          </dl>
        )}
      </Match>
      <Match when={props.block.type === "list" ? props.block : undefined}>
        {(block) => (
          <ul class="tool-list">
            <For each={block().items} keyed={false}>
              {(item) => (
                <li class={item().state}>
                  <span class="tool-list-title">{item().title}</span>
                  {item().description && (
                    <span class="tool-list-description">
                      {item().description}
                    </span>
                  )}
                </li>
              )}
            </For>
          </ul>
        )}
      </Match>
    </Switch>
  );
}
const ICON = 14;
function McpToolPreview(props: {
  appRef: McpAppRef;
  call: ChatRenderData["tool"]["call"];
  result: unknown;
}) {
  const address = useContext(McpAppContext),
    translationDictionary = useTranslationDictionary();
  return (
    <Show when={address()}>
      {(current) => (
        <DisclosureScope id={`mcp-app:${props.appRef.id}`}>
          <Row
            defaultOpen
            icon={<Shapes size={ICON} />}
            verb="MCP App"
            target={[
              !tauriWidgets() && translationDictionary().mcpAppStatic,
              props.appRef.title,
            ]
              .filter(Boolean)
              .join(" · ")}
            state={undefined}
            status="done"
          >
            <McpAppPreview
              address={current()}
              appRef={props.appRef}
              toolCallId={props.call.id}
              data={{
                args: props.call.arguments,
                result: props.result,
              }}
            />
          </Row>
        </DisclosureScope>
      )}
    </Show>
  );
}
export function ToolBlock(data: ChatRenderData["tool"]) {
  const saved = useContext(SavedOutputContext),
    ranges = useContext(SyntaxRangesContext);
  const final = createMemo(
    () => data.state?.status === "done" || data.state?.status === "error",
  );
  const result = createMemo(() => data.state?.result);
  const app = createMemo(() => {
    const value = result();
    return data.state?.status === "done" &&
      value &&
      typeof value === "object" &&
      "details" in value
      ? mcpAppRef(value.details)
      : undefined;
  });
  return (
    <For each={[data.call.id]} keyed={(id) => id}>
      {(id) => (
        <ToolCallContext value={id}>
          <SyntaxRangesContext value={() => ranges() && !data.card}>
            <SavedOutputContext value={() => saved() && final() && !data.card}>
              <DisclosureScope id={`tool:${id()}`}>
                <ChatContent
                  kind="tool"
                  data={data}
                  contentKey={id()}
                  builtin={BuiltinTool}
                />
                <Show when={app()}>
                  {(appRef) => (
                    <McpToolPreview
                      appRef={appRef()}
                      call={data.call}
                      result={result()}
                    />
                  )}
                </Show>
              </DisclosureScope>
            </SavedOutputContext>
          </SyntaxRangesContext>
        </ToolCallContext>
      )}
    </For>
  );
}
export function BuiltinTool(props: ChatRendererProps<"tool">) {
  const translationDictionary = useTranslationDictionary(),
    call = createMemo(() => props.data.call),
    state = createMemo(() => props.data.state);
  const card = createMemo(() => props.data.card),
    status = createMemo(() => tone(state(), props.data.live));
  const args = createMemo(() => call().arguments ?? noArgs),
    path = createMemo(() => str(args().path));
  const widget = createMemo(() =>
    WIDGET_TOOLS.has(call().name) ? widgetFromTool(args()) : undefined,
  );
  const timeout = createMemo(() => {
    const value = args().timeout;
    return typeof value === "number" ? value : undefined;
  });
  const readRange = createMemo(() => {
    const offset = Number(args().offset) || 0,
      limit = Number(args().limit) || 0;
    return offset || limit
      ? `L${offset || 1}${limit ? `–${(offset || 1) + limit - 1}` : "+"}`
      : undefined;
  });
  const diff = createMemo(() => {
    const result = state()?.result;
    if (!result || typeof result !== "object" || !("details" in result))
      return "";
    const details = result.details;
    return details && typeof details === "object" && "diff" in details
      ? str(details.diff)
      : "";
  });
  const stats = createMemo(() => diffStats(diff())),
    written = createMemo(() => str(args().content));
  return (
    <Switch
      fallback={
        <Row
          icon={<Plug size={ICON} />}
          verb={call().name}
          target={JSON.stringify(args())}
          state={state()}
          status={status()}
        >
          <pre class="tool-code">{JSON.stringify(args(), null, 2)}</pre>
          <ToolResultContent result={state()?.result} />
        </Row>
      }
    >
      <Match when={card()}>
        {(current) => (
          <Row
            icon={<Plug size={ICON} />}
            verb={current().title}
            target={current().target ?? ""}
            meta={current().meta}
            state={state()}
            status={status()}
          >
            <Show when={current().body} fallback={<Output state={state()} />}>
              {(blocks) => (
                <For each={blocks()} keyed={false}>
                  {(block) => <CardBlock block={block()} />}
                </For>
              )}
            </Show>
          </Row>
        )}
      </Match>
      <Match when={widget()}>
        {(block) => (
          <Row
            defaultOpen
            icon={<Shapes size={ICON} />}
            verb={translationDictionary().Visualize}
            target={block().title ?? ""}
            state={state()}
            status={status()}
          >
            <WidgetFrame block={block()} streaming={status() === "running"} />
          </Row>
        )}
      </Match>
      <Match when={SHELL_TOOLS.has(call().name)}>
        <Shell
          command={str(args().command)}
          state={state()}
          status={status()}
          language={call().name}
          timeout={timeout()}
        />
      </Match>
      <Match when={isWebSearch(call().name)}>
        <WebSearch args={args()} state={state()} status={status()} />
      </Match>
      <Match when={call().name === "codemode"}>
        <Row
          icon={<SquareFunction size={ICON} />}
          verb="CodeMode"
          target={codeSummary(str(args().code))}
          state={state()}
          status={status()}
        >
          <pre class="tool-code">
            <CodeText
              text={str(args().code)}
              language={languageFromPath("script.js")}
            />
          </pre>
          <Output state={state()} />
        </Row>
      </Match>
      <Match when={call().name === "read"}>
        <Row
          icon={<FileText size={ICON} />}
          verb={translationDictionary().Read}
          target={path()}
          meta={readRange()}
          state={state()}
          status={status()}
        >
          <Output
            state={state()}
            language={
              status() === "error" ? undefined : languageFromPath(path())
            }
          />
        </Row>
      </Match>
      <Match when={call().name === "grep"}>
        <Grep args={args()} state={state()} status={status()} />
      </Match>
      <Match when={call().name === "find"}>
        <Row
          icon={<Search size={ICON} />}
          verb={translationDictionary()["Find files"]}
          target={`${str(args().pattern)}${path() ? `  ${path()}` : ""}`}
          state={state()}
          status={status()}
        />
      </Match>
      <Match when={call().name === "ls"}>
        <Row
          icon={<Folder size={ICON} />}
          verb={translationDictionary().List}
          target={path() || "."}
          state={state()}
          status={status()}
        />
      </Match>
      <Match when={call().name === "edit"}>
        <Row
          defaultOpen
          icon={<Pencil size={ICON} />}
          verb={translationDictionary().Edit}
          target={path()}
          state={state()}
          status={status()}
          meta={
            diff() && (
              <>
                <span class="tool-add">+{stats().added}</span>
                <span class="tool-del">−{stats().removed}</span>
              </>
            )
          }
        >
          <Show
            when={!!diff() && state()?.status === "done"}
            fallback={<Output state={state()} />}
          >
            <Diff text={diff()} path={path()} numbered />
          </Show>
        </Row>
      </Match>
      <Match when={call().name === "write"}>
        <Row
          defaultOpen
          icon={<FilePlus size={ICON} />}
          verb={translationDictionary().Write}
          target={path()}
          meta={<span class="tool-add">+{written().split("\n").length}</span>}
          state={state()}
          status={status()}
        >
          <Show
            when={state()?.status !== "error"}
            fallback={<Output state={state()} />}
          >
            <pre class="tool-code">
              <CodeText text={written()} language={languageFromPath(path())} />
            </pre>
          </Show>
        </Row>
      </Match>
    </Switch>
  );
}
type ToolGroupProps = {
  calls: ToolCall[];
  tools: Transcript["tools"];
  live: boolean;
  cards?: Record<string, ToolCard>;
  target?: {
    toolCallId: string;
    serial: number;
  };
};

/** Two or more consecutive read/grep/find/ls calls, collapsed into one row. */
export const ToolGroup = function ToolGroup(_props9: ToolGroupProps) {
  const translationDictionary = useTranslationDictionary();
  const tones = createMemo(() =>
    _props9.calls.map((call) => tone(_props9.tools[call.id], _props9.live)),
  );
  const running = createMemo(() => tones().includes("running"));
  const failed = createMemo(() => tones().includes("error"));
  const count = (...names: string[]) =>
    _props9.calls.filter((call) => names.includes(call.name)).length;
  const revealFor = (id: string) => {
    const target = _props9.target;
    return target?.toolCallId === id ? target.serial : 0;
  };
  return (
    <Details
      name={`group:${_props9.calls[0]?.id}`}
      class={`tool-row tool-group ${running() ? "running" : failed() ? "error" : "done"}`}
      summary={
        <summary>
          <Layers size={ICON} />
          <span class="tool-verb">{translationDictionary().Explored}</span>
          <span class="tool-target">
            {translationDictionary().exploreSummary(
              count("read"),
              count("grep", "find"),
              count("ls"),
            )}
          </span>
          <span class="tool-meta">
            {running() && <Spinner size={12} />}
            {!running() && failed() && (
              <span class="tool-failed">{translationDictionary().Failed}</span>
            )}
            <Chevron />
          </span>
        </summary>
      }
    >
      {() => (
        <div class="tool-group-body">
          {
            <For each={_props9.calls} keyed={(call) => call.id}>
              {(_item3, _index3) => (
                <DisclosureScope
                  id={`call:${_item3().id}`}
                  reveal={revealFor(_item3().id)}
                >
                  <ToolBlock
                    call={_item3()}
                    state={_props9.tools[_item3().id]}
                    live={_props9.live}
                    card={_props9.cards?.[_item3().id]}
                  />
                </DisclosureScope>
              )}
            </For>
          }
        </div>
      )}
    </Details>
  );
};
export const ThinkingBlock = function ThinkingBlock(
  data: ChatRenderData["thinking"],
) {
  return <ChatContent kind="thinking" data={data} builtin={BuiltinThinking} />;
};
export function BuiltinThinking(props: ChatRendererProps<"thinking">) {
  const translationDictionary = useTranslationDictionary();
  return (
    <>
      {props.data.active ? (
        <div class="thinking active">
          <Brain size={ICON} />
          <span class="thinking-shimmer">
            {translationDictionary()["Thinking…"]}
          </span>
        </div>
      ) : (
        <Details
          class="thinking"
          defaultOpen
          summary={
            <summary>
              <Brain size={ICON} />
              {props.data.label}
              {props.data.text && <Chevron />}
            </summary>
          }
        >
          {() => (
            <>
              {props.data.text && (
                <div class="thinking-body">
                  <Markdown text={props.data.text} />
                </div>
              )}
            </>
          )}
        </Details>
      )}
    </>
  );
}
/** Folds a finished response's work (thinking, tools, interim text) above its final answer. */
export function WorkToggle(_props1: {
  open: boolean;
  tools: number;
  onToggle: () => void;
}) {
  const translationDictionary = useTranslationDictionary();
  return (
    <button
      type="button"
      class="work-toggle"
      aria-expanded={attributeValue(_props1.open)}
      onClick={_props1.onToggle}
    >
      <Chevron />
      {_props1.open
        ? translationDictionary()["Hide work"]
        : translationDictionary()["Show work"]}
      {_props1.tools > 0 && (
        <span class="work-toggle-meta">
          {translationDictionary().toolCalls(_props1.tools)}
        </span>
      )}
    </button>
  );
}
export { Row as ToolRow, tone as toolTone };
