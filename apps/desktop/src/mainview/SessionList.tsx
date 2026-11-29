import {
  createEffect,
  createMemo,
  createSignal,
  For,
  merge,
  onCleanup,
  onSettled,
  Show,
} from "solid-js";
import type { SessionFlags } from "../shared/desktop-state";
import type { SessionInfo } from "../shared/rpc-schema";
import { sessionLink } from "../shared/session-links";
import { ArchiveToggle } from "./ArchiveToggle";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { IndicatorDot } from "./IndicatorDot";
import { useTranslationDictionary } from "./i18n";
import {
  Archive,
  Check,
  ChevronUp,
  Link2,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  RotateCcw,
  Trash2,
} from "./lucide";
import { navigate } from "./navigation";
import { ActionsMenu } from "./patterns/ActionsMenu";
import { ChatListRow } from "./patterns/ChatListRow";
import { ConfirmButton } from "./patterns/ConfirmButton";
import { InlineRename } from "./patterns/InlineRename";
import { openChat, refreshSessions, rpc, showPendingOpen } from "./rpc";
import { sessionStatusLabels } from "./session-status";
import { showError, useStore } from "./store";
import { clipTooltipText, type TooltipAnchor, useTooltip } from "./Tooltip";
import {
  publishSessionName,
  sessionNames,
  updateFlag,
  waitPreferenceWrites,
} from "./ui-mutations";
import {
  mergeLiveSessions,
  selectLiveSessions,
  selectSessionStatus,
  selectStartingChats,
} from "./ui-selectors";

const basename = (path: string) =>
  path.split(/[\\/]/).filter(Boolean).pop() || path;
const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 86_400_000],
  ["month", 30 * 86_400_000],
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];
/** `3 days ago` / `3日前`; under a minute reads as "now". */
export function relativeTime(time: number, language: string, now = Date.now()) {
  const format = new Intl.RelativeTimeFormat(language, {
    numeric: "auto",
  });
  const elapsed = Math.max(0, now - time);
  for (const [unit, size] of units)
    if (elapsed >= size)
      return format.format(-Math.floor(elapsed / size), unit);
  return format.format(0, "second");
}

