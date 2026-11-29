import type { AssistantMessage, ToolCall } from "@earendil-works/pi-ai";
import { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Match,
  onSettled,
  Show,
  Switch,
  untrack,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import appIcon from "../../assets/icon.svg";
import { SIDEBAR_WIDTH } from "../shared/desktop-state";
import { createFinishedWorkIndex, groupBlocks } from "../shared/tool-view";
import { SessionUIContext } from "./AgentToolRenderers";
import { ChatEmpty, ChatLayout } from "./ChatLayout";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { createExternal } from "./external-state";
import {
  ChartColumn,
  Link2,
  PanelLeft,
  Puzzle,
  Settings2,
  Settings as SettingsIcon,
} from "./lucide";
import { VirtualTurns } from "./VirtualTurns";

declare const __VIRTUAL_TURNS__: boolean;

import { ChatOpening, OpeningComposer, OpeningMessages } from "./ChatOpening";
import { Compaction } from "./CompactionRenderer";
import { Composer } from "./Composer";
import { CustomRecord } from "./CustomRecord";
import type { ChatSnapshot } from "./chat-snapshot";
import { addressKey, chatViewKey, sameAddress } from "./chat-snapshot";
import { dataText, isVisibleRecord } from "./custom-data";
import { DynamicTheme } from "./DynamicTheme";
import { Extensions } from "./Extensions";
import {
  ExtensionNoticeLine,
  interleaveExtensionNotices,
} from "./extension-notices";
import { fontFamilyValue } from "./font-family";
import { SavedOutputContext } from "./HighlightedCode";
import { IndicatorDot } from "./IndicatorDot";
import { useTranslationDictionary } from "./i18n";
import { AnswerMarkdown, MarkdownCwd, UserMessage } from "./MessageContent";
import { modelDividers } from "./model-dividers";
import { NotificationCenter } from "./NotificationCenter";
import { OAuthLoginDialog } from "./OAuthLoginDialog";
import { OptimisticMessages } from "./OptimisticMessages";
import { DisclosureScope, LazyDetails } from "./patterns/LazyDetails";
import "./model-dividers.css";
import { initEditMenu } from "./edit-menu";
import { MainViewport } from "./MainViewport";
import { McpAppScope } from "./McpAppPreview";
import { Notifications } from "./Notifications";
import { initNavigation, navigate } from "./navigation";
import { PaneWorkspace } from "./PaneWorkspace";
import { ProviderIcon } from "./ProviderIcon";
import { Providers } from "./Providers";
import { ProviderUsage } from "./ProviderUsage";
import { createPane } from "./pane-state";
import { RemoteConversation } from "./RemoteConversation";
import { RemotePairing } from "./RemotePairing";
import { RemoteSidebar } from "./RemoteSidebar";
import { ResponseError, RetryNotice } from "./ResponseError";
import { ResponseFooter } from "./ResponseFooter";
import { RunningIndicator } from "./RunningIndicator";
import { createResponseFooterIndex } from "./response-footers";
import { retriedAttempts } from "./retry-attempts";
import {
  initRuntimeConnection,
  initSessionLinks,
  initSessionReadTracking,
  openChat,
  refresh,
  rpc,
  sends,
  updateUiPreferences,
} from "./rpc";
import { SearchPalette } from "./SearchPalette";
import { Settings } from "./Settings";
import { SidebarResizer } from "./SidebarResizer";
import { SidebarSessions } from "./SidebarSessions";
import { Statistics } from "./Statistics";
import { scheduledUsers } from "./scheduled-prompt-model";
import { revealTarget } from "./search-target";
import { initShortcuts } from "./shortcuts";
import { showError, showNotice, useStore } from "./store";
import { ThinkingBlock, ToolBlock, ToolGroup, WorkToggle } from "./ToolBlock";
import { TooltipLayer, useTooltip } from "./Tooltip";
import { TurnRail } from "./TurnRail";
import {
  captureThreadAnchor,
  restoreThreadAnchor,
  type ThreadAnchor,
} from "./thread-anchor";
import {
  isThreadAtBottom,
  pruneThreadViews,
  threadView,
} from "./thread-scroll";
import { transcriptRequestIds } from "./transcript-requests";
import { initTypeToCompose } from "./type-to-compose";
import { UIRequestBroker } from "./UIRequestBroker";
import { selectAppView, selectConversationView } from "./ui-selectors";
import { useHistoryPaging } from "./use-history-paging";
import { WindowTitlebar } from "./WindowTitlebar";

function isWindowDragTarget(target: EventTarget) {
  return (
    target instanceof Element &&
    !target.closest(".window-no-drag") &&
    !!target.closest(".window-drag-region")
  );
}
function PaneChat(props: { snapshot: ChatSnapshot }) {
  const identity = createMemo(() => chatViewKey(props.snapshot));
  return (
    <Show when={identity()} keyed>
      {(_identity) => <Chat snapshot={props.snapshot} />}
    </Show>
  );
}

// Slider previews only change the shell's background, not its component tree.
function bindWindowOpacity(shell: HTMLDivElement | null) {
  if (!shell) return;
  let opacity: number | undefined;
  const apply = ({ appearance }: ReturnType<typeof useStore.getState>) => {
    const next = appearance.opacity[appearance.backdrop];
    if (next === opacity) return;
    opacity = next;
    shell.style.setProperty("--window-opacity", String(next));
  };
  apply(useStore.getState());
  return useStore.subscribe(apply);
}
export function App() {
  const translationDictionary = useTranslationDictionary();
  const state = useStore(selectAppView);
  const fontFamily = useStore((state) => state.settings.fontFamily);
  const codeFontFamily = useStore((state) => state.settings.codeFontFamily);
  createEffect(
    createMemo(() => [fontFamily(), codeFontFamily()], {
      equals: shallow,
    }),
    () => {
      const _current = fontFamily(),
        _current2 = codeFontFamily();
      const style = document.documentElement.style;
      style.setProperty(
        "--font-sans",
        fontFamilyValue(_current, "var(--font-sans-default)"),
      );
      style.setProperty(
        "--font-mono",
        fontFamilyValue(_current2, "var(--font-mono-default)"),
      );
      return () => {
        style.removeProperty("--font-sans");
        style.removeProperty("--font-mono");
      };
    },
  );
  const [sidebarOpen, setSidebarOpen] = createSignal(true);
  // Collapsed sidebar slides over the content while the pointer rests on the
  // left edge; it never resizes the conversation.
  const [peek, setPeek] = createSignal(false);
  const peekTimer = {
    current: undefined,
  } as {
    current: ReturnType<typeof setTimeout> | undefined;
  };
  createEffect(
    () => [],
    () => {
      return () => clearTimeout(peekTimer.current);
    },
  );
  const sidebarRef = {
    current: null,
  } as {
    current: HTMLElement | null;
  };
  createEffect(
    createMemo(() => [sidebarOpen(), peek()], {
      equals: shallow,
    }),
    () => {
      const _current3 = sidebarOpen(),
        _current4 = peek();
      if (_current3 || _current4) return;
      const notifications =
        sidebarRef.current?.querySelector<HTMLDetailsElement>(
          ".notification-center[open]",
        );
      if (notifications) notifications.open = false;
    },
  );
  createEffect(
    createMemo(() => [peek()], {
      equals: shallow,
    }),
    () => {
      const _current5 = peek();
      const sidebar = sidebarRef.current;
      if (!_current5 || !sidebar) return;
      let frame: number;
      const check = () => {
        if (
          !sidebar.matches(":hover") &&
          !document.querySelector(
            ".sidebar-peek-zone:hover, .sidebar-toggle:hover",
          ) &&
          !sidebar.querySelector(":popover-open, input:focus")
        )
          setPeek(false);
      };
      // Check after hover/focus has moved, including when a menu or edit ends.
      const recheck = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(check);
      };
      recheck();
      document.addEventListener("pointerout", recheck, true);
      sidebar.addEventListener("toggle", recheck, true);
      sidebar.addEventListener("focusout", recheck);
      return () => {
        cancelAnimationFrame(frame);
        document.removeEventListener("pointerout", recheck, true);
        sidebar.removeEventListener("toggle", recheck, true);
        sidebar.removeEventListener("focusout", recheck);
      };
    },
  );
  const savedSidebarWidth = useStore(
    (s) => s.bootstrap.desktop.sidebarWidth ?? SIDEBAR_WIDTH.default,
  );
  const [draggedSidebarWidth, setDraggedSidebarWidth] = createSignal<number>();
  const sidebarWidth = createMemo(
    () => draggedSidebarWidth() ?? savedSidebarWidth(),
  );
  // The shell's inherited variable keeps the saved width. While dragging, only
  // the elements that position against it get the live width: changing an
  // inherited variable on the shell restyles every conversation each move.
  const liveSidebar = createMemo(() =>
    draggedSidebarWidth() === undefined
      ? undefined
      : ({
          "--ds-sidebar-width": `${draggedSidebarWidth()}px`,
        } as JSX.CSSProperties),
  );
  const [startupFailed, setStartupFailed] = createSignal(false);
  const initialize = () => {
    setStartupFailed(false);
    void refresh().catch((error) => {
      console.error("App initialization failed", error);
      if (useStore.getState().initialized) showError(error);
      else setStartupFailed(true);
    });
  };
  createEffect(
    () => [],
    () => {
      let pending = false;
      return useStore.subscribe((state, previous) => {
        if (state.snapshots === previous.snapshots || pending) return;
        pending = true;
        queueMicrotask(() => {
          pending = false;
          pruneThreadViews(useStore.getState().snapshots);
        });
      });
    },
  );
  createEffect(() => [], initRuntimeConnection);
  createEffect(() => [initialize], initialize);
  createEffect(() => [], initNavigation);
  createEffect(() => [], initShortcuts);
  // After shortcuts: a handled shortcut is defaultPrevented and never types.
  createEffect(() => [], initTypeToCompose);
  createEffect(() => [], initSessionLinks);
  createEffect(
    () => [],
    () => {
      return initEditMenu((request) => rpc.send.editMenu(request));
    },
  );
  createEffect(() => [], initSessionReadTracking);
  createEffect(
    createMemo(() => [state().language], {
      equals: shallow,
    }),
    () => {
      const _current6 = state();
      document.documentElement.lang = _current6.language;
    },
  );
  const connected = createMemo(() => state().connected);
  const updateVersion = useStore((s) =>
    s.appUpdate?.status === "available" ? s.appUpdate.latest : undefined,
  );
  const settingsLabel = createMemo(() => {
    const version = updateVersion(),
      dictionary = translationDictionary();
    return version
      ? `${dictionary.Settings}: ${dictionary.appUpdateAvailable(version)}`
      : dictionary.Settings;
  });
  const logins = createMemo(() => {
    const login = state().login;
    return login ? [login] : [];
  });
  // Open: top-right of the sidebar. Collapsed: left end of the Zen bar, so it
  // never covers the pane winbar.
  const SidebarToggle = () => (
    <button
      type="button"
      class={
        sidebarOpen() || peek() ? "sidebar-toggle window-no-drag" : undefined
      }
      aria-label={attributeValue(translationDictionary()["Toggle sidebar"])}
      aria-expanded={attributeValue(sidebarOpen())}
      aria-controls="app-sidebar"
      hidden={!state().sidebarReady}
      style={liveSidebar()}
      onClick={() => {
        setSidebarOpen((open) => !open);
        setPeek(false);
      }}
    >
      <PanelLeft size={16} aria-hidden="true" />
    </button>
  );
  let shell: HTMLDivElement | undefined;
  onSettled(() => (shell ? bindWindowOpacity(shell) : undefined));
  return (
    <TooltipLayer>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: Native drag handles; maximize is also available as a keyboard-accessible button. */}
      <div
        ref={(element) => {
          shell = element;
        }}
        class={`app-shell${sidebarOpen() ? "" : " sidebar-collapsed"}`}
        data-peek={attributeValue((!sidebarOpen() && peek()) || undefined)}
        data-backdrop={attributeValue(state().backdrop)}
        onMouseDown={(event) => {
          // Do not start a second native move while double-clicking a drag handle.
          if (event.detail === 2 && isWindowDragTarget(event.target))
            event.stopPropagation();
        }}
        onDblClick={(event) => {
          if (isWindowDragTarget(event.target))
            rpc.send.windowControl({
              action: "toggleMaximize",
            });
        }}
        style={
          {
            "--ds-sidebar-width": `${savedSidebarWidth()}px`,
          } as JSX.CSSProperties
        }
      >
        <DynamicTheme />
        {(sidebarOpen() || peek()) && <SidebarToggle />}
        {!sidebarOpen() && state().sidebarReady && (
          <div
            class="sidebar-peek-zone"
            aria-hidden="true"
            onPointerEnter={() => {
              clearTimeout(peekTimer.current);
              // A short rest, so reaching for the window edge does not open it.
              peekTimer.current = setTimeout(() => setPeek(true), 150);
            }}
            onPointerLeave={() => clearTimeout(peekTimer.current)}
          />
        )}
        <aside
          ref={(_element) => (sidebarRef.current = _element)}
          id="app-sidebar"
          class="sidebar"
          inert={!sidebarOpen() && !peek()}
          style={liveSidebar()}
        >
          <header
            class={sidebarOpen() ? "window-drag-region" : "window-no-drag"}
          >
            <strong class="sidebar-brand">
              <img src={appIcon} alt="" width={20} height={20} />
              pig
            </strong>
          </header>
          {state().sidebarReady && (
            <>
              <SidebarSessions after={<RemoteSidebar />} />
              <ProviderUsage />
              <SidebarFooter
                page={state().page}
                settingsLabel={settingsLabel()}
                updateVersion={updateVersion()}
                providerStatus={
                  state().login?.error ||
                  (state().login
                    ? translationDictionary()["Signing in…"]
                    : connected()
                      ? translationDictionary().Connected
                      : translationDictionary()["Not connected"])
                }
                providerDot={
                  state().login?.error
                    ? "error"
                    : state().login
                      ? "busy"
                      : connected()
                        ? "connected"
                        : ""
                }
              />
            </>
          )}
        </aside>
        {sidebarOpen() && state().sidebarReady && (
          <SidebarResizer
            width={sidebarWidth()}
            style={liveSidebar()}
            onResize={setDraggedSidebarWidth}
            onCommit={(width) => {
              setDraggedSidebarWidth(undefined);
              updateUiPreferences({
                sidebarWidth: width,
              });
            }}
            onCollapse={() => {
              setDraggedSidebarWidth(undefined);
              setSidebarOpen(false);
            }}
          />
        )}
        <MainViewport busy={!state().initialized}>
          {!state().initialized ? (
            startupFailed() && (
              <div class="welcome" role="alert">
                <p>{translationDictionary().startupFailed}</p>
                <button type="button" onClick={initialize}>
                  {translationDictionary().Retry}
                </button>
              </div>
            )
          ) : (
            <>
              {/* Pages cover the chats instead of replacing them: rebuilding
                  every pane on each page switch costs seconds in long chats. */}
              <div
                class="main-layer"
                data-covered={attributeValue(
                  state().page !== "chat" || undefined,
                )}
                inert={state().page !== "chat"}
              >
                <ConversationWorkspace active={state().page === "chat"} />
              </div>
              <SidebarPage page={state().page} />
            </>
          )}
        </MainViewport>
        <UIRequestBroker />
        <SearchPalette />
        <WindowTitlebar
          style={liveSidebar()}
          maximized={state().maximized}
          onAction={(action) =>
            rpc.send.windowControl({
              action,
            })
          }
          onSplit={createPane}
          splitDisabled={!state().initialized || state().page !== "chat"}
        >
          {!sidebarOpen() && !peek() && (
            <div class="window-controls window-sidebar-controls window-no-drag">
              <SidebarToggle />
            </div>
          )}
        </WindowTitlebar>
        <For each={logins()} keyed={(login) => login.loginId}>
          {(login) => <OAuthLoginDialog login={login()} />}
        </For>
        <Notifications />
      </div>
    </TooltipLayer>
  );
}
function SidebarFooter(_props: {
  page: string;
  settingsLabel: string;
  updateVersion?: string;
  providerStatus: string;
  providerDot: string;
}) {
  const translationDictionary = useTranslationDictionary();
  const tooltip = useTooltip();
  const extensionUpdateAvailable = useStore((s) =>
    s.installed.some((pkg) => pkg.updateAvailable),
  );
  const tip = (label: string) =>
    tooltip({
      tier: "label",
      side: "top",
      label,
    });
  const toggle = (target: Parameters<typeof navigate>[0]) =>
    navigate(_props.page === target ? "chat" : target);
  return (
    <div class="sidebar-footer">
      <button
        type="button"
        class={`sidebar-icon ${_props.page === "settings" ? "active" : ""}`}
        aria-label={attributeValue(_props.settingsLabel)}
        onClick={() => toggle("settings")}
        {...tip(translationDictionary().Settings)}
      >
        <SettingsIcon size={16} aria-hidden="true" />
        {_props.updateVersion && (
          <IndicatorDot state="unread" class="sidebar-update-dot" />
        )}
      </button>
      <button
        type="button"
        class={`sidebar-icon ${_props.page === "providers" ? "active" : ""}`}
        aria-label={attributeValue(
          `${translationDictionary().Providers}: ${_props.providerStatus}`,
        )}
        onClick={() => toggle("providers")}
        {...tip(translationDictionary().Providers)}
      >
        <Settings2 size={16} aria-hidden="true" />
        <span
          class={`sidebar-provider-dot ${_props.providerDot}`}
          aria-hidden="true"
        />
      </button>
      <button
        type="button"
        class={`sidebar-icon ${_props.page === "extensions" ? "active" : ""}`}
        aria-label={attributeValue(
          extensionUpdateAvailable()
            ? `${translationDictionary().Extensions}: ${translationDictionary()["Update available"]}`
            : translationDictionary().Extensions,
        )}
        onClick={() => toggle("extensions")}
        {...tip(translationDictionary().Extensions)}
      >
        <Puzzle size={16} aria-hidden="true" />
        {extensionUpdateAvailable() && (
          <IndicatorDot state="unread" class="sidebar-update-dot" />
        )}
      </button>
      <button
        type="button"
        class={`sidebar-icon ${_props.page === "statistics" ? "active" : ""}`}
        aria-label={attributeValue(translationDictionary().Statistics)}
        aria-pressed={attributeValue(_props.page === "statistics")}
        onClick={() => toggle("statistics")}
        {...tip(translationDictionary().Statistics)}
      >
        <ChartColumn size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        class={`sidebar-icon ${_props.page === "pairing" ? "active" : ""}`}
        aria-label={attributeValue(translationDictionary().Pairing)}
        aria-pressed={attributeValue(_props.page === "pairing")}
        onClick={() => toggle("pairing")}
        {...tip(translationDictionary().Pairing)}
      >
        <Link2 size={16} aria-hidden="true" />
      </button>
      <NotificationCenter />
    </div>
  );
}
function SidebarPage(_props2: { page: string }) {
  return (
    <>
      {_props2.page === "providers" ? (
        <Providers />
      ) : _props2.page === "extensions" ? (
        <Extensions />
      ) : _props2.page === "settings" ? (
        <Settings />
      ) : _props2.page === "statistics" ? (
        <Statistics />
      ) : _props2.page === "pairing" ? (
        <RemotePairing />
      ) : _props2.page === "remoteChat" ? (
        <RemoteConversation />
      ) : null}
    </>
  );
}
const ConversationWorkspace = function ConversationWorkspace(_props3: {
  active: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const _value = useStore(selectConversationView);
  const idle = createMemo(
    () =>
      _props3.active &&
      !_value().openingView &&
      !_value().restoringChat &&
      !_value().activeSnapshot,
  );
  // With no chat shown, the workspace is simply a new local draft. Drafts do
  // not start an SDK session until the first send, so this is free.
  createEffect(
    createMemo(() => [idle(), _value().generalCwd], {
      equals: shallow,
    }),
    () => {
      const _current7 = idle(),
        _current8 = _value();
      if (_current7 && _current8.generalCwd)
        void openChat(_current8.generalCwd, undefined, false);
    },
  );
  const snapshot = createMemo(() =>
    _value().openingView ? _value().openingSnapshot : _value().activeSnapshot,
  );
  return (
    <PaneWorkspace snapshot={snapshot()} renderChat={PaneChat}>
      {_value().openingView ? (
        <ChatOpening />
      ) : _value().restoringChat ? (
        <p class="muted" role="status">
          {translationDictionary()["Opening chat…"]}
        </p>
      ) : null}
    </PaneWorkspace>
  );
};
const noTools: ChatSnapshot["transcript"]["tools"] = {};
function runningTurnKey({ info, transcript }: ChatSnapshot) {
  for (let i = transcript.records.length - 1; i >= 0; i--) {
    const record = transcript.records[i];
    if (record.kind === "message" && record.message.role === "user")
      return `${info.id}:${record.message.timestamp}`;
  }
  return info.id;
}
const AssistantBlocks = function AssistantBlocks(_props4: {
  content: AssistantMessage["content"];
  folded: boolean;
  live: boolean;
  streaming: boolean;
  thinkingLabel: string;
  tools: ChatSnapshot["transcript"]["tools"];
  toolsRunning: boolean;
  cards: NonNullable<ChatSnapshot["sessionUI"]>["toolCards"];
}) {
  return (
    <For
      each={groupBlocks(
        _props4.folded
          ? _props4.content.filter((block) => block.type === "text")
          : _props4.content,
      )}
      keyed={({ start, blocks }) => {
        const block = blocks[0];
        return `${block.type}-${start}`;
      }}
    >
      {(_item, _index) => {
        const block = createMemo(() => _item().blocks[0]);
        const textBlock = createMemo(() => {
          const currentBlock = block();
          return currentBlock.type === "text" ? currentBlock : undefined;
        });
        const thinkingBlock = createMemo(() => {
          const currentBlock = block();
          return currentBlock.type === "thinking" ? currentBlock : undefined;
        });
        const toolCall = createMemo(() => {
          const currentBlock = block();
          return currentBlock.type === "toolCall" ? currentBlock : undefined;
        });
        return (
          <DisclosureScope id={`block:${_item().start}`}>
            <div
              data-content-index={attributeValue(_item().start)}
              data-tool-call-id={attributeValue(
                _item().blocks.length === 1 ? toolCall()?.id : undefined,
              )}
              tabindex={-1}
            >
              {_item().blocks.length > 1 ? (
                <ToolGroup
                  calls={_item().blocks.filter(
                    (block): block is ToolCall => block.type === "toolCall",
                  )}
                  tools={_props4.tools}
                  live={_props4.toolsRunning}
                  cards={_props4.cards}
                />
              ) : (
                <Switch>
                  <Match when={textBlock()}>
                    {(text) => (
                      <div class="prose">
                        <AnswerMarkdown
                          text={text().text}
                          streaming={_props4.streaming}
                        />
                      </div>
                    )}
                  </Match>
                  <Match when={thinkingBlock()}>
                    {(thinking) => (
                      <ThinkingBlock
                        text={thinking().thinking}
                        label={_props4.thinkingLabel}
                        active={
                          _props4.live &&
                          _item().start === _props4.content.length - 1
                        }
                      />
                    )}
                  </Match>
                  <Match when={toolCall()}>
                    {(call) => (
                      <ToolBlock
                        call={call()}
                        state={_props4.tools[call().id]}
                        live={_props4.toolsRunning}
                        card={_props4.cards?.[call().id]}
                      />
                    )}
                  </Match>
                </Switch>
              )}
            </div>
          </DisclosureScope>
        );
      }}
    </For>
  );
};
export const Chat = function Chat(_props5: { snapshot: ChatSnapshot }) {
  const translationDictionary = useTranslationDictionary();
  const _value2 = createMemo(() => _props5.snapshot);
  // Persistence replaces live IDs; keep the row owner so tool clocks survive.
  const liveIds = createMemo(
    () =>
      new Map(
        Object.entries(_value2().transcript.liveToEntry).map(
          ([liveId, entryId]) => [entryId, liveId],
        ),
      ),
  );
  const dividers = createMemo(() =>
    modelDividers(_value2().transcript.records),
  );
  const scheduled = createMemo(() =>
    scheduledUsers(_value2().transcript.records),
  );
  const retried = createMemo(() =>
    retriedAttempts(_value2().transcript.records),
  );
  const hasConversation = createMemo(
    () =>
      !!_value2().transcript.history?.before ||
      _value2().transcript.records.some(isVisibleRecord),
  );
  const observedRun = createMemo<boolean>(
    (previous) => !!previous || _value2().transcript.running,
  );
  const readOnly = createMemo(() => _props5.snapshot.ready === false);
  const opening = useStore(
    (s) =>
      s.opening &&
      s.openingAddress &&
      sameAddress(s.openingAddress, _props5.snapshot.address),
  );
  const openMessage = useStore((s) =>
    readOnly() && opening() ? s.openMessage : undefined,
  );
  const rewind = useStore((s) => s.rewinds[_value2().info.id]);
  const cut = createMemo(() =>
    rewind()
      ? _value2().transcript.records.findIndex(
          (record) => record.entryId === rewind().entryId,
        )
      : -1,
  );
  const ja = useStore((s) => s.settings.language === "ja");
  const thread = {
    current: null,
  } as {
    current: HTMLElement | null;
  };
  const view = untrack(() =>
    threadView(_props5.snapshot.address.hostId, _value2().info.id),
  );
  const prependScroll = {
    current: undefined,
  } as {
    current: ThreadAnchor | undefined | undefined;
  };
  const retainedAnchor = {
    current: undefined,
  } as {
    current: ThreadAnchor | undefined | undefined;
  };
  const resizeContent = (wasAtBottom: boolean) => {
    const element = thread.current;
    if (!element) return;
    if (view.follow) {
      if (wasAtBottom && !isThreadAtBottom(element))
        element.scrollTop = element.scrollHeight;
    } else if (element.querySelector("[data-virtual-turns]")) {
      // Only the virtualizer restores an off-bottom reader's anchor.
      return;
    } else if (
      retainedAnchor.current?.record &&
      element.contains(retainedAnchor.current.record)
    ) {
      restoreThreadAnchor(element, retainedAnchor.current);
      view.top = element.scrollTop;
    } else {
      retainedAnchor.current = undefined;
    }
  };
  const followOptimistic = () => resizeContent(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: A new branch must not inherit a pending/retained viewport anchor.
  createEffect(
    createMemo(() => [_value2().transcript.history?.revision], {
      equals: shallow,
    }),
    () => {
      prependScroll.current = undefined;
      retainedAnchor.current = undefined;
    },
  );
  createEffect(
    () => [],
    () => {
      const element = thread.current;
      if (!element) return;
      const release = () => {
        retainedAnchor.current = undefined;
      };
      // Do not fight native wheel/touch/keyboard/scrollbar movement after a prepend.
      const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
      for (const event of events)
        element.addEventListener(event, release, {
          passive: true,
        });
      return () => {
        for (const event of events) element.removeEventListener(event, release);
      };
    },
  );
  const preparePrepend = () => {
    if (!thread.current || thread.current.querySelector("[data-virtual-turns]"))
      return;
    // A native wheel can move the viewport before its React scroll event lands.
    if (!isThreadAtBottom(thread.current)) view.follow = false;
    // Keep the same reader across batches, including asynchronous Markdown
    // growth between them. User input clears this anchor above.
    prependScroll.current =
      retainedAnchor.current?.record &&
      thread.current.contains(retainedAnchor.current.record)
        ? retainedAnchor.current
        : captureThreadAnchor(thread.current);
  };
  const paging = useHistoryPaging(
    () => _props5.snapshot,
    () => thread.current,
    preparePrepend,
  );
  const status = useStore(
    (s) => s.extensionStatuses[addressKey(_props5.snapshot.address)],
  );
  const notices = useStore(
    (s) => s.extensionNotices[addressKey(_props5.snapshot.address)],
  );
  const [openWork, setOpenWork] = createSignal(view.work);
  const sendTick = createExternal(sends.subscribe, sends.getTick);
  const pending = createMemo(() => {
    sendTick();
    const snapshot = _value2();
    return sends
      .optimistic(snapshot.address)
      .filter(
        (send) =>
          !transcriptRequestIds(snapshot.transcript.records).has(
            send.key.requestId,
          ),
      );
  });
  const sendPhase = createMemo<{
    idleSends: ReadonlySet<string>;
    starting: boolean;
  }>((previous) => {
    const queued = pending(),
      idleSends = new Set(previous?.idleSends);
    if (!_value2().transcript.running)
      for (const send of queued) idleSends.add(send.key.requestId);
    return {
      idleSends,
      starting: queued.some((send) => idleSends.has(send.key.requestId)),
    };
  });
  const indexWork = untrack(() => createFinishedWorkIndex(isVisibleRecord));
  const work = createMemo(() =>
    indexWork(
      _value2().transcript.records,
      _value2().transcript.running && !sendPhase().starting,
      _value2().transcript.history?.revision,
    ),
  );
  const indexFooters = untrack(createResponseFooterIndex);
  const footers = createMemo(() =>
    indexFooters(
      _value2().transcript.records,
      _value2().transcript.running,
      _value2().transcript.history?.revision,
    ),
  );
  const jump = useStore((s) =>
    s.jump?.sessionId === _value2().info.id ? s.jump : undefined,
  );
  createEffect(
    createMemo(
      () => ({
        request: jump(),
        readOnly: readOnly(),
        transcript: _value2().transcript,
        hidden: paging.hiddenRecords,
        loading: paging.loadingHistory,
        error: paging.historyError,
        ranges: work(),
        opened: openWork(),
        missing: translationDictionary().searchMessageMissing,
      }),
      {
        equals: shallow,
      },
    ),
    (state) => {
      const { request, transcript } = state;
      if (!request || state.readOnly || state.hidden) return;
      const finish = () =>
        useStore.setState((s) =>
          s.jump?.nonce === request.nonce
            ? {
                jump: undefined,
              }
            : {},
        );
      const index = transcript.records.findIndex(
        (record) => record.entryId === request.entryId,
      );
      if (index < 0) {
        if (transcript.history?.before && !state.error) {
          if (!state.loading) void paging.loadEarlier();
          return;
        }
        finish();
        showNotice({
          message: state.missing,
          level: "info",
        });
        return;
      }
      const range = state.ranges.get(index);
      if (range && !state.opened[range.key] && index !== range.final) {
        const key = range.key;
        setOpenWork(
          (open) =>
            (view.work = {
              ...open,
              [key]: true,
            }),
        );
        return;
      }
      const id = transcript.records[index].id;
      retainedAnchor.current = undefined;
      view.follow = false;
      return revealTarget(
        () =>
          thread.current?.querySelector(
            `[data-record-id="${CSS.escape(id)}"]`,
          ) ?? null,
        finish,
      );
    },
  );
  createEffect(
    () => [],
    () => {
      const element = thread.current;
      if (
        element &&
        !view.follow &&
        !element.querySelector("[data-virtual-turns]")
      )
        element.scrollTop = view.top;
    },
  );
  createEffect(
    createMemo(() => [_value2().transcript, notices(), paging.hiddenRecords], {
      equals: shallow,
    }),
    () => {
      const element = thread.current;
      if (!element || element.querySelector("[data-virtual-turns]")) return;
      if (prependScroll.current) {
        if (view.follow) element.scrollTop = element.scrollHeight;
        else restoreThreadAnchor(element, prependScroll.current);
        retainedAnchor.current = view.follow
          ? undefined
          : prependScroll.current;
        view.top = element.scrollTop;
        prependScroll.current = undefined;
      } else if (view.follow) element.scrollTop = element.scrollHeight;
    },
  );
  type ChatItem = ReturnType<typeof interleaveExtensionNotices>[number];
  type RecordItem = Extract<
    ChatItem,
    {
      record: unknown;
    }
  >;
  type TurnRow = {
    key: string;
    item: ChatItem;
    toggle: boolean;
  };
  const rows = createMemo<TurnRow[]>(() => {
    const transcript = _value2().transcript,
      boundary = cut();
    const items = interleaveExtensionNotices(
      boundary >= 0
        ? {
            ...transcript,
            records: transcript.records.slice(0, boundary),
          }
        : transcript,
      notices() ?? [],
    );
    const ranges = work(),
      opened = openWork(),
      ids = liveIds(),
      hidden = paging.hiddenRecords;
    const renderedWork = new Set<string>(),
      result: TurnRow[] = [];
    for (const item of items) {
      if ("notice" in item) {
        result.push({
          key: item.notice.id,
          item,
          toggle: false,
        });
        continue;
      }
      const { record, index } = item;
      if (index < hidden || !isVisibleRecord(record)) continue;
      const range = ranges.get(index),
        toggle = !!range && !renderedWork.has(range.key);
      if (toggle && range) renderedWork.add(range.key);
      else if (range && !opened[range.key] && index !== range.final) continue;
      result.push({
        key: ids.get(record.id) ?? record.id,
        item,
        toggle,
      });
    }
    return result;
  });
  const rowKeys = createMemo(() => rows().map((row) => row.key), {
    equals: shallow,
  });
  const rowsByKey = createMemo(
    () => new Map(rows().map((row) => [row.key, row])),
  );
  const target = createMemo(() => {
    const request = jump();
    if (!request) return undefined;
    const id = _value2().transcript.records.find(
      (record) => record.entryId === request.entryId,
    )?.id;
    return id ? (liveIds().get(id) ?? id) : undefined;
  });
  function Turn(props: { row?: TurnRow }) {
    const notice = createMemo(() => {
      const item = props.row?.item;
      return item && "notice" in item ? item.notice : undefined;
    });
    const record = createMemo(() => {
      const item = props.row?.item;
      return item && "record" in item ? item : undefined;
    });
    return (
      <>
        <Show when={notice()}>
          {(notice) => <ExtensionNoticeLine notice={notice()} />}
        </Show>
        <Show when={record()}>
          {(item) => (
            <RecordTurn item={item()} toggle={props.row?.toggle ?? false} />
          )}
        </Show>
      </>
    );
  }
  function RecordTurn(props: { item: RecordItem; toggle: boolean }) {
    const record = createMemo(() => props.item.record);
    const range = createMemo(() => work().get(props.item.index));
    const folded = createMemo(() => {
      const value = range();
      return value !== undefined && !openWork()[value.key];
    });
    const messageRecord = createMemo(() => {
      const value = record();
      return value.kind === "message" && value.message.role !== "custom"
        ? value
        : undefined;
    });
    const response = createMemo(() => footers().get(record().id));
    const footerUser = createMemo(() => {
      const message = response()?.user?.message;
      return message?.role === "user" ? message : undefined;
    });
    const Toggle = () => (
      <Show when={props.toggle ? range() : undefined}>
        {(range) => (
          <WorkToggle
            open={!folded()}
            tools={range().tools}
            onToggle={() => {
              const key = range().key;
              setOpenWork(
                (open) =>
                  (view.work = {
                    ...open,
                    [key]: !open[key],
                  }),
              );
            }}
          />
        )}
      </Show>
    );
    return (
      <Show
        when={!folded() || props.item.index === range()?.final}
        fallback={<Toggle />}
      >
        <Show
          when={messageRecord()}
          fallback={
            <>
              <Toggle />
              <CustomRecord record={record()} />
            </>
          }
        >
          {(record) => {
            const message = createMemo(() => record().message);
            const user = createMemo(() => {
              const value = message();
              return value.role === "user" ? value : undefined;
            });
            const assistant = createMemo(() => {
              const value = message();
              return value.role === "assistant" ? value : undefined;
            });
            const divider = createMemo(() => dividers().get(record().id));
            const live = createMemo(
              () =>
                _value2().transcript.running &&
                props.item.index === _value2().transcript.records.length - 1,
            );
            const hasTools = createMemo(
              () =>
                !folded() &&
                !!assistant()?.content.some(
                  (block) => block.type === "toolCall",
                ),
            );
            return (
              <div
                class="response-turn"
                data-record-id={record().id}
                data-record-order={record().order}
                tabindex={-1}
              >
                <Show when={divider()}>
                  {(divider) => (
                    <div class="model-divider">
                      <span
                        class="model-divider-model"
                        aria-description={`${divider().from.provider}/${divider().from.id}`}
                      >
                        <ProviderIcon
                          provider={divider().from.provider}
                          size={14}
                        />
                        {divider().from.id}
                      </span>
                      →
                      <span
                        class="model-divider-model"
                        aria-description={`${divider().to.provider}/${divider().to.id}`}
                      >
                        <ProviderIcon
                          provider={divider().to.provider}
                          size={14}
                        />
                        {divider().to.id}
                      </span>
                    </div>
                  )}
                </Show>
                <SavedOutputContext value={() => Boolean(record().entryId)}>
                  <DisclosureScope
                    id={liveIds().get(record().id) ?? record().id}
                    values={view.details}
                  >
                    <Toggle />
                    <article class={`message ${message().role}`}>
                      <Show
                        when={user()}
                        fallback={
                          <Show
                            when={assistant()}
                            fallback={<CustomRecord record={record()} />}
                          >
                            {(assistant) => (
                              <>
                                <AssistantBlocks
                                  content={assistant().content}
                                  folded={folded()}
                                  live={live()}
                                  streaming={
                                    live() &&
                                    _value2().transcript.current ===
                                      record().id &&
                                    !assistant().errorMessage
                                  }
                                  thinkingLabel={
                                    status()?.hiddenThinkingLabel ??
                                    translationDictionary().Thinking
                                  }
                                  tools={
                                    hasTools()
                                      ? _value2().transcript.tools
                                      : noTools
                                  }
                                  toolsRunning={
                                    hasTools() && _value2().transcript.running
                                  }
                                  cards={
                                    hasTools()
                                      ? _props5.snapshot.sessionUI?.toolCards
                                      : undefined
                                  }
                                />
                                <Show
                                  when={retried().has(record().id)}
                                  fallback={
                                    <Show
                                      when={
                                        assistant().errorMessage ||
                                        assistant().stopReason === "error"
                                      }
                                    >
                                      <ResponseError
                                        message={
                                          assistant().errorMessage ??
                                          "Model request failed"
                                        }
                                        stopReason={assistant().stopReason}
                                      />
                                    </Show>
                                  }
                                >
                                  <RetryNotice
                                    attempt={retried().get(record().id) ?? 1}
                                    message={
                                      assistant().errorMessage ??
                                      "Model request failed"
                                    }
                                    waiting={
                                      _props5.snapshot.retry?.attempt ===
                                        retried().get(record().id) &&
                                      record().id ===
                                        [...retried().keys()].at(-1)
                                        ? _props5.snapshot.retry
                                        : undefined
                                    }
                                  />
                                </Show>
                              </>
                            )}
                          </Show>
                        }
                      >
                        {(user) => (
                          <UserMessage
                            message={user()}
                            sessionId={_value2().info.id}
                            entryId={record().entryId}
                            disabled={readOnly() || !_props5.snapshot.model}
                            scheduled={scheduled().get(record().id)}
                          />
                        )}
                      </Show>
                      <Show when={record().details !== undefined}>
                        <DisclosureScope id="record-details">
                          <LazyDetails name="details" summary="Details">
                            {() => <pre>{dataText(record().details)}</pre>}
                          </LazyDetails>
                        </DisclosureScope>
                      </Show>
                    </article>
                    <Show when={response()}>
                      {(response) => (
                        <ResponseFooter
                          sessionId={_value2().info.id}
                          entryId={readOnly() ? undefined : record().entryId}
                          userEntryId={response().user?.entryId}
                          stats={response().stats}
                          user={footerUser()}
                          canRegenerate={!readOnly()}
                        />
                      )}
                    </Show>
                  </DisclosureScope>
                </SavedOutputContext>
              </div>
            );
          }}
        </Show>
      </Show>
    );
  }
  return (
    <MarkdownCwd value={() => _value2().info.cwd}>
      <McpAppScope address={_props5.snapshot.address}>
        <SessionUIContext value={() => _props5.snapshot.sessionUI}>
          <ChatLayout
            threadRef={thread}
            onContentResize={resizeContent}
            onScroll={({ currentTarget }) => {
              view.follow = isThreadAtBottom(currentTarget);
              if (view.follow) retainedAnchor.current = undefined;
              view.top = currentTarget.scrollTop;
            }}
            onJumpToBottom={() => {
              retainedAnchor.current = undefined;
              view.follow = true;
            }}
            rail={
              !readOnly() && (
                <TurnRail
                  sessionId={_value2().info.id}
                  records={_value2().transcript.records}
                  thread={thread}
                />
              )
            }
            composer={
              readOnly() ? (
                <OpeningComposer preview={_props5.snapshot} />
              ) : (
                <Composer snapshot={_props5.snapshot} annotationRoot={thread} />
              )
            }
          >
            <div ref={paging.edge} class="history-edge" aria-hidden="true" />
            {readOnly() && opening() && openMessage() && (
              <p class="muted" role="status">
                {openMessage()}
              </p>
            )}
            {!hasConversation() && <ChatEmpty cwd={_value2().info.cwd} />}
            {typeof __VIRTUAL_TURNS__ !== "undefined" && __VIRTUAL_TURNS__ ? (
              <VirtualTurns
                follow={view}
                thread={thread}
                keys={rowKeys()}
                inlineLimit={40}
                renderRow={(props) => (
                  <Turn row={rowsByKey().get(props.rowKey)} />
                )}
                target={target()}
              />
            ) : (
              <For each={rows()} keyed={(row) => row.key}>
                {(row) => <Turn row={row()} />}
              </For>
            )}
            <Show when={cut() >= 0 ? rewind() : undefined}>
              {(rewind) => (
                <div class="response-turn">
                  <article class="message user">
                    <UserMessage
                      message={rewind().user}
                      sessionId={_value2().info.id}
                      disabled
                    />
                  </article>
                </div>
              )}
            </Show>
            {readOnly() && <OpeningMessages />}
            <OptimisticMessages
              snapshot={_props5.snapshot}
              onChange={followOptimistic}
            />
            {_props5.snapshot.failure &&
              !_value2().transcript.records.some(
                (record) =>
                  record.kind === "message" &&
                  record.message.role === "assistant" &&
                  record.message.stopReason === "error" &&
                  (record.message.errorMessage ?? "Model request failed") ===
                    _props5.snapshot.failure,
              ) && <ResponseError message={_props5.snapshot.failure} />}
            {readOnly() && !opening() && _props5.snapshot.failure && (
              <button
                type="button"
                onClick={() =>
                  void openChat(_value2().info.cwd, _value2().info.id).catch(
                    showError,
                  )
                }
              >
                {ja()
                  ? "実行環境の準備を再試行"
                  : "Retry runtime initialization"}
              </button>
            )}
            <span role="status" class="sr-only">
              {observedRun() &&
                !_value2().transcript.running &&
                !_props5.snapshot.failure &&
                (_props5.snapshot.aborted
                  ? translationDictionary().Stopped
                  : translationDictionary().responseComplete)}
            </span>
            <Show when={_value2().transcript.compaction}>
              {(compaction) => (
                <Compaction active reason={compaction().reason} />
              )}
            </Show>
            {_value2().transcript.running &&
              !_value2().transcript.compaction && (
                <RunningIndicator
                  turnKey={runningTurnKey(_props5.snapshot)}
                  symbol={status()?.workingSymbol}
                  message={status()?.workingMessage}
                />
              )}
          </ChatLayout>
        </SessionUIContext>
      </McpAppScope>
    </MarkdownCwd>
  );
};
