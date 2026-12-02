import ChevronRight from "@lucide/solid/icons/chevron-right";
import Folder from "@lucide/solid/icons/folder";
import Pin from "@lucide/solid/icons/pin";
import SquarePen from "@lucide/solid/icons/square-pen";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";
import { visibleProjects } from "../shared/projects";
import { ArchiveToggle } from "./ArchiveToggle";
import { attributeValue } from "./element-attributes";
import { IndicatorDot } from "./IndicatorDot";
import { useTranslationDictionary } from "./i18n";
import { FolderPlusCorner } from "./icons";
import { ProjectMenu, renameProject } from "./ProjectMenu";
import { createCollapse } from "./patterns/Collapse";
import { InlineRename } from "./patterns/InlineRename";
import { openChat, rpc } from "./rpc";
import { SessionList } from "./SessionList";
import { type SessionStatus, sessionStatusLabels } from "./session-status";
import { useStore } from "./store";
import { usePathTooltip } from "./Tooltip";
import {
  createProjectActivitySelector,
  selectProjectModified,
} from "./ui-selectors";

const basename = (path: string) =>
  path.split(/[\\/]/).filter(Boolean).pop() || path;

/** `after` holds sections that share the scroll area, e.g. remote PCs. */
export const SidebarSessions = function SidebarSessions(props: {
  after?: JSX.Element;
}) {
  const translationDictionary = useTranslationDictionary();
  const projects = useStore((s) => s.bootstrap.projects);
  const projectFlags = useStore((s) => s.bootstrap.desktop.projects);
  const projectModified = useStore(selectProjectModified);
  const [archived, setArchived] = createSignal(false);
  const archivedCount = createMemo(
    () => projects().filter((cwd) => projectFlags()?.[cwd]?.archived).length,
  );
  const generalCwd = useStore((s) => s.bootstrap.generalCwd);
  const chatsId = createUniqueId();
  const projectsId = createUniqueId();
  return (
    <div class="project-list">
      <section class="sidebar-section" aria-labelledby={chatsId}>
        <div class="sidebar-section-heading">
          <h2 id={chatsId}>{translationDictionary().Chats}</h2>
          <button
            type="button"
            aria-label={translationDictionary()["New chat"]}
            disabled={!generalCwd()}
            onClick={() => void openChat(generalCwd())}
          >
            <SquarePen size={14} aria-hidden="true" />
          </button>
        </div>
        {generalCwd() && <SessionList cwd={generalCwd()} />}
      </section>
      <section class="sidebar-section" aria-labelledby={projectsId}>
        <div class="sidebar-section-heading">
          <h2 id={projectsId}>{translationDictionary().Projects}</h2>
          <button
            type="button"
            aria-label={translationDictionary()["Add project"]}
            onClick={() => rpc.send.addProject()}
          >
            <FolderPlusCorner size={14} aria-hidden="true" />
          </button>
        </div>

        <For
          each={visibleProjects(
            projects(),
            projectFlags(),
            archived(),
            projectModified(),
          )}
        >
          {(item) => <ProjectSessions cwd={item} />}
        </For>

        <ArchiveToggle
          active={archived()}
          count={archivedCount()}
          archiveLabel={translationDictionary()["Archived projects"]}
          backLabel={translationDictionary()["Back to projects"]}
          onToggle={() => setArchived(!archived())}
        />
        {!projects().length && (
          <p class="sidebar-empty">
            {translationDictionary()["No projects yet"]}
          </p>
        )}
      </section>
      {props.after}
    </div>
  );
};
export function ProjectSessions(props: { cwd: string }) {
  const translationDictionary = useTranslationDictionary();
  const projectFlags = useStore(
    (s) => s.bootstrap.desktop.projects?.[props.cwd],
  );
  const displayName = createMemo(
    () => projectFlags()?.name || basename(props.cwd),
  );
  const pathTip = usePathTooltip("right");
  // Rows stay mounted while the list closes, then unmount like a collapsed list;
  // they are clipped only while the height moves, so focus rings stay visible.
  const { motion, expanded, shown, expand, settle } = createCollapse(true);
  const [renaming, setRenaming] = createSignal(false);
  const listId = createUniqueId();
  const selectActivity = createMemo(createProjectActivitySelector);
  const activity = useStore((s) => selectActivity()(s, props.cwd));
  const badge = createMemo(() => {
    const values = activity();
    const counts = { waiting: 0, running: 0, completed: 0, failed: 0 };
    let unread = 0;
    for (let index = 0; index < values.length; index += 2) {
      const status = values[index] as SessionStatus | undefined;
      if (status) counts[status]++;
      if (values[index + 1]) unread++;
    }
    const leading = (
      ["waiting", "failed", "running", "completed"] as const
    ).find((status) => counts[status]);
    return {
      leading,
      count: leading ? counts[leading] : 0,
      unread: leading === "completed" || leading === "failed" ? 0 : unread,
    };
  });
  return (
    <section class="project">
      <div class="project-heading">
        {renaming() ? (
          <div
            class="project-toggle project-renaming"
            data-expanded={attributeValue(expanded() || undefined)}
          >
            <ChevronRight
              class="project-chevron"
              size={12}
              aria-hidden="true"
            />
            <Folder size={13} aria-hidden="true" />
            <InlineRename
              value={displayName()}
              label={translationDictionary()["Project name"]}
              placeholder={basename(props.cwd)}
              allowEmpty
              selectAll={false}
              onCommit={(name) => renameProject(props.cwd, name)}
              onDone={() => setRenaming(false)}
            />
          </div>
        ) : (
          <button
            class="project-toggle"
            type="button"
            aria-expanded={attributeValue(expanded())}
            aria-controls={listId}
            aria-description={props.cwd}
            {...pathTip(() => props.cwd)}
            onClick={() => expand(!expanded())}
          >
            <ChevronRight
              class="project-chevron"
              size={12}
              aria-hidden="true"
            />
            <Folder size={13} aria-hidden="true" />
            <span class="project-name">{displayName()}</span>
            {projectFlags()?.pinned && (
              <Pin
                size={11}
                aria-label={translationDictionary()["Pin project"]}
              />
            )}
          </button>
        )}
        <Show when={badge().leading}>
          {(leading) => (
            <span
              class="project-activity"
              role="img"
              aria-label={`${translationDictionary()[sessionStatusLabels[leading()]]}: ${badge().count}`}
            >
              <IndicatorDot state={leading()} />
              {badge().count}
            </span>
          )}
        </Show>
        {badge().unread > 0 && (
          <span
            class="project-unread"
            role="img"
            aria-label={`${translationDictionary()["Unread chats"]}: ${badge().unread}`}
          />
        )}
        <div class="project-actions">
          <button
            type="button"
            aria-label={translationDictionary().newChatIn(displayName())}
            onClick={() => {
              expand(true);
              void openChat(props.cwd);
            }}
          >
            <SquarePen size={13} aria-hidden="true" />
          </button>
          <ProjectMenu
            cwd={props.cwd}
            displayName={displayName()}
            onRename={() => setRenaming(true)}
          />
        </div>
      </div>
      <div
        id={listId}
        class="sidebar-collapse ui-collapse"
        data-motion={motion()}
        inert={!expanded()}
        onTransitionEnd={settle}
      >
        <div class="project-threads">
          <SessionList cwd={props.cwd} expanded={shown()} />
        </div>
      </div>
    </section>
  );
}
