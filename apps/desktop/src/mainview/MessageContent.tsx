import type { ImageContent, TextContent } from "@earendil-works/pi-ai";
import type { ChatRendererProps } from "@pig/chat-renderers";
import type { Root } from "hast";
import remend from "remend";
import { createSmoothStream } from "smooth-stream-text";
import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  For,
  merge,
  omit,
  onSettled,
  Show,
  useContext,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { parseAnnotations, withAnnotations } from "../shared/annotations";
import { splitAttachmentPaths } from "../shared/attachments";
import { fileLinkPathname, isFileLink, isHtmlPath } from "../shared/file-links";
import { composerAction } from "../shared/keymap";
import { normalizeMath } from "../shared/math";
import { sessionIdFromLink } from "../shared/session-links";
import type { Message } from "../shared/transcript";
import { editUserMessage } from "../shared/user-message";
import { AnnotationCard } from "./AnnotationCards";
import { parseAnswerBlocks } from "./answer-blocks";
import { parseAnswerBlock } from "./answer-markdown-engine";
import { answerPresentation } from "./answer-presentation";
import { ChatContent } from "./ChatContent";
import { ChatTextArea } from "./ChatTextArea";
import { insertEditorNewline } from "./ComposerEditor";
import { dataText } from "./custom-data";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { createExternal } from "./external-state";
import { CodeText } from "./HighlightedCode";
import { ImageGallery } from "./ImageGallery";
import { useTranslationDictionary } from "./i18n";
import { Pencil } from "./lucide";
import {
  MarkdownBlockquote,
  MarkdownPre,
  MarkdownTable,
} from "./MarkdownBlocks";
import {
  MarkdownCwd,
  MarkdownImage,
  MarkdownImageOrigin,
} from "./MarkdownImage";
import { parseMarkdown } from "./markdown-engine";
import {
  appendOpenCodeFence,
  browserMarkdown,
  cachedMarkdown,
  openCodeFence,
  plainMarkdown,
  prepareMarkdown,
  retainedMarkdown,
} from "./markdown-processing";
import { editKey, messageEdits } from "./message-edits";
import {
  type Components,
  MarkdownText,
  NativeMarkdownTree,
} from "./NativeMarkdownTree";
import { CopyButton } from "./patterns/CopyButton";
import { MessageBubble } from "./patterns/MessageBubble";
import { Button } from "./primitives/Button";
import { openChatLink, regenerate, rpc } from "./rpc";
import { ScheduledHead } from "./ScheduledPrompt";
import { SentAttachments } from "./SentAttachments";
import { showError, useStore } from "./store";
import { createTextSampler } from "./streaming-text";
import { clipTooltipText, type TooltipAnchor, useTooltip } from "./Tooltip";

const MarkdownStreaming = createContext<Accessor<boolean>>(() => false);

export { MarkdownCwd } from "./MarkdownImage";

const InsideMarkdownLink = createContext<Accessor<boolean>>(() => false);
export const Markdown = function Markdown(_props: {
  text: string;
  streaming?: boolean;
}) {
  _props = merge(
    {
      streaming: false,
    },
    _props,
  );
  const [sample, setSample] = createSignal(_props.text);
  const sampler = createTextSampler(setSample);
  createEffect(
    () => ({ text: _props.text, streaming: !!_props.streaming }),
    (next) => sampler.update(next.text, next.streaming),
  );
  onSettled(() => () => sampler.dispose());
  return (
    <RenderedMarkdown
      text={_props.streaming ? sample() : _props.text}
      streaming={!!_props.streaming}
    />
  );
};
const RenderedMarkdown = function RenderedMarkdown(_props2: {
  text: string;
  streaming: boolean;
}) {
  return (
    <MarkdownStreaming value={() => _props2.streaming}>
      <ChatContent
        kind="markdown"
        data={{
          text: _props2.text,
        }}
        builtin={BuiltinMarkdown}
      />
    </MarkdownStreaming>
  );
};

