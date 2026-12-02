import {
  type Accessor,
  createContext,
  createMemo,
  createSignal,
  For,
  Show,
  useContext,
} from "solid-js";
import { composerAction } from "../shared/keymap";
import type { PairingHost } from "../shared/pairing";
import { editFoldedText } from "../shared/paste";
import type { RemoteProject } from "../shared/remote-workspace";
import type { ModelSelection, Snapshot } from "../shared/rpc-schema";
import type { DraftContent, PromptDelivery } from "../shared/runtime-contract";
import { ChatEmpty, ChatLayout } from "./ChatLayout";
import { ComposerAttachments } from "./ComposerAttachments";
import { ComposerEditor, insertEditorNewline } from "./ComposerEditor";
import { ComposerFrame } from "./ComposerFrame";
import { ComposerSubmit } from "./ComposerSubmit";
import { ContextIndicator } from "./ContextIndicator";
import { addressKey } from "./chat-snapshot";
import { attachmentReads, clipboardFiles } from "./composer-attachments";
import { composerHistory } from "./composer-input-history";
import { drafts, emptyContent } from "./draft-store";
import { createExternal } from "./external-state";
import { useTranslationDictionary } from "./i18n";
import { MessageQueue, usePendingArrival } from "./MessageQueue";
import { ModelPicker } from "./ModelPicker";
import { NewChatTarget } from "./NewChatTarget";
import { navigationRevision } from "./navigation";
import {
  editOpeningSend,
  openingDraftKey,
  openingSends,
  queueOpeningSelection,
  queueOpeningSend,
  reorderOpeningSends,
  restoreOpeningSends,
  steerOpeningSend,
  withdrawOpeningSend,
} from "./opening-sends";
import { PendingUserMessage } from "./PendingUserMessage";
import { ComposerForm } from "./patterns/ComposerForm";
import {
  acceptRemoteSend,
  refreshRemoteSidebar,
  remote,
  remoteDraftKey,
  saveRemoteDraft,
  showRemoteChat,
} from "./remote-workspace";
import { openChat, rpc, startOpeningChat } from "./rpc";
import { type OpeningTarget, showError, useStore } from "./store";
import { findRemoteProject } from "./ui-selectors";
import "./composer.css";

