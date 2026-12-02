import BookOpen from "@lucide/solid/icons/book-open";
import ClipboardPaste from "@lucide/solid/icons/clipboard-paste";
import FileText from "@lucide/solid/icons/file-text";
import Folder from "@lucide/solid/icons/folder";
import Puzzle from "@lucide/solid/icons/puzzle";
import SquareSlash from "@lucide/solid/icons/square-slash";
import X from "@lucide/solid/icons/x";
import type { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onSettled,
  Show,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { composerAction } from "../shared/keymap";
import { filterModels } from "../shared/models";
import {
  editFoldedText,
  makeMarker,
  shouldCollapse,
  unfoldPastes,
} from "../shared/paste";
import type { SlashCommand, Snapshot } from "../shared/rpc-schema";
import {
  type PromptDelivery,
  RESUME_REQUEST_PREFIX,
} from "../shared/runtime-contract";
import { AnnotationDrafts } from "./AnnotationCards";
import { AnnotationPopover } from "./AnnotationPopover";
import { AskUserPanel } from "./AskUserPanel";
import { rememberAnnotationRange } from "./annotation-highlights";
import { ComposerAttachments } from "./ComposerAttachments";
import { ComposerEditor, insertEditorNewline } from "./ComposerEditor";
import { ComposerFrame } from "./ComposerFrame";
import { ComposerSubmit } from "./ComposerSubmit";
import { ComposerTrayScope, ComposerTraySlot } from "./ComposerTray";
import { ContextIndicator } from "./ContextIndicator";
import { addressKey } from "./chat-snapshot";
import { attachmentReads, clipboardFiles } from "./composer-attachments";
import { composerHistory } from "./composer-input-history";
import { createDraftMirror } from "./draft-mirror";
import { drafts, emptyContent, expandedDraft } from "./draft-store";
import { attributeValue } from "./element-attributes";
import { createExternal } from "./external-state";
import { useTranslationDictionary } from "./i18n";
import { MessageQueue } from "./MessageQueue";
import { ModelPicker } from "./ModelPicker";
import { applyMention, mentionContext } from "./mention-completion";
import { createModelPickerSelector } from "./model-picker-view";
import { ComposerForm } from "./patterns/ComposerForm";
import { FileIcon } from "./primitives/FileIcon";
import { ensureSessionRuntime, rpc, sends } from "./rpc";
import { SessionIndicators } from "./SessionIndicators";
import { SessionPanel } from "./SessionPanel";
import { isSendAdmitted } from "./send-controller";
import { interruptedSession } from "./session-status";
import {
  applySlashCompletion,
  compactCommand,
  extensionCommand,
  matchesSlashCommand,
  type SlashArgument,
  slashContext,
} from "./slash-completion";
import { showError, showSessionReadError, useStore } from "./store";
import { transcriptRequestIds } from "./transcript-requests";
import { whileCurrent } from "./while-current";
import "./composer.css";
const categoryIcons = {
  builtin: SquareSlash,
  extension: Puzzle,
  skill: BookOpen,
  prompt: FileText,
};
async function reloadAdapters() {
  const result = await rpc.request.reloadAdapterConfig();
  if (result.state === "failed")
    throw new Error(
      "Config reload failed; previous configuration is still active.",
    );
}
export function Composer(props: {
  snapshot: Snapshot;
  annotationRoot?: {
    current: HTMLElement | null;
  };
  /** A tray resting on the composer, e.g. where a new chat runs. */
  above?: JSX.Element;
}) {
  const cwd = createMemo(() => props.snapshot.info.cwd);
  const snapshotMemo = createMemo(() => props.snapshot);
  const translationDictionary = useTranslationDictionary();
  const selectPicker = createModelPickerSelector();
  const pickerSnapshot = createMemo(() => selectPicker(snapshotMemo()));
  const key = createMemo(() => addressKey(snapshotMemo().address));
  const editorOwner = createMemo(() => ({ key: key() }));
  let disposed = false;
  onSettled(() => () => {
    disposed = true;
  });
  const keybindings = useStore((s) => s.settings.keybindings);
  const availableModels = useStore((s) => s.bootstrap.models);
  const disabledModels = useStore((s) => s.bootstrap.disabledModels);
  const catalog = createMemo(
    () => snapshotMemo().modelCatalog ?? availableModels(),
  );
  const models = createMemo(() => filterModels(catalog(), disabledModels()));
  const slashAddress = createMemo(
    () => ({
      hostId: snapshotMemo().address.hostId,
      sessionId: snapshotMemo().address.sessionId,
      epoch: snapshotMemo().address.epoch,
    }),
    { equals: shallow },
  );
  const canSend = createMemo(() => models().length > 0);
  const draft = createExternal(drafts.subscribe, () =>
    drafts.read(slashAddress()),
  );
  const sendTick = createExternal(sends.subscribe, sends.getTick);
  const sendState = createMemo(
    () => {
      sendTick();
      return sends.read(slashAddress());
    },
    { equals: false },
  );
  const loads = createExternal(attachmentReads.subscribe, () =>
    attachmentReads.read(slashAddress()),
  );
  const loading = createMemo(() => loads().length > 0);
  const content = createMemo(() => draft().content);
  const files = createMemo(() => content().files ?? []);
  const annotations = createMemo(() => content().annotations ?? []);
  const shownPastes = createMemo(() =>
    content().pastes.filter((paste) => content().text.includes(paste.marker)),
  );
  const [stopping, setStopping] = createSignal<string>();
  function stop() {
    const owner = key(),
      address = slashAddress();
    if (stopping() === owner) return;
    setStopping(owner);
    void sends
      .stop(address, () => rpc.request.abort(address))
      .catch(showError)
      .finally(() => {
        setStopping((current) => (current === owner ? undefined : current));
      });
  }
  let nextPaste = 1;
  const expanded = createMemo(() => expandedDraft(content()));
  const admitted = createMemo(() => isSendAdmitted(sendState()));
  // Queued steering is already accepted; do not wait for it to enter history.
  const waiting = createMemo(() => {
    sendTick();
    return (
      (!admitted() &&
        (sendState()?.state === "sending" ||
          sendState()?.state === "checking")) ||
      sends
        .optimistic(slashAddress())
        .some(
          (send) =>
            send.state !== "unknown" &&
            !isSendAdmitted(send) &&
            send.disposition !== "queued" &&
            !transcriptRequestIds(snapshotMemo().transcript.records).has(
              send.key.requestId,
            ),
        )
    );
  });
  const hasContent = createMemo(
    () => !!expanded() || content().images.length > 0 || loading(),
  );
  const resumable = createMemo(
    () =>
      !snapshotMemo().transcript.running &&
      !!interruptedSession(snapshotMemo()),
  );
  const textareaRef = {
    current: null,
  } as {
    current: HTMLTextAreaElement | null;
  };
  const listId = createUniqueId();
  const [commandState, setCommandState] = createSignal<{
    key: string;
    commands: SlashCommand[];
  }>({ key: "", commands: [] });
  const commands = createMemo(() =>
    commandState().key === key() ? commandState().commands : [],
  );
  const [selection, setSelection] = createSignal(() => ({
    key: key(),
    start: 0,
    end: 0,
  }));
  const [focused, setFocused] = createSignal(() => {
    key();
    return false;
  });
  const [composing, setComposing] = createSignal(() => {
    key();
    return false;
  });
  const [dismissed, setDismissed] = createSignal(() => {
    key();
    return false;
  });
  const [selected, setSelected] = createSignal(() => {
    key();
    return 0;
  });
  const [argumentState, setArgumentState] = createSignal<{
    owner: string;
    query: string;
    items: SlashArgument[];
  }>({ owner: "", query: "", items: [] });
  const context = createMemo(() =>
    selection().key === key() && focused() && !composing() && !dismissed()
      ? slashContext(content().text, selection().start, selection().end)
      : undefined,
  );
  const open = createMemo(() => !!context());
  const mention = createMemo(() =>
    !context() &&
    selection().key === key() &&
    focused() &&
    !composing() &&
    !dismissed()
      ? mentionContext(content().text, selection().start, selection().end)
      : undefined,
  );
  const mentionPrefix = createMemo(() => mention()?.prefix);
  const mentionQuery = createMemo(() =>
    mentionPrefix() === undefined ? "" : `${key()}\0${mentionPrefix()}`,
  );
  const [mentionState, setMentionState] = createSignal<{
    key: string;
    query: string;
    items: { path: string; directory: boolean }[];
  }>({ key: "", query: "", items: [] });
  createEffect(
    () =>
      [
        mentionQuery(),
        mentionPrefix(),
        snapshotMemo().info.cwd,
        key(),
      ] as const,
    ([currentQuery, searchPrefix, directory, owner]) =>
      searchPrefix === undefined
        ? undefined
        : whileCurrent(
            rpc.request.searchProjectPaths({
              cwd: directory,
              query: searchPrefix,
            }),
            (items) =>
              setMentionState({ key: owner, query: currentQuery, items }),
            (error) => {
              setMentionState({ key: owner, query: currentQuery, items: [] });
              showError(error);
            },
          ),
  );
  const mentionPending = createMemo(
    () => !!mention() && mentionState().query !== mentionQuery(),
  );
  createEffect(
    () => [key(), slashAddress(), open()] as const,
    ([owner, address, opened]) =>
      whileCurrent(
        opened
          ? ensureSessionRuntime(address).then(() =>
              rpc.request.listSlashCommands(address),
            )
          : rpc.request.listSlashCommands(address),
        (commands) => setCommandState({ key: owner, commands }),
        showSessionReadError,
      ),
  );
  const argumentContext = createMemo(() => {
    const value = context();
    return value?.kind === "argument" ? value : undefined;
  });
  const name = createMemo(() => argumentContext()?.name);
  const prefix = createMemo(() => argumentContext()?.prefix);
  const query = createMemo(() =>
    name() === undefined ? "" : JSON.stringify([key(), name(), prefix()]),
  );
  const argumentOwner = createMemo(() =>
    name() === undefined ? "" : JSON.stringify([key(), name()]),
  );
  const hasExtension = createMemo(() =>
    commands().some((c) => c.name === name() && c.category === "extension"),
  );
  createEffect(
    () =>
      [
        query(),
        name(),
        prefix(),
        hasExtension(),
        slashAddress(),
        argumentOwner(),
      ] as const,
    ([currentQuery, currentName, currentPrefix, extension, address, owner]) =>
      currentName === undefined || currentPrefix === undefined || !extension
        ? undefined
        : whileCurrent(
            rpc.request.completeSlashArguments({
              ...address,
              name: currentName,
              argumentPrefix: currentPrefix,
            }),
            (items) => setArgumentState({ owner, query: currentQuery, items }),
            (error) => {
              setArgumentState({ owner, query: currentQuery, items: [] });
              showSessionReadError(error);
            },
          ),
  );
  const argumentsPending = createMemo(
    () => !!query() && hasExtension() && argumentState().query !== query(),
  );
  const options = createMemo<
    {
      label: string;
      value: string;
      description?: string;
      category?: SlashCommand["category"] | "file" | "folder";
    }[]
  >(() => {
    const current = context();
    if (mention())
      return mentionState().key === key()
        ? mentionState().items.map((item) => ({
            label: item.directory ? `${item.path}/` : item.path,
            value: item.path,
            category: item.directory ? "folder" : "file",
          }))
        : [];
    if (current?.kind === "command")
      return commands()
        .filter((c) => matchesSlashCommand(c, current.prefix))
        .map((c) => ({
          label: `/${c.name}`,
          value: `/${c.name}`,
          description: c.description,
          category: c.category,
        }));
    return query() &&
      hasExtension() &&
      argumentState().owner === argumentOwner()
      ? argumentState().items.map((item) => ({ ...item, category: undefined }))
      : [];
  });
  const optionsPending = createMemo(
    () => argumentsPending() || mentionPending(),
  );
  const active = createMemo(() =>
    optionsPending() ? -1 : Math.min(selected(), options().length - 1),
  );
  createEffect(active, (index) => {
    if (index >= 0)
      document
        .getElementById(`${listId}-${index}`)
        ?.scrollIntoView({ block: "nearest" });
  });
  const extensionSend = createMemo(
    () =>
      !content().images.length &&
      !files().length &&
      !annotations().length &&
      extensionCommand(expanded(), commands()),
  );
  function captureEditor(value = content().text) {
    return {
      owner: editorOwner(),
      address: slashAddress(),
      input: textareaRef.current,
      value,
    };
  }
  function isCurrentEditor(saved: ReturnType<typeof captureEditor>) {
    return (
      !disposed &&
      saved.owner === editorOwner() &&
      saved.input === textareaRef.current
    );
  }
  function restoreCaret(
    saved: ReturnType<typeof captureEditor>,
    cursor: number,
    focus = true,
    completing = false,
  ) {
    requestAnimationFrame(() => {
      const input = saved.input;
      if (
        !input?.isConnected ||
        !isCurrentEditor(saved) ||
        input.value !== saved.value
      )
        return;
      if (focus) input.focus();
      input.setSelectionRange(cursor, cursor);
      if (completing)
        setSelection({ key: saved.owner.key, start: cursor, end: cursor });
    });
  }
  function updateSelection(target: HTMLTextAreaElement) {
    // Native selectionchange and keyup can report the same caret.
    if (
      selection().key === key() &&
      selection().start === target.selectionStart &&
      selection().end === target.selectionEnd &&
      content().text === target.value
    )
      return;
    setSelection({
      key: key(),
      start: target.selectionStart,
      end: target.selectionEnd,
    });
    setDismissed(false);
    setSelected(0);
  }
  function acceptOption(index: number) {
    const currentMention = mention(),
      currentContext = context(),
      option = options()[index];
    if (!option) return;
    let completion: ReturnType<typeof applyMention>;
    let dismiss: boolean;
    if (currentMention) {
      if (mentionPending()) return;
      const directory = option.category === "folder";
      completion = applyMention(
        content().text,
        currentMention,
        option.value,
        directory,
      );
      dismiss = !directory;
    } else {
      if (!currentContext || argumentsPending()) return;
      completion = applySlashCompletion(
        content().text,
        currentContext,
        option.value,
      );
      dismiss = currentContext.kind === "argument";
    }
    const { text: next, cursor } = completion;
    drafts.edit(snapshotMemo().address, (content) => ({
      ...content,
      text: next,
    }));
    setSelection({
      key: key(),
      start: cursor,
      end: cursor,
    });
    setSelected(0);
    setDismissed(dismiss);
    restoreCaret(captureEditor(next), cursor, true, !!currentMention);
  }
  const mirror = createDraftMirror((params) => rpc.request.syncDraft(params));
  createEffect(slashAddress, (address) => () => {
    const latest = drafts.read(address);
    if (latest.dirty && !latest.retired)
      void drafts.flush(address, mirror, latest).catch(console.warn);
  });
  // Background mirror is not the command barrier: send still awaits the ordered CAS queue.
  createEffect(
    createMemo(() => [slashAddress(), draft()] as const, {
      equals: shallow,
    }),
    ([address, current]) => {
      if (!current.dirty || current.retired) return;
      let cancelled = false;
      let timer: ReturnType<typeof setTimeout>;
      const flush = (retry: boolean) => {
        void drafts.flush(address, mirror).catch((error) => {
          if (cancelled || !drafts.read(address).dirty) return;
          // Retry outside the send lane; the next flush picks up the latest edit.
          if (retry) timer = setTimeout(() => flush(false), 500);
          else showError(error);
        });
      };
      timer = setTimeout(() => flush(true), 120);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    },
  );
  function send(delivery: PromptDelivery = "steer") {
    const address = slashAddress(),
      text = expanded();
    const loading = attachmentReads.pending(address) > 0;
    const resume =
      resumable() && !expanded() && !content().images.length && !loading;
    if (
      (!hasContent() && !resume) ||
      (!canSend() && !extensionSend()) ||
      stopping() === key()
    )
      return;
    const compact =
      !extensionSend() &&
      !content().images.length &&
      !files().length &&
      !annotations().length &&
      !loading &&
      compactCommand(text);
    if (compact) {
      // Like pi's TUI: the command leaves the editor and is not a chat message.
      drafts.edit(address, () => emptyContent());
      runCompaction(compact.instructions, () =>
        drafts.edit(address, (content) =>
          content.text ? content : { ...content, text },
        ),
      );
      return;
    }
    if (resume) {
      // Use the normal durable send path: receipt recovery, Stop and ordering
      // remain identical to a typed message, without replaying the original request.
      const pending = sends.read(address)?.state;
      if (waiting() || pending === "sending" || pending === "checking") return;
      drafts.edit(address, () => ({
        ...emptyContent(),
        text: translationDictionary().resumePrompt,
      }));
    }
    // In-flight attachments move with this message; it is sent once they load.
    void sends
      .send(
        address,
        undefined,
        attachmentReads.claim(address)?.result,
        delivery,
        resume,
      )
      .catch(showError);
  }
  function runCompaction(instructions?: string, onError?: () => void) {
    const address = slashAddress();
    void ensureSessionRuntime(address)
      .then(() => rpc.request.compactSession({ ...address, instructions }))
      .catch((error) => {
        onError?.();
        showError(error);
      });
  }
  function attach(files: File[]) {
    attachmentReads.startFiles(snapshotMemo().address, files, (name, data) =>
      rpc.request.storeAttachment({ name, data }),
    );
  }
  const steering = createMemo(() => {
    sendTick();
    const snapshot = snapshotMemo();
    return sends
      .pendingSteering(slashAddress(), snapshot.transcript.running)
      .flatMap((send) =>
        send.content &&
        !send.key.requestId.startsWith(RESUME_REQUEST_PREFIX) &&
        !transcriptRequestIds(snapshot.transcript.records).has(
          send.key.requestId,
        )
          ? [
              {
                id: send.key.requestId,
                content: send.content,
                unconfirmed: send.state === "unknown",
              },
            ]
          : [],
      );
  });
  const queuedMessages = createMemo(() => {
    sendTick();
    return sends.queued(slashAddress()).flatMap((item) =>
      item.content
        ? [
            {
              id: item.key.requestId,
              content: item.content,
              locked: item.stage === "dispatched",
            },
          ]
        : [],
    );
  });
  return (
    <ComposerFrame onFiles={attach}>
      <AskUserPanel address={snapshotMemo().address} />
      {props.annotationRoot && (
        <AnnotationPopover
          selectionRoot={props.annotationRoot}
          onAdd={(annotation, range) => {
            const id = crypto.randomUUID();
            rememberAnnotationRange(id, range);
            drafts.edit(snapshotMemo().address, (content) => ({
              ...content,
              annotations: [
                ...(content.annotations ?? []),
                { id, ...annotation },
              ],
            }));
            textareaRef.current?.focus();
          }}
        />
      )}
      {props.above}
      <ComposerTrayScope>
        <MessageQueue
          steering={steering()}
          onCheck={(requestId) => {
            const address = slashAddress(),
              send = sends
                .pendingSteering(address, snapshotMemo().transcript.running)
                .find((item) => item.key.requestId === requestId);
            if (send) return sends.lookup(address, send.key);
          }}
          items={queuedMessages()}
          onMove={(ids) => sends.reorderQueued(slashAddress(), ids)}
          onSteer={async (requestId) => {
            const saved = captureEditor();
            if (
              !(await sends.steerQueued(saved.address, {
                ...saved.address,
                requestId,
              }))
            )
              showError(translationDictionary()["Already sending"]);
            if (isCurrentEditor(saved)) saved.input?.focus();
          }}
          onEdit={async (requestId) => {
            const saved = captureEditor();
            if (
              await sends.withdrawQueued(
                saved.address,
                { ...saved.address, requestId },
                true,
              )
            ) {
              if (isCurrentEditor(saved)) saved.input?.focus();
            } else showError(translationDictionary()["Already sending"]);
          }}
          onDelete={async (requestId) => {
            const saved = captureEditor();
            if (
              !(await sends.withdrawQueued(saved.address, {
                ...saved.address,
                requestId,
              }))
            )
              showError(translationDictionary()["Already sending"]);
            else if (
              !sends.queued(saved.address).length &&
              isCurrentEditor(saved)
            )
              saved.input?.focus();
          }}
        />
        <ComposerTraySlot />
        <ComposerForm
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
          toolbar={
            <>
              <div class="composer-session">
                <Show when={key()} keyed>
                  {(_boundary) => (
                    <SessionPanel
                      state={snapshotMemo().sessionUI}
                      configError={snapshotMemo().configError}
                      onAction={(request) =>
                        rpc.request.invokeSessionAction({
                          ...snapshotMemo().address,
                          ...request,
                        })
                      }
                      onActionError={showError}
                      onReload={reloadAdapters}
                    />
                  )}
                </Show>
                <SessionIndicators address={snapshotMemo().address} />
              </div>
              <div class="composer-pickers">
                <ContextIndicator
                  usage={snapshotMemo().contextUsage}
                  action={{
                    label: translationDictionary()["Compact context"],
                    run: () => runCompaction(),
                    disabled:
                      !canSend() || !!snapshotMemo().transcript.compaction,
                  }}
                />
                <ModelPicker snapshot={pickerSnapshot()} />
              </div>
            </>
          }
          submit={
            <ComposerSubmit
              busy={snapshotMemo().transcript.running || admitted()}
              waiting={waiting()}
              stopping={stopping() === key()}
              resumable={resumable()}
              hasContent={hasContent()}
              onStop={stop}
              disabled={
                (!hasContent() && !resumable()) ||
                (!canSend() && !extensionSend())
              }
            />
          }
        >
          <AnnotationDrafts
            annotations={annotations()}
            onRemove={(id) =>
              drafts.edit(snapshotMemo().address, (content) => ({
                ...content,
                annotations: content.annotations?.filter(
                  (item) => item.id !== id,
                ),
              }))
            }
          />
          {(content().images.length > 0 ||
            files().length > 0 ||
            shownPastes().length > 0 ||
            loads().some((load) => load.preview)) && (
            <div class="composer-attachments">
              <For each={shownPastes()} keyed={(paste) => paste.id}>
                {(paste) => {
                  const body = createMemo(() =>
                    paste().text.replace(/\r\n/g, "\n"),
                  );
                  return (
                    <div
                      class="composer-attachment file paste"
                      data-ui-surface="card"
                    >
                      <button
                        type="button"
                        class="composer-paste-expand"
                        aria-label={translationDictionary().editPastes}
                        onClick={() => {
                          drafts.edit(snapshotMemo().address, (content) => ({
                            ...content,
                            text: unfoldPastes(content.text, [paste()]),
                            pastes: content.pastes.filter(
                              (item) => item.id !== paste().id,
                            ),
                          }));
                          textareaRef.current?.focus();
                        }}
                      >
                        <ClipboardPaste size={24} aria-hidden="true" />
                        <span>
                          {translationDictionary().pasteSize(
                            body().split("\n").length,
                            body().length,
                          )}
                        </span>
                      </button>
                      <button
                        type="button"
                        class="composer-attachment-remove"
                        aria-label={translationDictionary().removePaste}
                        onClick={() =>
                          drafts.edit(snapshotMemo().address, (content) => ({
                            ...content,
                            text: content.text.split(paste().marker).join(""),
                            pastes: content.pastes.filter(
                              (item) => item.id !== paste().id,
                            ),
                          }))
                        }
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );
                }}
              </For>

              <ComposerAttachments
                images={content().images}
                files={files()}
                loads={loads()}
                onRemoveImage={(id) =>
                  drafts.edit(snapshotMemo().address, (content) => ({
                    ...content,
                    images: content.images.filter((item) => item.id !== id),
                  }))
                }
                onRemoveFile={(id) =>
                  drafts.edit(snapshotMemo().address, (content) => ({
                    ...content,
                    files: content.files?.filter((item) => item.id !== id),
                  }))
                }
              />
            </div>
          )}
          {options().length > 0 && (
            <div
              class="slash-options"
              id={listId}
              role="listbox"
              aria-label={
                mention()
                  ? translationDictionary().mentionSuggestions
                  : translationDictionary().slashSuggestions
              }
              aria-busy={attributeValue(optionsPending())}
            >
              <For
                each={options()}
                keyed={(option) =>
                  `${option.category ?? "argument"}-${option.value}-${option.label}`
                }
              >
                {(item, index) => (
                  // biome-ignore lint/a11y/useFocusableInteractive: Native tabindex is supplied; combobox focus remains in the editor.
                  <div
                    id={`${listId}-${index()}`}
                    role="option"
                    tabindex={-1}
                    aria-selected={attributeValue(index() === active())}
                    aria-disabled={attributeValue(optionsPending())}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        acceptOption(index());
                      }
                    }}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => acceptOption(index())}
                  >
                    {item().category &&
                      (() => {
                        const category = item().category;
                        if (!category) return null;
                        const Icon =
                          category === "folder"
                            ? Folder
                            : category === "file"
                              ? null
                              : categoryIcons[category];
                        return (
                          <span
                            role="img"
                            class="slash-category"
                            aria-label={translationDictionary()[category]}
                          >
                            {Icon ? (
                              <Icon size={14} aria-hidden="true" />
                            ) : (
                              <FileIcon name={item().value} size={14} />
                            )}
                          </span>
                        );
                      })()}
                    <span class="slash-name" aria-description={item().label}>
                      {item().label}
                    </span>
                    {item().description && (
                      <small
                        class="slash-description"
                        aria-description={item().description}
                      >
                        {item().description}
                      </small>
                    )}
                  </div>
                )}
              </For>
            </div>
          )}
          <ComposerEditor
            viewKey={key()}
            inputRef={textareaRef}
            aria-autocomplete="list"
            aria-controls={options().length ? listId : undefined}
            aria-activedescendant={
              active() >= 0 ? `${listId}-${active()}` : undefined
            }
            onFocus={(event) => {
              setFocused(true);
              updateSelection(event.currentTarget);
            }}
            onBlur={() => setFocused(false)}
            onCaretChange={(input) => {
              setFocused(true);
              updateSelection(input);
            }}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={(event) => {
              setComposing(false);
              updateSelection(event.currentTarget);
            }}
            aria-label={translationDictionary().Message}
            placeholder={
              snapshotMemo().transcript.running
                ? translationDictionary()["Send a follow-up…"]
                : translationDictionary()[
                    "Ask anything, or describe what to build…"
                  ]
            }
            value={content().text}
            pastes={content().pastes}
            onRestore={(edit) =>
              drafts.edit(snapshotMemo().address, (content) => ({
                ...content,
                ...edit,
              }))
            }
            messageHistory={() =>
              composerHistory(snapshotMemo().transcript.records)
            }
            onInput={(event) => {
              const target = event.currentTarget;
              updateSelection(target);
              drafts.edit(snapshotMemo().address, (content) => ({
                ...content,
                ...editFoldedText(content.text, target.value, content.pastes),
              }));
            }}
            onCopy={(event) => {
              const field = event.currentTarget;
              const selected = field.value.slice(
                field.selectionStart,
                field.selectionEnd,
              );
              const copied = unfoldPastes(selected, content().pastes);
              if (copied === selected || !event.clipboardData) return;
              event.clipboardData.setData("text/plain", copied);
              event.preventDefault();
            }}
            onPaste={(event) => {
              const clipboard = event.clipboardData;
              if (!clipboard) return;
              const files = clipboardFiles(clipboard);
              if (files.length) {
                event.preventDefault();
                void attach(files);
                return;
              }
              const pasted = clipboard
                .getData("text/plain")
                .replace(/\r\n/g, "\n");
              if (!pasted && !clipboard.getData("text/html")) {
                event.preventDefault();
                attachmentReads.startClipboard(snapshotMemo().address, () =>
                  rpc.request.readClipboardImage({}),
                );
                return;
              }
              if (!shouldCollapse(pasted)) return;
              let id = nextPaste++;
              while (
                content().text.includes(makeMarker(id, pasted)) ||
                content().pastes.some(
                  (paste) => paste.marker === makeMarker(id, pasted),
                )
              )
                id = nextPaste++;
              const marker = makeMarker(id, pasted);
              const textarea = event.currentTarget;
              const {
                selectionStart: start,
                selectionEnd: end,
                value,
              } = textarea;
              const next = editFoldedText(
                value,
                value.slice(0, start) + marker + value.slice(end),
                content().pastes,
              );
              if (next.pastes !== content().pastes) return;
              event.preventDefault();
              drafts.edit(snapshotMemo().address, (content) => ({
                ...content,
                text: next.text,
                pastes: [
                  ...content.pastes,
                  { id: crypto.randomUUID(), marker, text: pasted },
                ],
              }));
              restoreCaret(
                captureEditor(next.text),
                start + marker.length,
                false,
              );
            }}
            onKeyDown={(event) => {
              if (event.isComposing || event.keyCode === 229 || composing())
                return;
              if (
                options().length &&
                !event.shiftKey &&
                !event.ctrlKey &&
                !event.metaKey &&
                !event.altKey
              ) {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  if (!optionsPending())
                    setSelected(
                      (active() +
                        (event.key === "ArrowDown" ? 1 : -1) +
                        options().length) %
                        options().length,
                    );
                  return;
                }
                if (event.key === "Enter" || event.key === "Tab") {
                  event.preventDefault();
                  acceptOption(active());
                  return;
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  setDismissed(true);
                  return;
                }
              }
              if (
                event.key === "Escape" &&
                !event.shiftKey &&
                !event.ctrlKey &&
                !event.metaKey &&
                !event.altKey &&
                (snapshotMemo().transcript.running || waiting() || admitted())
              ) {
                event.preventDefault();
                stop();
                return;
              }
              const action = composerAction(event, keybindings());
              if (!action) return;
              event.preventDefault();
              if (action === "composer.newline") {
                insertEditorNewline(event.currentTarget, (value) =>
                  drafts.edit(snapshotMemo().address, (content) => ({
                    ...content,
                    ...editFoldedText(content.text, value, content.pastes),
                  })),
                );
              } else if (!event.repeat)
                send(
                  action === "composer.queue" &&
                    snapshotMemo().transcript.running
                    ? "followUp"
                    : "steer",
                );
            }}
          />
        </ComposerForm>
      </ComposerTrayScope>
    </ComposerFrame>
  );
}