// Stable component types preserve code/image DOM, highlight work and selection
// while streaming. Inline component functions remount every Markdown update.
// Inline code holding an absolute Windows path (drive or UNC). Fenced blocks
// always end with a newline, so they never match.
const LOCAL_PATH = /^(?:[A-Za-z]:[\\/]|\\\\[^\\/\s]+[\\/])[^<>"|?*\n]*$/;
const RELATIVE_PATH = /^(?![\\/])[^<>:"|?*\n]+[\\/][^<>:"|?*\n\\/]+\.[\w-]+$/;
const pathHref = (path: string) =>
  path.replaceAll("\\", "/").split("/").map(encodeURIComponent).join("/");

/** Hover summary of where a link goes and what clicking does. */
function linkTip(
  translationDictionary: ReturnType<
    ReturnType<typeof useTranslationDictionary>
  >,
  href: string,
  kind: "file" | "html" | "chat" | "web",
): TooltipAnchor {
  let label = href;
  if (kind === "web")
    try {
      label = new URL(href).host || href;
    } catch {}
  else if (kind === "file" || kind === "html") {
    let path = href.split(/[?#]/, 1)[0];
    try {
      path = decodeURIComponent(path);
    } catch {}
    label = path.split(/[\\/]/).filter(Boolean).pop() ?? path;
  }
  return {
    tier: "detail",
    side: "top",
    label: clipTooltipText(label),
    description:
      kind === "file"
        ? translationDictionary["Show in Explorer"]
        : kind === "chat"
          ? translationDictionary["Open chat"]
          : translationDictionary["Open in browser"],
    code: href.length > 400 ? `${href.slice(0, 399)}…` : href,
  };
}
export const markdownComponents: Components = {
  pre: MarkdownPre,
  blockquote: MarkdownBlockquote,
  table: MarkdownTable,
  code: function MarkdownCode(props) {
    const linked = useContext(InsideMarkdownLink);
    const cwd = useContext(MarkdownCwd);
    const contents = createMemo(() => props.children);
    const text = createMemo(() =>
      typeof contents() === "string" ? (contents() as string) : undefined,
    );
    const local = () =>
      !linked() &&
      !props.class &&
      text() !== undefined &&
      (LOCAL_PATH.test(text() ?? "") ||
        (!!cwd() &&
          (RELATIVE_PATH.test(text() ?? "") ||
            /^[^\s<>:"|?*\\/][^<>:"|?*\n\\/]*\.html?$/i.test(text() ?? ""))));
    return (
      <Show
        when={local()}
        fallback={
          <code class={props.class}>
            <Show when={text() !== undefined} fallback={contents()}>
              <CodeText
                text={text() ?? ""}
                language={/(?:^|\s)language-(\S+)/.exec(props.class ?? "")?.[1]}
              />
            </Show>
          </code>
        }
      >
        <MarkdownLink
          path={LOCAL_PATH.test(text() ?? "") ? text() : undefined}
          href={pathHref(text() ?? "")}
        >
          <code>
            <MarkdownText value={text() ?? ""} />
          </code>
        </MarkdownLink>
      </Show>
    );
  },
  a: MarkdownLink,
  img: MarkdownImage,
};
function MarkdownLink(
  _props4: Parameters<NonNullable<Components["a"]>>[0] & { path?: string },
) {
  const props = omit(_props4, "href", "children", "id", "path");
  const cwd = useContext(MarkdownCwd);
  const origin = useContext(MarkdownImageOrigin);
  const translationDictionary = useTranslationDictionary();
  const tooltip = useTooltip();
  const destination = () => _props4.path ?? _props4.href;
  const file = createMemo(
    () =>
      _props4.path !== undefined ||
      (_props4.href !== undefined && isFileLink(_props4.href)),
  );
  const kind = createMemo(() =>
    file()
      ? cwd() &&
        isHtmlPath(fileLinkPathname(destination() ?? "")) &&
        !_props4.path?.startsWith("\\\\")
        ? "html"
        : "file"
      : _props4.href && sessionIdFromLink(_props4.href)
        ? "chat"
        : "web",
  );
  const tip = createMemo(() => {
    const href = destination(),
      linkKind = kind();
    return href && !href.startsWith("#")
      ? tooltip(() => linkTip(translationDictionary(), href, linkKind))
      : {};
  });
  return (
    <>
      <a
        href={file() ? "#" : _props4.href || undefined}
        {...tip()}
        // Footnote anchors: jump targets and their accessible relations.
        id={_props4.id}
        aria-describedby={attributeValue(props["aria-describedby"])}
        aria-label={attributeValue(props["aria-label"])}
        data-footnote-ref={attributeValue(
          (props as Record<string, unknown>)["data-footnote-ref"] as string,
        )}
        data-footnote-backref={attributeValue(
          (props as Record<string, unknown>)["data-footnote-backref"] as string,
        )}
        onClick={(e) => {
          e.preventDefault();
          const href = destination();
          if (!href) return;
          // Footnote ids repeat; resolve within this Markdown body.
          if (!file() && href.startsWith("#")) {
            const id = decodeURIComponent(href.slice(1));
            (e.currentTarget.closest(".prose") ?? document)
              .querySelector(`#${CSS.escape(id)}`)
              ?.scrollIntoView({
                block: "center",
              });
          } else if (file()) {
            if (origin()) {
              showError(
                translationDictionary()[
                  "Remote file links cannot be opened on this computer."
                ],
              );
              return;
            }
            const path = _props4.path,
              folder = cwd();
            if (kind() === "html" && folder)
              rpc.send.openProjectHtml({
                href: path === undefined ? href : pathHref(path),
                cwd: folder,
              });
            else
              rpc.send.revealPath(
                path !== undefined ? { path } : { href, cwd: folder },
              );
          } else if (sessionIdFromLink(href)) void openChatLink(href);
          else
            rpc.send.openExternal({
              url: href,
            });
        }}
      >
        <InsideMarkdownLink value={() => true}>
          {_props4.children}
        </InsideMarkdownLink>
      </a>
    </>
  );
}
const motionQuery = "(prefers-reduced-motion: reduce)";
const reducedMotion = () =>
  globalThis.matchMedia?.(motionQuery).matches ?? true;
function watchMotion(notify: () => void) {
  const query = globalThis.matchMedia?.(motionQuery);
  query?.addEventListener("change", notify);
  return () => query?.removeEventListener("change", notify);
}
function AnswerBody(props: ChatRendererProps<"markdown">) {
  const live = useContext(MarkdownStreaming);
  const [reduced, setReduced] = createSignal(live() ? reducedMotion() : true);
  createEffect(live, (active) => {
    if (!active) {
      setReduced(true);
      return;
    }
    const read = () => setReduced(reducedMotion());
    const unsubscribe = watchMotion(read);
    read();
    return unsubscribe;
  });
  const smooth = createMemo(() => live() && !reduced());
  const [shown, setShown] = createSignal(props.data.text);
  let pacer: ReturnType<typeof createSmoothStream> | undefined;
  let unsubscribe: (() => void) | undefined;
  const stop = () => {
    unsubscribe?.();
    pacer?.destroy();
    unsubscribe = undefined;
    pacer = undefined;
  };
  onSettled(() => stop);
  createEffect(
    () => ({ text: props.data.text, smooth: smooth() }),
    ({ text, smooth }) => {
      if (!smooth) {
        stop();
        return;
      }
      if (!pacer) {
        pacer = createSmoothStream({
          targetLatencyMs: 90,
          adaptMs: 65,
          settleMs: 90,
          idleGraceMs: 50,
          boundary: "char",
        });
        unsubscribe = pacer.subscribe((state) => setShown(state.text));
      }
      const previous = pacer.getState();
      const added = text.length - previous.source.length;
      if (
        !previous.source ||
        text.length > 8192 ||
        added > 1024 ||
        !text.startsWith(previous.source) ||
        (previous.text === previous.source && added < 12)
      )
        pacer.reset(text);
      else pacer.setSource(text);
    },
  );
  const source = createMemo(() => {
    const text = props.data.text;
    return normalizeMath(smooth() && text.startsWith(shown()) ? shown() : text);
  });
  const blocks = createMemo(() =>
    parseAnswerBlocks(live() ? remend(source()) : source()),
  );
  return (
    <div class="space-y-4 whitespace-normal [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
      <For each={blocks()} keyed={false}>
        {(block) => {
          const tree = createMemo(() =>
            answerPresentation(parseAnswerBlock(block(), live())),
          );
          return (
            <NativeMarkdownTree tree={tree()} components={markdownComponents} />
          );
        }}
      </For>
    </div>
  );
}
export const AnswerMarkdown = function AnswerMarkdown(_props6: {
  text: string;
  streaming?: boolean;
}) {
  _props6 = merge(
    {
      streaming: false,
    },
    _props6,
  );
  return (
    <MarkdownStreaming value={() => !!_props6.streaming}>
      <ChatContent
        kind="markdown"
        data={{
          text: _props6.text,
        }}
        builtin={AnswerBody}
      />
    </MarkdownStreaming>
  );
};

export function BuiltinMarkdown(_props8: ChatRendererProps<"markdown">) {
  const streaming = useContext(MarkdownStreaming);
  const source = createMemo(() => normalizeMath(_props8.data.text));
  const plain = createMemo(() => plainMarkdown(source()));
  const [result, setResult] = createSignal<{
    text: string;
    streaming: boolean;
    tree: Root;
  }>();
  const [error, setError] = createSignal<unknown>();
  const committed = {
    current: undefined,
  } as {
    current:
      | {
          text: string;
          tree: Root;
        }
      | undefined
      | undefined;
  };
  const fence = {
    current: undefined,
  } as {
    current: ReturnType<typeof openCodeFence> | undefined;
  };
  const exact = createMemo(() => {
    const current = result(),
      text = source(),
      live = streaming();
    return (
      plain() ??
      cachedMarkdown(text, live)?.tree ??
      (current?.text === text && current.streaming === live
        ? current.tree
        : undefined)
    );
  });
  const appended = createMemo(() =>
    browserMarkdown() && streaming() && !exact()
      ? appendOpenCodeFence(source(), fence.current)
      : undefined,
  );
  createEffect(
    createMemo(() => [source(), streaming(), exact(), appended()], {
      equals: shallow,
    }),
    () => {
      const _current7 = exact(),
        _current8 = source(),
        _current9 = streaming(),
        _current0 = appended();
      // Only full parses carry reliable source offsets for the fallback view.
      if (_current7)
        committed.current = {
          text: _current8,
          tree: _current7,
        };
      fence.current =
        _current9 && _current7
          ? openCodeFence(_current8, _current7)
          : _current0;
    },
  );
  createEffect(
    createMemo(() => [source(), plain(), streaming(), appended()], {
      equals: shallow,
    }),
    () => {
      const _current1 = plain(),
        _current10 = appended(),
        _current11 = source(),
        _current12 = streaming();
      if (!browserMarkdown() || _current1 || _current10) return;
      const controller = new AbortController();
      void prepareMarkdown(_current11, controller.signal, _current12).then(
        (parsed) => {
          if (parsed && !controller.signal.aborted)
            (() =>
              setResult({
                text: _current11,
                streaming: _current12,
                tree: parsed.tree,
              }))();
        },
        (failure) => {
          if (!controller.signal.aborted) setError(failure);
        },
      );
      return () => controller.abort();
    },
  );
  const tree = createMemo<Root>(() => {
    const failure = error();
    if (failure) throw failure;
    const ready = exact() ?? appended()?.tree;
    if (ready) return ready;
    if (!browserMarkdown()) return parseMarkdown(source(), streaming()).tree;
    const retained = retainedMarkdown(source(), committed.current ?? result());
    const tail = retained.tail ? plainMarkdown(retained.tail) : undefined;
    return {
      type: "root",
      children: [
        ...(retained.tree?.children ?? []),
        ...(tail?.children ??
          (retained.tail
            ? [
                {
                  type: "element",
                  tagName: "span",
                  properties: { className: ["markdown-pending-source"] },
                  children: [{ type: "text", value: retained.tail }],
                },
              ]
            : [])),
      ],
    };
  });
  return <NativeMarkdownTree tree={tree()} components={markdownComponents} />;
}
type Content = string | (TextContent | ImageContent)[];
const isImage = (block: unknown): block is ImageContent =>
  !!block &&
  typeof block === "object" &&
  "type" in block &&
  block.type === "image" &&
  "data" in block &&
  typeof block.data === "string" &&
  "mimeType" in block &&
  typeof block.mimeType === "string";
const imageSources = (content: Content) =>
  typeof content === "string"
    ? []
    : content
        .filter(isImage)
        .map((image) => `data:${image.mimeType};base64,${image.data}`);

/** User turns: images above a plain-text bubble, like ChatGPT. */
export const UserMessage = function UserMessage(_props9: {
  message: Extract<
    Message,
    {
      role: "user";
    }
  >;
  sessionId: string;
  entryId?: string;
  disabled: boolean;
  /** Job name when pi-schedule-prompt sent this prompt. */
  scheduled?: string;
}) {
  const _value = createMemo(() => _props9.message);
  const translationDictionary = useTranslationDictionary();
  const key = createMemo(() =>
    _props9.entryId ? editKey(_props9.sessionId, _props9.entryId) : "",
  );
  const readEdit = () => (key() ? messageEdits.read(key()) : undefined);
  const edit = createExternal(messageEdits.subscribe, readEdit);
  const editing = createMemo(() => edit()?.state === "editing");
  const draft = createMemo(() => edit()?.text ?? "");
  const setDraft = (text: string) =>
    messageEdits.set(key(), {
      text,
      state: "editing",
    });
  const focusEditor = (element: HTMLTextAreaElement | null) => {
    onSettled(() => {
      if (element?.isConnected) element.focus();
    });
  };
  const sources = createMemo(() => imageSources(_value().content));
  const original = createMemo(() => {
    const content = _value().content;
    return typeof content === "string"
      ? content
      : content
          .filter((block) => block.type === "text")
          .map((block) => block.text)
          .join("\n");
  });
  // A resend in progress shows its edited text in place until the rewind lands.
  const text = createMemo(() => {
    const current = edit();
    return current?.state === "sending" ? current.text : original();
  });
  // Editing touches only the body; annotation blocks ride along unchanged.
  const parsed = createMemo(() => parseAnnotations(original()));
  const shown = createMemo(() =>
    text() === original() ? parsed() : parseAnnotations(text()),
  );
  const attachments = createMemo(() => splitAttachmentPaths(shown().body));
  return (
    <div class="user-turn">
      {sources().length > 0 && <ImageGallery sources={sources()} />}
      {!editing() && attachments().paths.length > 0 && (
        <SentAttachments paths={attachments().paths} />
      )}
      {shown().annotations.length > 0 && (
        <ul class="user-annotations">
          {
            <For each={shown().annotations} keyed={false}>
              {(_item, _index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: annotations are fixed once sent.
                <AnnotationCard {..._item()} />
              )}
            </For>
          }
        </ul>
      )}
      {editing() ? (
        <MessageBubble
          onSubmit={(event) => {
            event.preventDefault();
            const entryId = _props9.entryId,
              entered = draft(),
              owner = key();
            if (
              !entryId ||
              _props9.disabled ||
              (!entered.trim() && !sources().length)
            )
              return;
            const text = withAnnotations(entered, parsed().annotations),
              sending = { text, state: "sending" as const };
            messageEdits.set(owner, sending);
            void regenerate(
              _props9.sessionId,
              editUserMessage(_props9.message, text),
              entryId,
            )
              .then(() => {
                if (messageEdits.read(owner) === sending)
                  messageEdits.set(owner, undefined);
              })
              .catch((error) => {
                if (messageEdits.read(owner) === sending)
                  messageEdits.set(owner, {
                    text: entered,
                    state: "editing",
                  });
                showError(error);
              });
          }}
        >
          <ChatTextArea
            aria-label={attributeValue(translationDictionary()["Edit message"])}
            value={draft()}
            ref={focusEditor}
            onInput={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.isComposing || event.keyCode === 229) return;
              const action = composerAction(
                event,
                useStore.getState().settings.keybindings,
              );
              if (!action) return;
              event.preventDefault();
              if (action === "composer.newline")
                insertEditorNewline(event.currentTarget, setDraft);
              else if (!event.repeat) event.currentTarget.form?.requestSubmit();
            }}
            rows={Math.min(12, Math.max(3, draft().split("\n").length))}
          />
          <div class="user-edit-actions">
            <button
              type="button"
              onClick={() => messageEdits.set(key(), undefined)}
            >
              {translationDictionary().Cancel}
            </button>
            <Button
              type="submit"
              variant="primary"
              disabled={
                _props9.disabled || (!draft().trim() && !sources().length)
              }
            >
              {translationDictionary()["Save and resend"]}
            </Button>
          </div>
        </MessageBubble>
      ) : (
        attachments().body && (
          <MessageBubble
            sender={
              _props9.scheduled && <ScheduledHead name={_props9.scheduled} />
            }
          >
            {attachments().body}
          </MessageBubble>
        )
      )}
      <div class="response-actions user-actions">
        <time datetime={new Date(_props9.message.timestamp).toISOString()}>
          {new Date(_props9.message.timestamp).toLocaleTimeString()}
        </time>
        <CopyButton
          label={translationDictionary()["Copy message"]}
          copiedLabel={translationDictionary().Copied}
          disabled={!text()}
          persistent
          copy={() => navigator.clipboard.writeText(text())}
          onError={showError}
        />
        <button
          type="button"
          aria-label={attributeValue(translationDictionary()["Edit message"])}
          disabled={!_props9.entryId || _props9.disabled || !!edit()}
          onClick={() => setDraft(parsed().body)}
        >
          <Pencil size={14} />
        </button>
      </div>
    </div>
  );
};
export const MessageContent = function MessageContent(_props0: {
  content: Content;
  markdown?: boolean;
  language?: string;
}) {
  _props0 = merge(
    {
      markdown: true,
    },
    _props0,
  );
  const blocks = createMemo(() =>
    typeof _props0.content === "string"
      ? [
          {
            type: "text",
            text: _props0.content,
          },
        ]
      : _props0.content,
  );
  const sources = createMemo(() => imageSources(_props0.content));
  const parts = createMemo(() => {
    let images = false;
    return blocks().flatMap(
      (block, index): { key: number | "images"; text?: string }[] => {
        if (!block || typeof block !== "object") return [];
        if (
          block.type === "text" &&
          "text" in block &&
          typeof block.text === "string"
        )
          return [{ key: index, text: block.text }];
        if (!images && isImage(block)) {
          images = true;
          return [{ key: "images" }];
        }
        return [];
      },
    );
  });
  return (
    <div class={`message-content ${_props0.markdown ? "prose" : "literal"}`}>
      <For each={parts()} keyed={(part) => part.key}>
        {(part) => (
          <Show
            when={part().text !== undefined}
            fallback={<ImageGallery sources={sources()} />}
          >
            {_props0.markdown ? (
              <Markdown text={part().text ?? ""} />
            ) : (
              <pre>
                {_props0.language ? (
                  <CodeText
                    text={part().text ?? ""}
                    language={_props0.language}
                  />
                ) : (
                  <MarkdownText value={part().text ?? ""} />
                )}
              </pre>
            )}
          </Show>
        )}
      </For>
    </div>
  );
};
export const ToolResultContent = function ToolResultContent(_props1: {
  result: unknown;
}) {
  return (
    <>
      {!_props1.result || typeof _props1.result !== "object" ? (
        _props1.result === undefined ? null : (
          <pre>{dataText(_props1.result)}</pre>
        )
      ) : (
        <>
          {"content" in _props1.result &&
            Array.isArray(_props1.result.content) && (
              <MessageContent
                content={_props1.result.content}
                markdown={false}
              />
            )}
          {"isError" in _props1.result && _props1.result.isError === true && (
            <p class="error">Tool failed</p>
          )}
          {!("content" in _props1.result) && !("details" in _props1.result) && (
            <pre>{dataText(_props1.result)}</pre>
          )}
        </>
      )}
    </>
  );
};
