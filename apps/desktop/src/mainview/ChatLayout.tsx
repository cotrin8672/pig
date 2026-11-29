import { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  merge,
  onCleanup,
  Show,
  untrack,
} from "solid-js";
import { filterModels } from "../shared/models";
import { projectLabel } from "../shared/projects";
import { ChatWidthHandles, registerChatShell, useChatWidth } from "./ChatWidth";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { ArrowDown, Folder, Settings2 } from "./lucide";
import { navigate } from "./navigation";
import { Button } from "./primitives/Button";
import { RemoteFolderIcon } from "./RemoteIcons";
import { useStore } from "./store";
import { usePathTooltip } from "./Tooltip";
import { isThreadAtBottom } from "./thread-scroll";
export function ChatLayout(_props: {
  children: JSX.Element;
  composer: JSX.Element;
  /** Overlay pinned beside the thread (turn index). */
  rail?: JSX.Element;
  threadRef?: { current: HTMLElement | null };
  onScroll?: JSX.EventHandler<HTMLElement, Event>;
  onJumpToBottom?: () => void;
  onContentResize?: (wasAtBottom: boolean) => void;
  loading?: boolean;
}) {
  _props = merge(
    {
      loading: false,
    },
    _props,
  );
  const translationDictionary = useTranslationDictionary();
  const { width, setWidth } = useChatWidth();
  const thread = {
    current: null,
  } as {
    current: HTMLElement | null;
  };
  let releaseShell: (() => void) | undefined;
  let threadTarget: { current: HTMLElement | null } | undefined;
  onCleanup(() => {
    releaseShell?.();
    const element = thread.current;
    if (threadTarget?.current === element) threadTarget.current = null;
    thread.current = null;
  });
  const measureThread = {
    current: undefined,
  } as {
    current: (() => void) | undefined;
  };
  const [awayFromBottom, setAwayFromBottom] = createSignal(false);
  createEffect(
    () => [],
    () => {
      const element = thread.current;
      const content = element?.firstElementChild;
      if (!element || !content) return;
      // The baseline comes from the observer's first callback, delivered before
      // paint: reading it here would force a second layout of a freshly mounted chat.
      let previous:
        | {
            scrollHeight: number;
            clientHeight: number;
            clientWidth: number;
            atBottom: boolean;
          }
        | undefined;
      const measure = () => {
        const scrollTop = element.scrollTop;
        const next = {
          scrollHeight: element.scrollHeight,
          clientHeight: element.clientHeight,
          clientWidth: element.clientWidth,
        };
        const before = previous;
        const viewportChanged =
          before &&
          (before.clientHeight !== next.clientHeight ||
            before.clientWidth !== next.clientWidth);
        if (
          before &&
          (viewportChanged || before.scrollHeight !== next.scrollHeight)
        ) {
          // Changing the viewport may clamp scrollTop before the event arrives.
          const wasAtBottom =
            (viewportChanged && before.atBottom) ||
            isThreadAtBottom({
              ...before,
              scrollTop,
            });
          _props.onContentResize?.(wasAtBottom);
        }
        const atBottom = isThreadAtBottom(element);
        previous = {
          ...next,
          atBottom,
        };
        setAwayFromBottom(!atBottom);
      };
      measureThread.current = measure;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      observer.observe(content);
      return () => {
        measureThread.current = undefined;
        observer.disconnect();
      };
    },
  );
  return (
    <div class="session-layout">
      <div
        class="chat-shell"
        ref={(element) => {
          releaseShell = registerChatShell(element);
        }}
        style={
          {
            "--saved-chat-width": `${width()}px`,
          } as JSX.CSSProperties
        }
      >
        <ChatWidthHandles width={width()} onChange={setWidth} />
        <section
          ref={(element) => {
            thread.current = element;
            threadTarget = _props.threadRef;
            const target = threadTarget;
            if (target) target.current = element;
          }}
          class="thread-scroll"
          aria-label={attributeValue(translationDictionary().Chats)}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: The scroll region must support keyboard paging after removal of the manual load button.
          tabindex={0}
          onScroll={(event) => {
            // A scroll caused by layout can arrive before the resize observer.
            measureThread.current?.();
            _props.onScroll?.(event);
          }}
          aria-busy={attributeValue(_props.loading)}
        >
          <div class="transcript">{_props.children}</div>
        </section>
        {_props.rail}
        {awayFromBottom() && (
          <button
            type="button"
            class="thread-scroll-to-bottom"
            aria-label={attributeValue(
              translationDictionary()["Scroll to bottom"],
            )}
            onClick={() => {
              const element = thread.current;
              if (!element) return;
              _props.onJumpToBottom?.();
              element.scrollTop = element.scrollHeight;
              setAwayFromBottom(false);
            }}
          >
            <ArrowDown size={18} aria-hidden="true" />
          </button>
        )}
        {_props.composer}
      </div>
    </div>
  );
}
export function ChatEmpty(_props2: {
  cwd?: string;
  remoteProject?: string;
  remotePath?: string;
  remoteHost?: string;
}) {
  const translationDictionary = useTranslationDictionary();
  const pathTip = usePathTooltip();
  const _value = useStore((s) => s.bootstrap);
  const remote = createMemo(() => _props2.remoteProject !== undefined);
  const project = createMemo(() =>
    remote()
      ? _props2.remoteProject
      : _props2.cwd && _value().generalCwd !== _props2.cwd
        ? projectLabel(_props2.cwd, _value().desktop.projects?.[_props2.cwd])
        : undefined,
  );
  return (
    <div class="chat-empty">
      <h1>{translationDictionary()["What shall we build?"]}</h1>
      <Show
        when={project()}
        fallback={
          <p class="muted">
            {remote()
              ? translationDictionary().chatTargetChooseProject
              : _value().generalCwd === _props2.cwd
                ? translationDictionary()["Chat without a project"]
                : translationDictionary()["Opening chat…"]}
          </p>
        }
      >
        {(projectName) => (
          <p
            class="muted chat-empty-project"
            aria-description={attributeValue(
              translationDictionary().workingIn(projectName()),
            )}
          >
            {_props2.remoteHost ? (
              <RemoteFolderIcon host={_props2.remoteHost} size={14} />
            ) : (
              <Folder size={14} aria-hidden="true" />
            )}
            <span
              {...pathTip(() => (remote() ? _props2.remotePath : _props2.cwd))}
            >
              {projectName()}
            </span>
          </p>
        )}
      </Show>
      {!remote() &&
        !filterModels(_value().models, _value().disabledModels).length && (
          <Button variant="primary" onClick={() => navigate("providers")}>
            <Settings2 size={14} />
            {_value().models.length
              ? translationDictionary()["Enable models"]
              : translationDictionary()["Connect a provider"]}
          </Button>
        )}
    </div>
  );
}
