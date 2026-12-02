import type { AssistantMessage, ToolCall } from "@earendil-works/pi-ai";
import ChartColumn from "@lucide/solid/icons/chart-column";
import Link2 from "@lucide/solid/icons/link-2";
import PanelLeft from "@lucide/solid/icons/panel-left";
import Puzzle from "@lucide/solid/icons/puzzle";
import SettingsIcon from "@lucide/solid/icons/settings";
import Settings2 from "@lucide/solid/icons/settings-2";
import type { JSX } from "@solidjs/web";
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
import { attributeValue } from "./element-attributes";
import { createExternal } from "./external-state";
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
import { MarkdownImageOrigin } from "./MarkdownImage";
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
import { RemoteComposer } from "./RemoteComposer";
import { RemotePairing } from "./RemotePairing";
import { RemoteSidebar } from "./RemoteSidebar";
import { RenderFailureBoundary } from "./RenderFailureBoundary";
import { ResponseError, RetryNotice } from "./ResponseError";
import { ResponseFooter } from "./ResponseFooter";
import { RunningIndicator } from "./RunningIndicator";
import { initRemotePolling } from "./remote-workspace";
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
      {(_identity) => (
        <RenderFailureBoundary>
          <Chat snapshot={props.snapshot} />
        </RenderFailureBoundary>
      )}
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
    createMemo(() => [fontFamily(), codeFontFamily()] as const, {
      equals: shallow,
    }),
    ([sans, mono]) => {
      const style = document.documentElement.style;
      style.setProperty(
        "--font-sans",
        fontFamilyValue(sans, "var(--font-sans-default)"),
      );
      style.setProperty(
        "--font-mono",
        fontFamilyValue(mono, "var(--font-mono-default)"),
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
  let peekTimer: ReturnType<typeof setTimeout> | undefined;
  onSettled(() => () => clearTimeout(peekTimer));
  let sidebarRef: HTMLElement | null = null;
  createEffect(
    createMemo(() => [sidebarOpen(), peek()] as const, { equals: shallow }),
    ([opened, peeking]) => {
      if (opened || peeking) return;
      const notifications = sidebarRef?.querySelector<HTMLDetailsElement>(
        ".notification-center[open]",
      );
      if (notifications) notifications.open = false;
    },
  );
  createEffect(peek, (peeking) => {
    const sidebar = sidebarRef;
    if (!peeking || !sidebar) return;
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
  });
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
  onSettled(() => {
    let pending = false;
    return useStore.subscribe((state, previous) => {
      if (state.snapshots === previous.snapshots || pending) return;
      pending = true;
      queueMicrotask(() => {
        pending = false;
        pruneThreadViews(useStore.getState().snapshots);
      });
    });
  });
  onSettled(initRuntimeConnection);
  onSettled(initialize);
  onSettled(initNavigation);
  onSettled(initRemotePolling);
  onSettled(initShortcuts);
  // After shortcuts: a handled shortcut is defaultPrevented and never types.
  onSettled(initTypeToCompose);
  onSettled(initSessionLinks);
  onSettled(() => initEditMenu((request) => rpc.send.editMenu(request)));
  onSettled(initSessionReadTracking);
  createEffect(
    createMemo(() => state().language),
    (language) => {
      document.documentElement.lang = language;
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
      aria-label={translationDictionary()["Toggle sidebar"]}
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
        data-backdrop={state().backdrop}
        onMouseDown={(event) => {
          // Do not start a second native move while double-clicking a drag handle.
          if (event.detail === 2 && isWindowDragTarget(event.target))
            event.stopPropagation();
        }}
        onDblClick={(event) => {
          if (isWindowDragTarget(event.target))
            rpc.send.windowControl({ action: "toggleMaximize" });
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
              clearTimeout(peekTimer);
              // A short rest, so reaching for the window edge does not open it.
              peekTimer = setTimeout(() => setPeek(true), 150);
            }}
            onPointerLeave={() => clearTimeout(peekTimer)}
          />
        )}
        <aside
          ref={(_element) => (sidebarRef = _element)}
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
              updateUiPreferences({ sidebarWidth: width });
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
          onAction={(action) => rpc.send.windowControl({ action })}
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
function SidebarFooter(props: {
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
  const tip = (label: string) => tooltip({ tier: "label", side: "top", label });
  const toggle = (target: Parameters<typeof navigate>[0]) =>
    navigate(props.page === target ? "chat" : target);
  return (
    <div class="sidebar-footer">
      <button
        type="button"
        class={`sidebar-icon ${props.page === "settings" ? "active" : ""}`}
        aria-label={props.settingsLabel}
        onClick={() => toggle("settings")}
        {...tip(translationDictionary().Settings)}
      >
        <SettingsIcon size={16} aria-hidden="true" />
        {props.updateVersion && (
          <IndicatorDot state="unread" class="sidebar-update-dot" />
        )}
      </button>
      <button
        type="button"
        class={`sidebar-icon ${props.page === "providers" ? "active" : ""}`}
        aria-label={`${translationDictionary().Providers}: ${props.providerStatus}`}
        onClick={() => toggle("providers")}
        {...tip(translationDictionary().Providers)}
      >
        <Settings2 size={16} aria-hidden="true" />
        <span
          class={`sidebar-provider-dot ${props.providerDot}`}
          aria-hidden="true"
        />
      </button>
      <button
        type="button"
        class={`sidebar-icon ${props.page === "extensions" ? "active" : ""}`}
        aria-label={
          extensionUpdateAvailable()
            ? `${translationDictionary().Extensions}: ${translationDictionary()["Update available"]}`
            : translationDictionary().Extensions
        }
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
        class={`sidebar-icon ${props.page === "statistics" ? "active" : ""}`}
        aria-label={translationDictionary().Statistics}
        aria-pressed={attributeValue(props.page === "statistics")}
        onClick={() => toggle("statistics")}
        {...tip(translationDictionary().Statistics)}
      >
        <ChartColumn size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        class={`sidebar-icon ${props.page === "pairing" ? "active" : ""}`}
        aria-label={translationDictionary().Pairing}
        aria-pressed={attributeValue(props.page === "pairing")}
        onClick={() => toggle("pairing")}
        {...tip(translationDictionary().Pairing)}
      >
        <Link2 size={16} aria-hidden="true" />
      </button>
      <NotificationCenter />
    </div>
  );
}
function SidebarPage(props: { page: string }) {
  return (
    <>
      {props.page === "providers" ? (
        <Providers />
      ) : props.page === "extensions" ? (
        <Extensions />
      ) : props.page === "settings" ? (
        <Settings />
      ) : props.page === "statistics" ? (
        <Statistics />
      ) : props.page === "pairing" ? (
        <RemotePairing />
      ) : null}
    </>
  );
}
const ConversationWorkspace = function ConversationWorkspace(props: {
  active: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const conversationView = useStore(selectConversationView);
  const idle = createMemo(
    () =>
      props.active &&
      !conversationView().openingView &&
      !conversationView().restoringChat &&
      !conversationView().activeSnapshot,
  );
  // With no chat shown, the workspace is simply a new local draft. Drafts do
  // not start an SDK session until the first send, so this is free.
  createEffect(
    createMemo(() => [idle(), conversationView().generalCwd] as const, {
      equals: shallow,
    }),
    ([isIdle, cwd]) => {
      if (isIdle && cwd) void openChat(cwd, undefined, false);
    },
  );
  const snapshot = createMemo(() =>
    conversationView().openingView
      ? conversationView().openingSnapshot
      : conversationView().activeSnapshot,
  );
  return (
    <PaneWorkspace snapshot={snapshot()} renderChat={PaneChat}>
      {conversationView().openingView ? (
        <ChatOpening />
      ) : conversationView().restoringChat ? (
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
const AssistantBlocks = function AssistantBlocks(props: {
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
        props.folded
          ? props.content.filter((block) => block.type === "text")
          : props.content,
      )}
      keyed={({ start, blocks }) => {
        const block = blocks[0];
        return `${block.type}-${start}`;
      }}
    >
      {(item) => {
        const block = createMemo(() => item().blocks[0]);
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
          <DisclosureScope id={`block:${item().start}`}>
            <div
              data-content-index={item().start}
              data-tool-call-id={
                item().blocks.length === 1 ? toolCall()?.id : undefined
              }
              tabindex={-1}
            >
              {item().blocks.length > 1 ? (
                <ToolGroup
                  calls={item().blocks.filter(
                    (block): block is ToolCall => block.type === "toolCall",
                  )}
                  tools={props.tools}
                  live={props.toolsRunning}
                  cards={props.cards}
                />
              ) : (
                <Switch>
                  <Match when={textBlock()}>
                    {(text) => (
                      <div class="prose">
                        <AnswerMarkdown
                          text={text().text}
                          streaming={props.streaming}
                        />
                      </div>
                    )}
                  </Match>
                  <Match when={thinkingBlock()}>
                    {(thinking) => (
                      <ThinkingBlock
                        text={thinking().thinking}
                        label={props.thinkingLabel}
                        active={
                          props.live &&
                          item().start === props.content.length - 1
                        }
                      />
                    )}
                  </Match>
                  <Match when={toolCall()}>
                    {(call) => (
                      <ToolBlock
                        call={call()}
                        state={props.tools[call().id]}
                        live={props.toolsRunning}
                        card={props.cards?.[call().id]}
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
export const Chat = function Chat(chatProps: { snapshot: ChatSnapshot }) {
  const chatSnapshot = createMemo(() => chatProps.snapshot);
  const translationDictionary = useTranslationDictionary();
  const records = createMemo(() => chatSnapshot().transcript.records);
  const running = createMemo(() => chatSnapshot().transcript.running);
  const revision = createMemo(
    () => chatSnapshot().transcript.history?.revision,
  );
  const liveToEntry = createMemo(() => chatSnapshot().transcript.liveToEntry);
  // Persistence replaces live IDs; keep the row owner so tool clocks survive.
  const liveIds = createMemo(
    () =>
      new Map(
        Object.entries(liveToEntry()).map(([liveId, entryId]) => [
          entryId,
          liveId,
        ]),
      ),
  );
  const dividers = createMemo(() => modelDividers(records()));
  const scheduled = createMemo(() => scheduledUsers(records()));
  const retried = createMemo(() => retriedAttempts(records()));
  const hasConversation = createMemo(
    () =>
      !!chatSnapshot().transcript.history?.before ||
      records().some(isVisibleRecord),
  );
  const observedRun = createMemo<boolean>(
    (previous) => !!previous || running(),
  );
  // A paired PC's chat: rendered here, but run, edited and paged on that host.
  const remote = untrack(
    () => useStore.getState().remoteChats[chatSnapshot().info.id],
  );
  const remoteView = useStore(
    (s) => s.remoteChats[chatSnapshot().info.id]?.view,
  );
  // Remote chats are never local runtime previews, but grant no local actions either.
  const preview = createMemo(() => !remote && chatSnapshot().ready === false);
  const readOnly = createMemo(() => !!remote || preview());
  const opening = useStore(
    (s) =>
      s.opening &&
      s.openingAddress &&
      sameAddress(s.openingAddress, chatSnapshot().address),
  );
  const openMessage = useStore((s) =>
    readOnly() && opening() ? s.openMessage : undefined,
  );
  const rewind = useStore((s) => s.rewinds[chatSnapshot().info.id]);
  const cut = createMemo(() =>
    rewind()
      ? records().findIndex((record) => record.entryId === rewind().entryId)
      : -1,
  );
  const ja = useStore((s) => s.settings.language === "ja");
  const thread = {
    current: null,
  } as {
    current: HTMLElement | null;
  };
  const view = untrack(() =>
    threadView(chatSnapshot().address.hostId, chatSnapshot().info.id),
  );
  let prependScroll: ThreadAnchor | undefined;
  let retainedAnchor: ThreadAnchor | undefined;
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
      retainedAnchor?.record &&
      element.contains(retainedAnchor.record)
    ) {
      restoreThreadAnchor(element, retainedAnchor);
      view.top = element.scrollTop;
    } else {
      retainedAnchor = undefined;
    }
  };
  const followOptimistic = () => resizeContent(true);
  // A new branch must not inherit a pending/retained viewport anchor.
  createEffect(revision, () => {
    prependScroll = undefined;
    retainedAnchor = undefined;
  });
  onSettled(() => {
    const element = thread.current;
    if (!element) return;
    const release = () => {
      retainedAnchor = undefined;
    };
    // Do not fight native wheel/touch/keyboard/scrollbar movement after a prepend.
    const events = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    for (const event of events)
      element.addEventListener(event, release, { passive: true });
    return () => {
      for (const event of events) element.removeEventListener(event, release);
    };
  });
  const preparePrepend = () => {
    if (!thread.current || thread.current.querySelector("[data-virtual-turns]"))
      return;
    // A native wheel can move the viewport before its scroll event lands.
    if (!isThreadAtBottom(thread.current)) view.follow = false;
    // Keep the same reader across batches, including asynchronous Markdown
    // growth between them. User input clears this anchor above.
    prependScroll =
      retainedAnchor?.record && thread.current.contains(retainedAnchor.record)
        ? retainedAnchor
        : captureThreadAnchor(thread.current);
  };
  const paging = useHistoryPaging(
    () => chatSnapshot(),
    () => thread.current,
    preparePrepend,
  );
  const status = useStore(
    (s) => s.extensionStatuses[addressKey(chatSnapshot().address)],
  );
  const notices = useStore(
    (s) => s.extensionNotices[addressKey(chatSnapshot().address)],
  );
  const [openWork, setOpenWork] = createSignal(view.work);
  const sendTick = createExternal(sends.subscribe, sends.getTick);
  const pending = createMemo(() => {
    sendTick();
    const snapshot = chatSnapshot();
    return sends
      .optimistic(snapshot.address)
      .filter(
        (send) => !transcriptRequestIds(records()).has(send.key.requestId),
      );
  });
  const pendingRequestIds = createMemo(
    () => pending().map((send) => send.key.requestId),
    { equals: shallow },
  );
  const sendPhase = createMemo<{
    idleSends: ReadonlySet<string>;
    starting: boolean;
  }>((previous) => {
    const queued = pendingRequestIds(),
      known = previous?.idleSends ?? new Set<string>(),
      added = running() ? [] : queued.filter((id) => !known.has(id)),
      idleSends = added.length ? new Set([...known, ...added]) : known;
    return {
      idleSends,
      starting: queued.some((id) => idleSends.has(id)),
    };
  });
  const indexWork = untrack(() => createFinishedWorkIndex(isVisibleRecord));
  const work = createMemo(() =>
    indexWork(records(), running() && !sendPhase().starting, revision()),
  );
  const indexFooters = untrack(createResponseFooterIndex);
  const footers = createMemo(() =>
    indexFooters(records(), running(), revision()),
  );
  const jump = useStore((s) =>
    s.jump?.sessionId === chatSnapshot().info.id ? s.jump : undefined,
  );
  createEffect(
    createMemo(
      () => ({
        request: jump(),
        readOnly: readOnly(),
        transcript: chatSnapshot().transcript,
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
          s.jump?.nonce === request.nonce ? { jump: undefined } : {},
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
        showNotice({ message: state.missing, level: "info" });
        return;
      }
      const range = state.ranges.get(index);
      if (range && !state.opened[range.key] && index !== range.final) {
        const key = range.key;
        setOpenWork((open) => (view.work = { ...open, [key]: true }));
        return;
      }
      const id = transcript.records[index].id;
      retainedAnchor = undefined;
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
  onSettled(() => {
    const element = thread.current;
    if (
      element &&
      !view.follow &&
      !element.querySelector("[data-virtual-turns]")
    )
      element.scrollTop = view.top;
  });
  createEffect(
    createMemo(
      () => [chatSnapshot().transcript, notices(), paging.hiddenRecords],
      {
        equals: shallow,
      },
    ),
    () => {
      const element = thread.current;
      if (!element || element.querySelector("[data-virtual-turns]")) return;
      if (prependScroll) {
        if (view.follow) element.scrollTop = element.scrollHeight;
        else restoreThreadAnchor(element, prependScroll);
        retainedAnchor = view.follow ? undefined : prependScroll;
        view.top = element.scrollTop;
        prependScroll = undefined;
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
    item: ChatItem;
    toggle: boolean;
  };
  const rows = createMemo(() => {
    const transcript = chatSnapshot().transcript,
      boundary = cut();
    const items = interleaveExtensionNotices(
      boundary >= 0
        ? { ...transcript, records: transcript.records.slice(0, boundary) }
        : transcript,
      notices() ?? [],
    );
    const ranges = work(),
      opened = openWork(),
      ids = liveIds(),
      hidden = paging.hiddenRecords;
    const renderedWork = new Set<string>(),
      result = new Map<string, TurnRow>();
    for (const item of items) {
      if ("notice" in item) {
        result.set(item.notice.id, {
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
      result.set(ids.get(record.id) ?? record.id, {
        item,
        toggle,
      });
    }
    return result;
  });
  const rowKeys = createMemo(() => [...rows().keys()], {
    equals: shallow,
  });
  const target = createMemo(() => {
    const request = jump();
    if (!request) return undefined;
    const id = chatSnapshot().transcript.records.find(
      (record) => record.entryId === request.entryId,
    )?.id;
    return id ? (liveIds().get(id) ?? id) : undefined;
  });
  function Turn(props: { row?: TurnRow }) {
    // The virtual window is measured separately. Keep this key's last row until
    // its owner unmounts rather than passing an expired lookup to RecordTurn.
    let last: TurnRow | undefined;
    const row = createMemo(() => (last = props.row ?? last));
    const notice = createMemo(() => {
      const item = row()?.item;
      return item && "notice" in item ? item.notice : undefined;
    });
    const record = createMemo(() => {
      const item = row()?.item;
      return item && "record" in item ? item : undefined;
    });
    return (
      <>
        <Show when={notice()}>
          {(notice) => <ExtensionNoticeLine notice={notice()} />}
        </Show>
        <Show when={record()}>
          {(item) => (
            <RecordTurn item={item()} toggle={row()?.toggle ?? false} />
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
                (open) => (view.work = { ...open, [key]: !open[key] }),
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
                chatSnapshot().transcript.running &&
                props.item.index ===
                  chatSnapshot().transcript.records.length - 1,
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
                                    chatSnapshot().transcript.current ===
                                      record().id &&
                                    !assistant().errorMessage
                                  }
                                  thinkingLabel={
                                    status()?.hiddenThinkingLabel ??
                                    translationDictionary().Thinking
                                  }
                                  tools={
                                    hasTools()
                                      ? chatSnapshot().transcript.tools
                                      : noTools
                                  }
                                  toolsRunning={
                                    hasTools() &&
                                    chatSnapshot().transcript.running
                                  }
                                  cards={
                                    hasTools()
                                      ? chatSnapshot().sessionUI?.toolCards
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
                                      chatSnapshot().retry?.attempt ===
                                        retried().get(record().id) &&
                                      record().id ===
                                        [...retried().keys()].at(-1)
                                        ? chatSnapshot().retry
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
                            sessionId={chatSnapshot().info.id}
                            entryId={record().entryId}
                            disabled={readOnly() || !chatSnapshot().model}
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
                          sessionId={chatSnapshot().info.id}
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
    <MarkdownCwd value={() => (remote ? undefined : chatSnapshot().info.cwd)}>
      <MarkdownImageOrigin
        value={() => {
          const view = remoteView();
          return remote && view ? { host: remote.host, view } : undefined;
        }}
      >
        <McpAppScope address={chatSnapshot().address}>
          <SessionUIContext value={() => chatSnapshot().sessionUI}>
            <ChatLayout
              threadRef={thread}
              onContentResize={resizeContent}
              onScroll={({ currentTarget }) => {
                view.follow = isThreadAtBottom(currentTarget);
                if (view.follow) retainedAnchor = undefined;
                view.top = currentTarget.scrollTop;
              }}
              onJumpToBottom={() => {
                retainedAnchor = undefined;
                view.follow = true;
              }}
              rail={
                !readOnly() && (
                  <TurnRail
                    sessionId={chatSnapshot().info.id}
                    records={chatSnapshot().transcript.records}
                    earlierTurns={chatSnapshot().transcript.earlierTurns}
                    thread={thread}
                  />
                )
              }
              composer={
                remote ? (
                  <RemoteComposer
                    sessionId={chatSnapshot().info.id}
                    chat={remote}
                  />
                ) : preview() ? (
                  <OpeningComposer preview={chatSnapshot()} />
                ) : (
                  <Composer snapshot={chatSnapshot()} annotationRoot={thread} />
                )
              }
            >
              <div ref={paging.edge} class="history-edge" aria-hidden="true" />
              {readOnly() && opening() && openMessage() && (
                <p class="muted" role="status">
                  {openMessage()}
                </p>
              )}
              {!hasConversation() &&
                (remote ? (
                  <ChatEmpty
                    remoteProject={remote.projectName}
                    remotePath={chatSnapshot().info.cwd}
                    remoteHost={remote.host}
                  />
                ) : (
                  <ChatEmpty cwd={chatSnapshot().info.cwd} />
                ))}
              {typeof __VIRTUAL_TURNS__ !== "undefined" && __VIRTUAL_TURNS__ ? (
                <VirtualTurns
                  follow={view}
                  thread={thread}
                  keys={rowKeys()}
                  inlineLimit={40}
                  renderRow={(props) => <Turn row={rows().get(props.rowKey)} />}
                  target={target()}
                />
              ) : (
                <For each={rowKeys()}>
                  {(key) => <Turn row={rows().get(key)} />}
                </For>
              )}
              <Show when={cut() >= 0 ? rewind() : undefined}>
                {(rewind) => (
                  <div class="response-turn">
                    <article class="message user">
                      <UserMessage
                        message={rewind().user}
                        sessionId={chatSnapshot().info.id}
                        disabled
                      />
                    </article>
                  </div>
                )}
              </Show>
              {preview() && <OpeningMessages />}
              <OptimisticMessages
                snapshot={chatSnapshot()}
                onChange={followOptimistic}
              />
              {chatProps.snapshot.failure &&
                !chatSnapshot().transcript.records.some(
                  (record) =>
                    record.kind === "message" &&
                    record.message.role === "assistant" &&
                    record.message.stopReason === "error" &&
                    (record.message.errorMessage ?? "Model request failed") ===
                      chatProps.snapshot.failure,
                ) && <ResponseError message={chatProps.snapshot.failure} />}
              {preview() && !opening() && chatSnapshot().failure && (
                <button
                  type="button"
                  onClick={() =>
                    void openChat(
                      chatSnapshot().info.cwd,
                      chatSnapshot().info.id,
                    ).catch(showError)
                  }
                >
                  {ja()
                    ? "実行環境の準備を再試行"
                    : "Retry runtime initialization"}
                </button>
              )}
              <span role="status" class="sr-only">
                {observedRun() &&
                  !chatSnapshot().transcript.running &&
                  !chatSnapshot().failure &&
                  (chatSnapshot().aborted
                    ? translationDictionary().Stopped
                    : translationDictionary().responseComplete)}
              </span>
              <Show when={chatSnapshot().transcript.compaction}>
                {(compaction) => (
                  <Compaction active reason={compaction().reason} />
                )}
              </Show>
              {chatSnapshot().transcript.running &&
                !chatSnapshot().transcript.compaction && (
                  <RunningIndicator
                    turnKey={runningTurnKey(chatSnapshot())}
                    symbol={status()?.workingSymbol}
                    message={status()?.workingMessage}
                  />
                )}
            </ChatLayout>
          </SessionUIContext>
        </McpAppScope>
      </MarkdownImageOrigin>
    </MarkdownCwd>
  );
};
