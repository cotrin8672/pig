/** @jsxImportSource @solidjs/web */

import type { ProjectFlags } from "../shared/projects";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import {
  Archive,
  FolderOpen,
  Pencil,
  Pin,
  PinOff,
  RotateCcw,
  Trash2,
} from "./lucide";
import { ActionsMenu } from "./patterns/ActionsMenu";
import { ConfirmButton } from "./patterns/ConfirmButton";
import { refresh, rpc } from "./rpc";
import { showError, useStore } from "./store";
import {
  overlayProjects,
  projectNames,
  removingProjects,
  updateFlag,
  waitPreferenceWrites,
} from "./ui-mutations";

/** Empty restores the folder name. */
export function renameProject(cwd: string, desired: string) {
  const current =
    useStore.getState().bootstrap.desktop.projects?.[cwd]?.name ?? "";
  void projectNames.change(
    cwd,
    current,
    desired,
    (value) => {
      useStore.setState((state) => ({
        bootstrap: {
          ...state.bootstrap,
          desktop: {
            ...state.bootstrap.desktop,
            projects: {
              ...state.bootstrap.desktop.projects,
              [cwd]: {
                ...state.bootstrap.desktop.projects?.[cwd],
                name: value,
              },
            },
          },
        },
      }));
    },
    async () => {
      await rpc.request.setProjectState({
        cwd,
        name: desired,
      });
      return desired;
    },
  );
}
export function ProjectMenu(_props: {
  cwd: string;
  displayName: string;
  onRename: () => void;
}) {
  const translationDictionary = useTranslationDictionary();
  const flags = useStore((s) => s.bootstrap.desktop.projects?.[_props.cwd]);
  function setFlags(patch: ProjectFlags) {
    for (const field of ["pinned", "archived"] as const) {
      const value = patch[field];
      if (value !== undefined)
        void updateFlag("projects", _props.cwd, field, value, () =>
          rpc.request.setProjectState({
            cwd: _props.cwd,
            [field]: value,
          }),
        );
    }
  }
  async function remove() {
    if (removingProjects.has(_props.cwd)) return;
    // The list only forgets the folder, so hide it now and restore on failure.
    removingProjects.add(_props.cwd);
    useStore.setState((s) => ({
      bootstrap: {
        ...s.bootstrap,
        projects: overlayProjects(s.bootstrap.projects),
      },
    }));
    try {
      await waitPreferenceWrites("projects", _props.cwd);
      await rpc.request.removeProject({
        cwd: _props.cwd,
      });
    } catch (error) {
      removingProjects.delete(_props.cwd);
      showError(error);
      // The host's list is authoritative after a refused removal.
      void refresh().catch(showError);
    }
  }
  return (
    <ActionsMenu
      label={`${translationDictionary()["Project actions"]}: ${_props.displayName}`}
    >
      {(close) => (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              void rpc.request
                .openProjectFolder({
                  cwd: _props.cwd,
                })
                .then((opened) => {
                  if (!opened)
                    showError(
                      translationDictionary()["Could not open folder."],
                    );
                })
                .catch(showError);
            }}
          >
            <FolderOpen size={13} />
            {translationDictionary()["Open folder"]}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              _props.onRename();
            }}
          >
            <Pencil size={13} />
            {translationDictionary()["Edit name"]}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              void setFlags({
                pinned: !flags()?.pinned,
              });
            }}
          >
            {flags()?.pinned ? <PinOff size={13} /> : <Pin size={13} />}
            {flags()?.pinned
              ? translationDictionary()["Unpin project"]
              : translationDictionary()["Pin project"]}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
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
              ? translationDictionary()["Unarchive project"]
              : translationDictionary()["Archive project"]}
          </button>
          <ConfirmButton
            role="menuitem"
            class="session-menu-delete"
            aria-description={attributeValue(
              translationDictionary()[
                "Only removes this project from pig’s list. Files on disk and its chats are NOT deleted."
              ],
            )}
            onConfirm={() => {
              close();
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
}