/** Rows revealed by "show older chats" grow in like an opening project list. */
function revealRow(node: HTMLElement | null) {
  if (!node) return;
  onSettled(() => {
    if (
      !node.isConnected ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const animation = node.animate(
      [
        {
          height: "0px",
          overflow: "clip",
        },
        {
          height: `${node.offsetHeight}px`,
          overflow: "clip",
        },
      ],
      {
        duration: 120,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    );
    return () => animation.cancel();
  });
}

/** Unpinned chats, including the selected chat, shown before expanding. */
export const RECENT_CHAT_LIMIT = 5;
export const SessionList = function SessionList(_props: {
  cwd: string;
  expanded?: boolean;
}) {
  _props = merge(
    {
      expanded: true,
    },
    _props,
  );
  const translationDictionary = useTranslationDictionary();
  const listed = useStore((s) => s.sessions[_props.cwd]);
  const live = useStore((s) => selectLiveSessions(s, _props.cwd));
  const deleting = useStore((s) => s.deletingSessions);
  const starting = useStore((s) =>
    selectStartingChats(s, _props.cwd, translationDictionary()["New chat"]),
  );
  const desktop = useStore((s) => s.bootstrap.desktop);
  const activeId = useStore((s) => (s.page === "chat" ? s.active : undefined));
  const [archived, setArchived] = createSignal(false);
  const [extra, setExtra] = createSignal(0);
  // Rows on screen before "show older chats"; only rows outside it animate in.
  let previousVisibleSessionIds: Set<string> | undefined;
  return (
    <Show when={_props.expanded}>
      {(_visible) => {
        const sessions = createMemo(() =>
          mergeLiveSessions(_props.cwd, listed(), live(), deleting()),
        );
        onCleanup(() => {
          previousVisibleSessionIds = undefined;
        });
        const startingRows = createMemo(() => {
          const pendingSessionRows: { openId: string; title: string }[] = [];
          if (archived()) return pendingSessionRows;
          const startingChatFields = starting(),
            listedSessions = sessions();
          for (let index = 0; index < startingChatFields.length; index += 3) {
            const sessionId = startingChatFields[index + 2];
            if (
              sessionId &&
              listedSessions.some((session) => session.id === sessionId)
            )
              continue;
            pendingSessionRows.push({
              openId: startingChatFields[index],
              title: startingChatFields[index + 1],
            });
          }
          return pendingSessionRows;
        });
        const archivedCount = createMemo(
          () =>
            sessions().filter(
              (session) => desktop().sessions[session.id]?.archived,
            ).length,
        );
        const visible = createMemo(() =>
          sessions()
            .filter(
              (session) =>
                Boolean(desktop().sessions[session.id]?.archived) ===
                archived(),
            )
            .sort(
              (a, b) =>
                Number(!!desktop().sessions[b.id]?.pinned) -
                  Number(!!desktop().sessions[a.id]?.pinned) ||
                b.modified - a.modified,
            ),
        );
        // Selection uses a recent slot, never an extra row that resizes the sidebar.
        const unpinned = createMemo(() =>
          visible().filter(
            (session) => !desktop().sessions[session.id]?.pinned,
          ),
        );
        const recentLimit = createMemo(() =>
          Math.max(0, RECENT_CHAT_LIMIT - startingRows().length),
        );
        const recent = createMemo(() => {
          const recentSessions = unpinned().slice(0, recentLimit() + extra());
          const selectedSession = unpinned().find(
            (session) => session.id === activeId(),
          );
          if (
            selectedSession &&
            recentSessions.length &&
            !recentSessions.includes(selectedSession)
          )
            recentSessions[recentSessions.length - 1] = selectedSession;
          return recentSessions;
        });
        const recentIds = createMemo(
          () => new Set(recent().map((session) => session.id)),
        );
        const rows = createMemo(() =>
          visible().filter(
            (session) =>
              desktop().sessions[session.id]?.pinned ||
              recentIds().has(session.id),
          ),
        );
        const hasMore = createMemo(() => recent().length < unpinned().length);
        const showingExtra = createMemo(() => recent().length > recentLimit());
        createEffect(rows, () => {
          previousVisibleSessionIds = undefined;
        });
        return (
          <>
            {
              <For each={startingRows()} keyed={(row) => row.openId}>
                {(_item, _index) => <StartingRow {..._item()} />}
              </For>
            }
            {
              <For each={rows()} keyed={(session) => session.id}>
                {(_item2, _index2) => (
                  <SessionRow
                    session={_item2()}
                    cwd={_props.cwd}
                    reveal={
                      !!previousVisibleSessionIds &&
                      !previousVisibleSessionIds.has(_item2().id)
                    }
                  />
                )}
              </For>
            }
            {(hasMore() || showingExtra()) && (
              <button
                type="button"
                class="thread more-chats"
                aria-expanded={attributeValue(showingExtra())}
                aria-label={attributeValue(
                  hasMore()
                    ? translationDictionary()["Show older chats"]
                    : translationDictionary()["Show fewer chats"],
                )}
                onClick={() => {
                  const showMore = hasMore();
                  if (showMore)
                    previousVisibleSessionIds = new Set(
                      rows().map((row) => row.id),
                    );
                  setExtra((count) =>
                    showMore ? count + RECENT_CHAT_LIMIT : 0,
                  );
                }}
              >
                {hasMore() ? (
                  <MoreHorizontal size={14} aria-hidden="true" />
                ) : (
                  <ChevronUp size={14} aria-hidden="true" />
                )}
              </button>
            )}
            <ArchiveToggle
              active={archived()}
              count={archivedCount()}
              archiveLabel={translationDictionary()["Archived chats"]}
              backLabel={translationDictionary()["Back to chats"]}
              onToggle={() => {
                setArchived((current) => !current);
                setExtra(0);
              }}
            />
          </>
        );
      }}
    </Show>
  );
};

/** A new chat still starting: selectable at once, actions wait for its ID. */
function StartingRow(_props2: { openId: string; title: string }) {
  const translationDictionary = useTranslationDictionary();
  const active = useStore(
    (s) => s.page === "chat" && s.opening && s.openId === _props2.openId,
  );
  const tooltip = useTooltip();
  return (
    <ChatListRow
      label={_props2.title}
      active={active()}
      onClick={() => showPendingOpen(_props2.openId)}
      {...tooltip(() => ({
        tier: "detail",
        side: "right",
        label: clipTooltipText(_props2.title),
      }))}
      actions={
        <ActionsMenu
          label={`${translationDictionary()["Chat actions"]}: ${_props2.title}`}
          disabled
        >
          {() => null}
        </ActionsMenu>
      }
    />
  );
}
function SessionRow(_props3: {
  session: SessionInfo;
  cwd: string;
  reveal?: boolean;
}) {
  const translationDictionary = useTranslationDictionary();
  const active = useStore(
    (s) => s.active === _props3.session.id && s.page === "chat",
  );
  const flags = useStore(
    (s) => s.bootstrap.desktop.sessions[_props3.session.id],
  );
  const status = useStore((s) => selectSessionStatus(s, _props3.session.id));
  const project = useStore((s) =>
    _props3.cwd === s.bootstrap.generalCwd
      ? undefined
      : s.bootstrap.desktop.projects?.[_props3.cwd]?.name ||
        basename(_props3.cwd),
  );
  const language = useStore((s) => s.settings.language);
  const tooltip = useTooltip();
  // Computed at hover time so "3 days ago" never goes stale.
  const details = (): TooltipAnchor => {
    const rows: [string, string][] = [];
    if (_props3.session.modified > 0)
      rows.push([
        translationDictionary()["Last activity"],
        `${relativeTime(_props3.session.modified, language())} · ${new Date(
          _props3.session.modified,
        ).toLocaleString(language(), {
          month: "numeric",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}`,
      ]);
    const projectName = project(),
      currentStatus = status();
    if (projectName) rows.push([translationDictionary().Project, projectName]);
    if (currentStatus)
      rows.push([
        translationDictionary().Status,
        translationDictionary()[sessionStatusLabels[currentStatus]],
      ]);
    return {
      tier: "rich",
      side: "right",
      label: clipTooltipText(_props3.session.title),
      rows,
    };
  };
  const [copied, setCopied] = createSignal(false);
  const [renaming, setRenaming] = createSignal(false);
  const target = createMemo(() => ({
    cwd: _props3.cwd,
    id: _props3.session.id,
  }));
  function setFlags(patch: SessionFlags) {
    const sessionTarget = target();
    for (const field of ["pinned", "archived"] as const) {
      const value = patch[field];
      if (value !== undefined)
        void updateFlag("sessions", sessionTarget.id, field, value, () =>
          rpc.request.setSessionState({
            ...sessionTarget,
            [field]: value,
          }),
        );
    }
  }
  function rename(title: string) {
    const sessionTarget = target(),
      previousTitle = _props3.session.title;
    void sessionNames.change(
      sessionTarget.id,
      previousTitle,
      title,
      (value) => publishSessionName(sessionTarget.id, value),
      async () =>
        (
          await rpc.request.renameSession({
            ...sessionTarget,
            name: title,
          })
        ).title,
    );
  }
  async function remove() {
    const sessionTarget = target(),
      id = sessionTarget.id;
    if (useStore.getState().deletingSessions[id]) return;
    // Hide at once; the row comes back only if the host refuses the deletion.
    const setDeleting = (deleting: boolean) =>
      useStore.setState((s) => {
        const deletingSessions = {
          ...s.deletingSessions,
        };
        if (deleting) deletingSessions[id] = true;
        else delete deletingSessions[id];
        return {
          deletingSessions,
        };
      });
    setDeleting(true);
    const state = useStore.getState();
    if (state.page === "chat" && state.active === id && !state.opening)
      navigate("chat", null);
    try {
      await waitPreferenceWrites("sessions", id);
      await rpc.request.deleteSession(sessionTarget);
      useStore.setState((s) => {
        const snapshots = {
          ...s.snapshots,
        };
        delete snapshots[id];
        return {
          snapshots,
          sessions: {
            ...s.sessions,
            [sessionTarget.cwd]: (s.sessions[sessionTarget.cwd] ?? []).filter(
              (item) => item.id !== id,
            ),
          },
          ...(s.active === id
            ? {
                active: undefined,
              }
            : {}),
        };
      });
      void refreshSessions(sessionTarget.cwd).catch(showError);
    } catch (error) {
      showError(error);
    } finally {
      setDeleting(false);
    }
  }
  const actions = (
    <ActionsMenu
      label={`${translationDictionary()["Chat actions"]}: ${_props3.session.title}`}
      onOpen={() => setCopied(false)}
    >
      {(closeMenu) => (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu();
              setRenaming(true);
            }}
          >
            <Pencil size={13} />
            {translationDictionary().Rename}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu();
              void setFlags({
                pinned: !flags()?.pinned,
              });
            }}
          >
            {flags()?.pinned ? <PinOff size={13} /> : <Pin size={13} />}
            {flags()?.pinned
              ? translationDictionary().Unpin
              : translationDictionary().Pin}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              closeMenu();
              void setFlags({
                archived: !flags()?.archived,
              });
            }}
          >
            {flags()?.archived ? (
              <RotateCcw size={13} />
            ) : (
              <Archive size={13} />
            )}
            {flags()?.archived
              ? translationDictionary()["Restore chat"]
              : translationDictionary().Archive}
          </button>
          <button
            type="button"
            role="menuitem"
            aria-description={attributeValue(
              translationDictionary()[
                "Paste in pig outside a text field to open this local link."
              ],
            )}
            onClick={() => {
              if (!navigator.clipboard) {
                showError(translationDictionary()["Clipboard is unavailable."]);
                return;
              }
              const sessionId = _props3.session.id;
              void navigator.clipboard
                .writeText(sessionLink(sessionId))
                .then(() => {
                  if (_props3.session.id === sessionId) setCopied(true);
                })
                .catch(showError);
            }}
          >
            {copied() ? <Check size={13} /> : <Link2 size={13} />}
            {copied()
              ? translationDictionary().Copied
              : translationDictionary()["Copy link"]}
          </button>
          <ConfirmButton
            role="menuitem"
            class="session-menu-delete"
            aria-description={attributeValue(
              translationDictionary()[
                "This permanently deletes this chat’s local history."
              ],
            )}
            onConfirm={() => {
              closeMenu();
              void remove();
            }}
          >
            <Trash2 size={13} />
            {translationDictionary().Delete}
          </ConfirmButton>
        </>
      )}
    </ActionsMenu>
  );
  return (
    <ChatListRow
      label={_props3.session.title}
      active={active()}
      rowRef={_props3.reveal ? revealRow : undefined}
      onClick={() => void openChat(_props3.cwd, _props3.session.id)}
      {...tooltip(details)}
      indicator={
        <Show when={status()}>
          {(currentStatus) => (
            <IndicatorDot
              state={currentStatus()}
              label={
                translationDictionary()[sessionStatusLabels[currentStatus()]]
              }
            />
          )}
        </Show>
      }
      trailing={
        flags()?.pinned && (
          <Pin
            size={11}
            aria-label={attributeValue(translationDictionary().Pin)}
          />
        )
      }
      editor={
        renaming() ? (
          <InlineRename
            value={_props3.session.title}
            label={translationDictionary()["Chat name"]}
            onCommit={rename}
            onDone={() => setRenaming(false)}
          />
        ) : undefined
      }
      actions={actions}
    />
  );
}
