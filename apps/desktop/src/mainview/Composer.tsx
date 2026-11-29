import { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onSettled,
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
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { createExternal } from "./external-state";
import { useTranslationDictionary } from "./i18n";
import {
  BookOpen,
  ClipboardPaste,
  FileText,
  Folder,
  Puzzle,
  SquareSlash,
  X,
} from "./lucide";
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
export function Composer(_props: {
  snapshot: Snapshot;
  annotationRoot?: {
    current: HTMLElement | null;
  };
  /** A tray resting on the composer, e.g. where a new chat runs. */
  above?: JSX.Element;
}) {
  const translationDictionary = useTranslationDictionary();
  const selectPicker = createMemo(createModelPickerSelector);
  const pickerSnapshot = createMemo(() => selectPicker()(_props.snapshot));
  const _value2 = createMemo(() => _props.snapshot);
  const key = createMemo(() => addressKey(_value2().address));
  const editorOwner = createMemo(() => ({ key: key() }));
  let disposed = false;
  onSettled(() => () => {
    disposed = true;
  });
  const keybindings = useStore((s) => s.settings.keybindings);
  const _value = useStore((s) => s.bootstrap);
  const catalog = createMemo(
    () => _props.snapshot.modelCatalog ?? _value().models,
  );
  const models = createMemo(() =>
    filterModels(catalog(), _value().disabledModels),
  );
  const slashAddress = createMemo(
    () => ({
      hostId: _value2().address.hostId,
      sessionId: _value2().address.sessionId,
      epoch: _value2().address.epoch,
    }),
    { equals: shallow },
  );
  const canSend = createMemo(() => models().length > 0);
  const draft = createExternal(drafts.subscribe, () =>
    drafts.read(slashAddress()),
  );
  const sendState = createExternal(sends.subscribe, () =>
    sends.read(slashAddress()),
  );
  const loads = createExternal(attachmentReads.subscribe, () =>
    attachmentReads.read(slashAddress()),
  );
  const loading = createMemo(() => loads().length > 0);
  const _value3 = createMemo(() => draft().content);
  const files = createMemo(() => _value3().files ?? []);
  const annotations = createMemo(() => _value3().annotations ?? []);
  const shownPastes = createMemo(() =>
    _value3().pastes.filter((paste) => _value3().text.includes(paste.marker)),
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
  const nextPaste = {
    current: 1,
  };
  const expanded = createMemo(() => expandedDraft(draft().content));
  const sendTick = createExternal(sends.subscribe, sends.getTick);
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
            !transcriptRequestIds(_value2().transcript.records).has(
              send.key.requestId,
            ),
        )
    );
  });
  const hasContent = createMemo(
    () => !!expanded() || _value3().images.length > 0 || loading(),
  );
  const resumable = createMemo(
    () =>
      !_value2().transcript.running && !!interruptedSession(_props.snapshot),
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
  }>({
    key: "",
    commands: [],
  });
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
  }>({
    owner: "",
    query: "",
    items: [],
  });
  const context = createMemo(() =>
    selection().key === key() && focused() && !composing() && !dismissed()
      ? slashContext(_value3().text, selection().start, selection().end)
      : undefined,
  );
  const open = createMemo(() => !!context());
  const mention = createMemo(() =>
    !context() &&
    selection().key === key() &&
    focused() &&
    !composing() &&
    !dismissed()
      ? mentionContext(_value3().text, selection().start, selection().end)
      : undefined,
  );
  const cwd = createMemo(() => _props.snapshot.info.cwd);
  const mentionPrefix = createMemo(() => mention()?.prefix);
  const mentionQuery = createMemo(() =>
    mentionPrefix() === undefined ? "" : `${key()}\0${mentionPrefix()}`,
  );
  const [mentionState, setMentionState] = createSignal<{
    key: string;
    query: string;
    items: {
      path: string;
      directory: boolean;
    }[];
  }>({
    key: "",
    query: "",
    items: [],
  });
  createEffect(
    createMemo(() => [mentionQuery(), mentionPrefix(), cwd(), key()], {
      equals: shallow,
    }),
    () => {
      const _current = mentionPrefix(),
        _current2 = cwd(),
        _current3 = key(),
        _current4 = mentionQuery();
      if (_current === undefined) return;
      let live = true;
      void rpc.request
        .searchProjectPaths({
          cwd: _current2,
          query: _current,
        })
        .then((items) => {
          if (live)
            setMentionState({
              key: _current3,
              query: _current4,
              items,
            });
        })
        .catch((error) => {
          if (!live) return;
          setMentionState({
            key: _current3,
            query: _current4,
            items: [],
          });
          showError(error);
        });
      return () => {
        live = false;
      };
    },
  );
  const mentionPending = createMemo(
    () => !!mention() && mentionState().query !== mentionQuery(),
  );
  createEffect(
    createMemo(() => [key(), slashAddress(), open()], {
      equals: shallow,
    }),
    () => {
      const _current5 = open(),
        _current6 = slashAddress(),
        _current7 = key();
      if (_current5) return;
      let live = true;
      void rpc.request
        .listSlashCommands(_current6)
        .then((commands) => {
          if (live)
            setCommandState({
              key: _current7,
              commands,
            });
        })
        .catch((error) => {
          if (live) showSessionReadError(error);
        });
      return () => {
        live = false;
      };
    },
  );
  createEffect(
    createMemo(() => [key(), slashAddress(), open()], {
      equals: shallow,
    }),
    () => {
      const _current8 = open(),
        _current9 = slashAddress(),
        _current0 = key();
      if (!_current8) return;
      let live = true;
      void ensureSessionRuntime(_current9)
        .then(() => rpc.request.listSlashCommands(_current9))
        .then((commands) => {
          if (live)
            setCommandState({
              key: _current0,
              commands,
            });
        })
        .catch((error) => {
          if (live) showSessionReadError(error);
        });
      return () => {
        live = false;
      };
    },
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
    createMemo(
      () => [
        query(),
        name(),
        prefix(),
        hasExtension(),
        slashAddress(),
        argumentOwner(),
      ],
      {
        equals: shallow,
      },
    ),
    () => {
      const _current1 = name(),
        _current10 = prefix(),
        _current11 = hasExtension(),
        _current12 = slashAddress(),
        _current13 = argumentOwner(),
        _current14 = query();
      let live = true;
      if (_current1 !== undefined && _current10 !== undefined && _current11) {
        void rpc.request
          .completeSlashArguments({
            ..._current12,
            name: _current1,
            argumentPrefix: _current10,
          })
          .then((items) => {
            if (live)
              setArgumentState({
                owner: _current13,
                query: _current14,
                items,
              });
          })
          .catch((error) => {
            if (!live) return;
            setArgumentState({
              owner: _current13,
              query: _current14,
              items: [],
            });
            showSessionReadError(error);
          });
      }
      return () => {
        live = false;
      };
    },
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
  createEffect(
    createMemo(() => [active(), listId], {
      equals: shallow,
    }),
    () => {
      const _current15 = active();
      if (_current15 >= 0)
        document.getElementById(`${listId}-${_current15}`)?.scrollIntoView({
          block: "nearest",
        });
    },
  );
  const extensionSend = createMemo(
    () =>
      !_value3().images.length &&
      !files().length &&
      !annotations().length &&
      extensionCommand(expanded(), commands()),
  );
  function captureEditor(value = _value3().text) {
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
      _value3().text === target.value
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
    if (currentMention) {
      if (mentionPending() || !option) return;
      const directory = option.category === "folder";
      const { text: next, cursor } = applyMention(
        _value3().text,
        currentMention,
        option.value,
        directory,
      );
      drafts.edit(_value2().address, (content) => ({
        ...content,
        text: next,
      }));
      setSelection({
        key: key(),
        start: cursor,
        end: cursor,
      });
      setSelected(0);
      setDismissed(!directory);
      restoreCaret(captureEditor(next), cursor, true, true);
      return;
    }
    if (!currentContext || argumentsPending() || !option) return;
    const { text: next, cursor } = applySlashCompletion(
      _value3().text,
      currentContext,
      option.value,
    );
    drafts.edit(_value2().address, (content) => ({
      ...content,
      text: next,
    }));
    setSelection({
      key: key(),
      start: cursor,
      end: cursor,
    });
    setSelected(0);
    setDismissed(currentContext.kind === "argument");
    restoreCaret(captureEditor(next), cursor);
  }
  const mirror = createMemo(() =>
    createDraftMirror((params) => rpc.request.syncDraft(params)),
  );
  createEffect(
    createMemo(() => [slashAddress(), mirror()], {
      equals: shallow,
    }),
    () => {
      const _current16 = slashAddress(),
        _current17 = mirror();
      return () => {
        const latest = drafts.read(_current16);
        if (latest.dirty && !latest.retired)
          void drafts.flush(_current16, _current17, latest).catch(console.warn);
      };
    },
  );
  // Background mirror is not the command barrier: send still awaits the ordered CAS queue.
  createEffect(
    createMemo(() => [slashAddress(), draft(), mirror()], {
      equals: shallow,
    }),
    () => {
      const _current18 = draft(),
        _current19 = slashAddress(),
        _current20 = mirror();
      if (!_current18.dirty || _current18.retired) return;
      let cancelled = false;
      let timer: ReturnType<typeof setTimeout>;
      const flush = (retry: boolean) => {
        void drafts.flush(_current19, _current20).catch((error) => {
          if (cancelled || !drafts.read(_current19).dirty) return;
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
      resumable() && !expanded() && !_value3().images.length && !loading;
    if (
      (!hasContent() && !resume) ||
      (!canSend() && !extensionSend()) ||
      stopping() === key()
    )
      return;
    const compact =
      !extensionSend() &&
      !_value3().images.length &&
      !files().length &&
      !annotations().length &&
      !loading &&
      compactCommand(text);
    if (compact) {
      // Like pi's TUI: the command leaves the editor and is not a chat message.
      drafts.edit(address, () => emptyContent());
      runCompaction(compact.instructions, () =>
        drafts.edit(address, (content) =>
          content.text
            ? content
            : {
                ...content,
                text,
              },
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
      .then(() =>
        rpc.request.compactSession({
          ...address,
          instructions,
        }),
      )
      .catch((error) => {
        onError?.();
        showError(error);
      });
  }
  function attach(files: File[]) {
    attachmentReads.startFiles(_value2().address, files, (name, data) =>
      rpc.request.storeAttachment({
        name,
        data,
      }),
    );
  }
  const steering = createMemo(() => {
    sendTick();
    const snapshot = _value2();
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
      <AskUserPanel address={_value2().address} />
      {_props.annotationRoot && (
        <AnnotationPopover
          selectionRoot={_props.annotationRoot}
          onAdd={(annotation, range) => {
            const id = crypto.randomUUID();
            rememberAnnotationRange(id, range);
            drafts.edit(_value2().address, (content) => ({
              ...content,
              annotations: [
                ...(content.annotations ?? []),
                {
                  id,
                  ...annotation,
                },
              ],
            }));
            textareaRef.current?.focus();
          }}
        />
      )}
      {_props.above}
      <ComposerTrayScope>
        <MessageQueue
          steering={steering()}
          onCheck={(requestId) => {
            const address = slashAddress(),
              send = sends
                .pendingSteering(address, _value2().transcript.running)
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
                <For
                  each={[
                    {
                      key: key(),
                    },
                  ]}
                  keyed={(_identity) => _identity.key}
                >
                  {() => (
                    <SessionPanel
                      sessionId={_value2().address.sessionId}
                      state={_props.snapshot.sessionUI}
                      configError={_props.snapshot.configError}
                      onAction={(request) =>
                        rpc.request.invokeSessionAction({
                          ..._value2().address,
                          ...request,
                        })
                      }
                      onActionError={showError}
                      onReload={reloadAdapters}
                    />
                  )}
                </For>
                <SessionIndicators address={_value2().address} />
              </div>
              <div class="composer-pickers">
                <ContextIndicator
                  usage={_props.snapshot.contextUsage}
                  action={{
                    label: translationDictionary()["Compact context"],
                    run: () => runCompaction(),
                    disabled: !canSend() || !!_value2().transcript.compaction,
                  }}
                />
                <ModelPicker snapshot={pickerSnapshot()} />
              </div>
            </>
          }
          submit={
            <ComposerSubmit
              busy={_value2().transcript.running || admitted()}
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
              drafts.edit(_value2().address, (content) => ({
                ...content,
                annotations: content.annotations?.filter(
                  (item) => item.id !== id,
                ),
              }))
            }
          />
          {(_value3().images.length > 0 ||
            files().length > 0 ||
            shownPastes().length > 0 ||
            loads().some((load) => load.preview)) && (
            <div class="composer-attachments">
              {
                <For each={shownPastes()} keyed={(paste) => paste.id}>
                  {(_item, _index) => {
                    const body = createMemo(() =>
                      _item().text.replace(/\r\n/g, "\n"),
                    );
                    return (
                      <div
                        class="composer-attachment file paste"
                        data-ui-surface="card"
                      >
                        <button
                          type="button"
                          class="composer-paste-expand"
                          aria-label={attributeValue(
                            translationDictionary().editPastes,
                          )}
                          onClick={() => {
                            drafts.edit(_value2().address, (content) => ({
                              ...content,
                              text: unfoldPastes(content.text, [_item()]),
                              pastes: content.pastes.filter(
                                (item) => item.id !== _item().id,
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
                          aria-label={attributeValue(
                            translationDictionary().removePaste,
                          )}
                          onClick={() =>
                            drafts.edit(_value2().address, (content) => ({
                              ...content,
                              text: content.text.split(_item().marker).join(""),
                              pastes: content.pastes.filter(
                                (item) => item.id !== _item().id,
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
              }
              <ComposerAttachments
                images={_value3().images}
                files={files()}
                loads={loads()}
                onRemoveImage={(id) =>
                  drafts.edit(_value2().address, (content) => ({
                    ...content,
                    images: content.images.filter((item) => item.id !== id),
                  }))
                }
                onRemoveFile={(id) =>
                  drafts.edit(_value2().address, (content) => ({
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
              aria-label={attributeValue(
                mention()
                  ? translationDictionary().mentionSuggestions
                  : translationDictionary().slashSuggestions,
              )}
              aria-busy={attributeValue(optionsPending())}
            >
              {
                <For
                  each={options()}
                  keyed={(option) =>
                    `${option.category ?? "argument"}-${option.value}-${option.label}`
                  }
                >
                  {(_item2, _index2) => (
                    // biome-ignore lint/a11y/useFocusableInteractive: Native tabindex is supplied; combobox focus remains in the editor.
                    <div
                      id={`${listId}-${_index2()}`}
                      role="option"
                      tabindex={-1}
                      aria-selected={attributeValue(_index2() === active())}
                      aria-disabled={attributeValue(optionsPending())}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          acceptOption(_index2());
                        }
                      }}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => acceptOption(_index2())}
                    >
                      {_item2().category &&
                        (() => {
                          const category = _item2().category;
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
                              aria-label={attributeValue(
                                translationDictionary()[category],
                              )}
                            >
                              {Icon ? (
                                <Icon size={14} aria-hidden="true" />
                              ) : (
                                <FileIcon name={_item2().value} size={14} />
                              )}
                            </span>
                          );
                        })()}
                      <span
                        class="slash-name"
                        aria-description={attributeValue(_item2().label)}
                      >
                        {_item2().label}
                      </span>
                      {_item2().description && (
                        <small
                          class="slash-description"
                          aria-description={attributeValue(
                            _item2().description,
                          )}
                        >
                          {_item2().description}
                        </small>
                      )}
                    </div>
                  )}
                </For>
              }
            </div>
          )}
          <ComposerEditor
            viewKey={key()}
            inputRef={textareaRef}
            aria-autocomplete="list"
            aria-controls={attributeValue(
              options().length ? listId : undefined,
            )}
            aria-activedescendant={attributeValue(
              active() >= 0 ? `${listId}-${active()}` : undefined,
            )}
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
            aria-label={attributeValue(translationDictionary().Message)}
            placeholder={
              _value2().transcript.running
                ? translationDictionary()["Send a follow-up…"]
                : translationDictionary()[
                    "Ask anything, or describe what to build…"
                  ]
            }
            value={_value3().text}
            pastes={_value3().pastes}
            onRestore={(edit) =>
              drafts.edit(_value2().address, (content) => ({
                ...content,
                ...edit,
              }))
            }
            messageHistory={() => composerHistory(_value2().transcript.records)}
            onInput={(event) => {
              const target = event.currentTarget;
              updateSelection(target);
              drafts.edit(_value2().address, (content) => ({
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
              const copied = unfoldPastes(selected, _value3().pastes);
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
                attachmentReads.startClipboard(_value2().address, () =>
                  rpc.request.readClipboardImage({}),
                );
                return;
              }
              if (!shouldCollapse(pasted)) return;
              let id = nextPaste.current++;
              while (
                _value3().text.includes(makeMarker(id, pasted)) ||
                _value3().pastes.some(
                  (paste) => paste.marker === makeMarker(id, pasted),
                )
              )
                id = nextPaste.current++;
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
                _value3().pastes,
              );
              if (next.pastes !== _value3().pastes) return;
              event.preventDefault();
              drafts.edit(_value2().address, (content) => ({
                ...content,
                text: next.text,
                pastes: [
                  ...content.pastes,
                  {
                    id: crypto.randomUUID(),
                    marker,
                    text: pasted,
                  },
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
                (_value2().transcript.running || waiting() || admitted())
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
                  drafts.edit(_value2().address, (content) => ({
                    ...content,
                    ...editFoldedText(content.text, value, content.pastes),
                  })),
                );
              } else if (!event.repeat)
                send(
                  action === "composer.queue" && _value2().transcript.running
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