const OpeningId = createContext<Accessor<string | undefined>>(() => undefined);
const noContent = emptyContent();
function useOpeningTarget(
  id: Accessor<string | undefined> = useContext(OpeningId),
): Accessor<OpeningTarget | undefined> {
  return useStore((state) => {
    const current = id();
    return current ? state.pendingOpens[current] : state.openingTarget;
  });
}
export function OpeningComposer(props: { preview?: Snapshot }) {
  const translationDictionary = useTranslationDictionary(),
    keybindings = useStore((s) => s.settings.keybindings);
  const textareaRef = { current: null as HTMLTextAreaElement | null };
  const paneOpenId = useContext(OpeningId);
  const currentOpenId = () => paneOpenId() ?? useStore.getState().openId;
  const openId = useStore((s) => paneOpenId() ?? s.openId);
  const deferred = useStore((s) => {
    const id = openId();
    return !!(id && s.pendingOpens[id]?.deferred);
  });
  const target = useOpeningTarget(paneOpenId);
  let remoteLock = false;
  const [remoteSending, setRemoteSending] = createSignal(false);
  const stored = useStore((s) => {
    const value = target();
    return value?.id ? s.snapshots[value.id] : undefined;
  });
  const snapshot = createMemo(() => props.preview ?? stored());
  const selectModel = (selection: ModelSelection) => {
    if (!currentOpenId() && props.preview)
      void openChat(props.preview.info.cwd, props.preview.info.id);
    const id = currentOpenId();
    if (id) queueOpeningSelection(id, selection);
  };
  const draftKey = createMemo(() => {
    const value = target();
    return value ? openingDraftKey(value) : undefined;
  });
  const newText = useStore((s) => {
    const key = draftKey();
    return key === undefined ? "" : (s.newChatDrafts[key] ?? "");
  });
  const owner = createMemo(() => snapshot()?.address ?? draftKey());
  const content = createExternal(drafts.subscribe, () => {
    const value = owner();
    return value === undefined ? noContent : drafts.read(value).content;
  });
  const loads = createExternal(attachmentReads.subscribe, () => {
    const value = owner();
    return value === undefined ? [] : attachmentReads.read(value);
  });
  const queued = createMemo(() => openingSends(target()).length > 0);
  const text = createMemo(() =>
    [content().text, newText()].filter(Boolean).join("\n"),
  );
  const hasContent = createMemo(
    () =>
      !!text().trim() ||
      content().images.length > 0 ||
      !!content().files?.length ||
      loads().length > 0,
  );
  function changeText(value: string, pastes?: DraftContent["pastes"]) {
    const currentSnapshot = snapshot(),
      currentTarget = target(),
      previousText = text();
    if (currentSnapshot)
      drafts.edit(
        currentSnapshot.address,
        (content) => ({
          ...content,
          ...(pastes === undefined
            ? editFoldedText(previousText, value, content.pastes)
            : { text: value, pastes }),
        }),
        true,
      );
    if (currentTarget) {
      const key = openingDraftKey(currentTarget);
      useStore.setState((s) => ({
        newChatDrafts: {
          ...s.newChatDrafts,
          [key]: currentSnapshot ? "" : value,
        },
      }));
    }
  }
  function editAttachments(change: (content: DraftContent) => DraftContent) {
    const current = owner();
    if (current !== undefined) drafts.edit(current, change, true);
  }
  function attach(dropped: File[]) {
    const current = owner();
    if (current !== undefined)
      attachmentReads.startFiles(current, dropped, (name, data) =>
        rpc.request.storeAttachment({ name, data }),
      );
  }
  function send(delivery: PromptDelivery = "steer") {
    const currentOwner = owner(),
      sentText = text();
    if (currentOwner === undefined || remoteLock) return;
    const current = drafts.read(currentOwner).content,
      pending = attachmentReads.pending(currentOwner);
    if (
      !sentText.trim() &&
      !current.images.length &&
      !current.files?.length &&
      !pending
    )
      return;
    if (!currentOpenId() && props.preview)
      void openChat(props.preview.info.cwd, props.preview.info.id);
    const state = useStore.getState(),
      id = currentOpenId(),
      opening = id && state.pendingOpens[id];
    if (!id || !opening) return;
    if (opening.remote) {
      if (
        current.images.length ||
        current.files?.length ||
        pending ||
        sentText.length > 16000 ||
        /^[!/]/.test(sentText.trimStart())
      )
        return showError(translationDictionary().chatTargetRemoteText);
      const host = state.remoteHosts.find(
        (pc) => pc.id === opening.remote?.host,
      );
      const project = findRemoteProject(
        state,
        opening.remote.host,
        opening.remote.project,
      );
      if (!host || host.online === false || !project)
        return showError(translationDictionary().chatTargetUnavailable);
      void sendRemote(id, host, project);
      return;
    }
    queueOpeningSend(
      id,
      { ...current, text: sentText },
      delivery,
      attachmentReads.claim(currentOwner),
    );
    drafts.edit(currentOwner, emptyContent, true);
    useStore.setState((s) => ({
      newChatDrafts: { ...s.newChatDrafts, [openingDraftKey(opening)]: "" },
    }));
    void startOpeningChat(id);
  }
  async function sendRemote(
    openId: string,
    host: PairingHost,
    project: RemoteProject,
  ) {
    const sentText = text(),
      sentTarget = target(),
      sentDraftKey = sentTarget ? openingDraftKey(sentTarget) : undefined;
    const revision = navigationRevision,
      { activePane } = useStore.getState(),
      scoped = paneOpenId();
    const stillHere = () => {
      const s = useStore.getState();
      return (
        revision === navigationRevision &&
        s.page === "chat" &&
        s.activePane === activePane &&
        (scoped ? s.panes[activePane]?.openId : s.openId) === openId
      );
    };
    remoteLock = true;
    setRemoteSending(true);
    try {
      // Chats are listed under sidebar projects, so a project chosen from the PC's full list is pinned first.
      if (!host.projects?.some((p) => p.id === project.id)) {
        await rpc.request.remoteProjectsSave({
          id: host.id,
          projects: [...(host.projects ?? []), project],
        });
        refreshRemoteSidebar();
      }
      const created = await remote(host.id, {
        op: "new",
        project: project.id,
      });
      if (!stillHere()) return;
      const { view, chat } = created;
      const key = remoteDraftKey(host.id, chat),
        id = crypto.randomUUID();
      saveRemoteDraft(key, sentText, { view, id });
      if (sentDraftKey !== undefined)
        useStore.setState((s) =>
          s.newChatDrafts[sentDraftKey] === sentText
            ? { newChatDrafts: { ...s.newChatDrafts, [sentDraftKey]: "" } }
            : s,
        );
      const firstSend = remote(host.id, {
        op: "send",
        view,
        id,
        text: sentText,
      })
        .then(() => {
          acceptRemoteSend(key, id);
          return true;
        })
        .catch((error) => {
          showError(error);
          return false;
        });
      const sessionId = showRemoteChat(
        {
          chat,
          view,
          host: host.id,
          hostName: host.name,
          project: project.id,
          projectName: project.name,
          firstSend,
        },
        created.snapshot,
      );
      void firstSend.then(() => {
        window.dispatchEvent(new Event("remote-chat-created"));
        useStore.setState((s) => {
          const entry = s.remoteChats[sessionId];
          return entry?.firstSend === firstSend
            ? {
                remoteChats: {
                  ...s.remoteChats,
                  [sessionId]: { ...entry, firstSend: undefined },
                },
              }
            : s;
        });
      });
    } catch (error) {
      showError(error);
    } finally {
      remoteLock = false;
      setRemoteSending(false);
    }
  }
  const viewKey = createMemo(() => {
    const currentSnapshot = snapshot(),
      currentTarget = target();
    return currentSnapshot
      ? addressKey(currentSnapshot.address)
      : currentTarget?.id
        ? `opening:${currentTarget.id}`
        : `new:${currentTarget?.draftId ?? currentTarget?.cwd}`;
  });
  return (
    <ComposerFrame
      onFiles={!target()?.remote && owner() !== undefined ? attach : undefined}
    >
      <Show when={deferred() ? openId() : undefined}>
        {(id) => <NewChatTarget openId={id()} busy={remoteSending()} />}
      </Show>
      <MessageQueue
        items={openingSends(target()).filter(
          (send) => send.delivery === "followUp",
        )}
        onDelete={(id) => {
          const openId = currentOpenId();
          if (openId) withdrawOpeningSend(openId, id);
        }}
        onMove={(ids) => {
          const openId = currentOpenId();
          if (openId) reorderOpeningSends(openId, ids);
        }}
        onSteer={(id) => {
          const openId = currentOpenId();
          if (openId) steerOpeningSend(openId, id);
          textareaRef.current?.focus();
        }}
        onEdit={(id) => {
          const openId = currentOpenId();
          if (openId) editOpeningSend(openId, id);
          textareaRef.current?.focus();
        }}
      />
      <ComposerForm
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        toolbar={
          <>
            {(!target()?.draftId || queued()) && (
              <span class="sr-only" role="status">
                {translationDictionary()["Opening chat…"]}
              </span>
            )}
            <div class="composer-pickers">
              {!target()?.remote && (
                <>
                  <ContextIndicator usage={snapshot()?.contextUsage} />
                  <ModelPicker
                    selection={target()?.selection ?? snapshot()}
                    onSelect={selectModel}
                  />
                </>
              )}
            </div>
          </>
        }
        submit={
          <ComposerSubmit
            busy={false}
            waiting={queued() || remoteSending()}
            hasContent={hasContent()}
            disabled={!hasContent()}
            onStop={() => {
              const id = currentOpenId();
              if (id) restoreOpeningSends(id);
            }}
          />
        }
      >
        {(content().images.length > 0 ||
          content().files?.length ||
          loads().some((load) => load.preview)) && (
          <div class="composer-attachments">
            <ComposerAttachments
              images={content().images}
              files={content().files}
              loads={loads()}
              onRemoveImage={(id) =>
                editAttachments((content) => ({
                  ...content,
                  images: content.images.filter((item) => item.id !== id),
                }))
              }
              onRemoveFile={(id) =>
                editAttachments((content) => ({
                  ...content,
                  files: content.files?.filter((item) => item.id !== id),
                }))
              }
            />
          </div>
        )}
        <ComposerEditor
          viewKey={viewKey()}
          inputRef={textareaRef}
          aria-label={translationDictionary().Message}
          placeholder={
            translationDictionary()["Ask anything, or describe what to build…"]
          }
          value={text()}
          readonly={remoteSending()}
          pastes={snapshot() ? content().pastes : undefined}
          onRestore={(edit) => {
            if (!remoteLock) changeText(edit.text, edit.pastes);
          }}
          messageHistory={() => {
            const value = snapshot();
            return value ? composerHistory(value.transcript.records) : [];
          }}
          onInput={(event) => changeText(event.currentTarget.value)}
          onPaste={(event) => {
            if (remoteLock) {
              event.preventDefault();
              return;
            }
            const clipboard = event.clipboardData;
            if (!clipboard) return;
            const pasted = clipboardFiles(clipboard);
            if (target()?.remote) {
              if (pasted.length) {
                event.preventDefault();
                showError(translationDictionary().chatTargetRemoteText);
              }
              return;
            }
            const currentOwner = owner();
            if (currentOwner === undefined) return;
            if (pasted.length) {
              event.preventDefault();
              attach(pasted);
              return;
            }
            if (
              !clipboard.getData("text/plain") &&
              !clipboard.getData("text/html")
            ) {
              event.preventDefault();
              attachmentReads.startClipboard(currentOwner, () =>
                rpc.request.readClipboardImage({}),
              );
            }
          }}
          onKeyDown={(event) => {
            if (remoteLock || event.isComposing || event.keyCode === 229)
              return;
            const action = composerAction(event, keybindings());
            if (!action) return;
            event.preventDefault();
            if (action === "composer.newline")
              insertEditorNewline(event.currentTarget, changeText);
            else if (!event.repeat)
              send(
                action === "composer.queue" && snapshot()?.transcript.running
                  ? "followUp"
                  : "steer",
              );
          }}
        />
      </ComposerForm>
    </ComposerFrame>
  );
}
export function OpeningMessages() {
  const target = useOpeningTarget(),
    entries = createMemo(() =>
      openingSends(target()).filter((send) => send.delivery !== "followUp"),
    );
  const arrival = usePendingArrival(entries);
  return (
    <For each={entries()} keyed={(send) => send.id}>
      {(send) => (
        <PendingUserMessage
          arrivalRef={arrival(send().id, send().content)}
          sessionId="opening"
          timestamp={send().timestamp}
          content={send().content}
        />
      )}
    </For>
  );
}
export function ChatOpening(props: { openId?: string }) {
  return (
    <OpeningId value={() => props.openId}>
      <OpeningView />
    </OpeningId>
  );
}
function OpeningView() {
  const id = useContext(OpeningId),
    target = useOpeningTarget(id);
  const message = useStore((s) => {
    const current = id();
    return current ? s.pendingOpens[current]?.message : s.openMessage;
  });
  const deferred = useStore((s) => {
    const current = id() ?? s.openId;
    return current ? s.pendingOpens[current]?.deferred : false;
  });
  const remoteProject = useStore((s) => {
    const current = target();
    return current?.remote
      ? findRemoteProject(s, current.remote.host, current.remote.project)
      : undefined;
  });
  return (
    <ChatLayout loading={!deferred()} composer={<OpeningComposer />}>
      {message() && (
        <p class="muted" role="status">
          {message()}
        </p>
      )}
      {!target()?.id && (
        <ChatEmpty
          cwd={target()?.cwd}
          remoteProject={
            target()?.remote ? (remoteProject()?.name ?? "") : undefined
          }
          remotePath={remoteProject()?.path}
          remoteHost={target()?.remote?.host}
        />
      )}
      <OpeningMessages />
    </ChatLayout>
  );
}
