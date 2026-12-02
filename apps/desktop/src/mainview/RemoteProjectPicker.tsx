import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  untrack,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { PairingHost } from "../shared/pairing";
import type { RemoteProject } from "../shared/remote-workspace";
import { attributeValue } from "./element-attributes";
import ChevronLeft from "@lucide/solid/icons/chevron-left";
import ChevronRight from "@lucide/solid/icons/chevron-right";
import { Sheet } from "./patterns/Sheet";
import { Button } from "./primitives/Button";
import { Checkbox } from "./primitives/Checkbox";
import { IconButton } from "./primitives/IconButton";
import { SegmentedControl } from "./primitives/SegmentedControl";
import { RemoteFolderIcon } from "./RemoteIcons";
import { refreshRemoteSidebar, remote } from "./remote-workspace";
import { rpc } from "./rpc";
import { useStore } from "./store";
import { usePathTooltip } from "./Tooltip";
import { remoteListKey } from "./ui-selectors";
import "./pairing-dialogs.css";
import "./remote-workspace.css";

type PickerTab = "projects" | "folders";
export function RemoteProjectPicker(props: {
  host: PairingHost;
  close: () => void;
  initialTab?: PickerTab;
  onAdded?: (project: RemoteProject) => void;
}) {
  return (
    <For each={[props.host.id]}>
      {(hostId) => {
        const [tab, setTab] = createSignal<PickerTab>(
          untrack(() => props.initialTab ?? "projects"),
        );
        const [trail, setTrail] = createSignal<RemoteProject[]>([]);
        const [selected, setSelected] = createSignal<readonly RemoteProject[]>(
          untrack(() => props.host.projects ?? []),
        );
        const [folder, setFolder] = createSignal<RemoteProject>();
        const [error, setError] = createSignal("");
        const [busy, setBusy] = createSignal(false);
        const pathTip = usePathTooltip();
        const parentFolder = createMemo(() => trail().at(-1));
        const location = createMemo(
          () => ({ tab: tab(), parent: parentFolder()?.id }),
          { equals: shallow },
        );
        const query = (at: { tab: PickerTab; parent?: string }) =>
          at.tab === "projects"
            ? { op: "projects" as const }
            : { op: "folders" as const, parent: at.parent };
        const items = useStore(
          (s) =>
            s.remoteLists[
              remoteListKey(
                hostId,
                location().tab,
                location().tab === "folders" ? location().parent : undefined,
              )
            ],
        );
        let alive = true,
          saving = false;
        onCleanup(() => {
          alive = false;
        });
        const currentHost = () => alive && props.host.id === hostId;
        createEffect(location, (requestedLocation) => {
          let active = true;
          const currentRequest = () =>
            active && currentHost() && location() === requestedLocation;
          setError("");
          setFolder(undefined);
          void remote(hostId, query(requestedLocation)).catch(() => {
            if (currentRequest())
              setError(
                "一覧を取得できませんでした。接続先を確認してください。",
              );
          });
          return () => {
            active = false;
          };
        });
        async function save() {
          const requestedLocation = location(),
            destination =
              requestedLocation.tab === "folders" ? folder() : undefined;
          if (
            !currentHost() ||
            saving ||
            !items() ||
            (requestedLocation.tab === "folders" && !destination)
          )
            return;
          const selection = [...selected()],
            close = props.close,
            onAdded = props.onAdded;
          const currentRequest = () =>
            currentHost() && location() === requestedLocation;
          saving = true;
          setBusy(true);
          setError("");
          try {
            const project = destination
              ? await remote(hostId, {
                  op: "addFolder",
                  folder: destination.id,
                })
              : undefined;
            if (!currentRequest()) return;
            const projects = project
              ? [
                  ...selection.filter(
                    (selectedProject) => selectedProject.id !== project.id,
                  ),
                  project,
                ]
              : selection;
            await rpc.request.remoteProjectsSave({ id: hostId, projects });
            refreshRemoteSidebar();
            if (project) {
              void remote(hostId, { op: "projects" }).catch(() => {});
              onAdded?.(project);
            }
            if (currentRequest()) close();
          } catch {
            if (currentRequest())
              setError("保存できませんでした。接続先を確認してください。");
          } finally {
            saving = false;
            if (currentHost()) setBusy(false);
          }
        }
        const notice = createMemo(() => {
          const currentItems = items();
          return (
            error() ||
            (!currentItems
              ? "読み込み中…"
              : !currentItems.length && "選択できる項目はありません。")
          );
        });
        return (
          <Sheet
            open
            wide
            title={`${props.host.name}から追加`}
            onClose={() => props.close()}
            footer={
              <>
                <Button onClick={() => props.close()}>キャンセル</Button>
                <Button
                  variant="primary"
                  disabled={
                    busy() || !items() || (tab() === "folders" && !folder())
                  }
                  onClick={() => void save()}
                >
                  {tab() === "folders" ? "このフォルダーを追加" : "選択を保存"}
                </Button>
              </>
            }
          >
            <SegmentedControl<PickerTab>
              aria-label="追加するもの"
              value={tab()}
              onChange={setTab}
              options={[
                { value: "projects", label: "既存のProject" },
                { value: "folders", label: "フォルダーを選択" },
              ]}
            />
            {tab() === "folders" && (
              <div class="input-row">
                <IconButton
                  aria-label="上のフォルダーへ"
                  disabled={!parentFolder()}
                  onClick={() => setTrail((previous) => previous.slice(0, -1))}
                >
                  <ChevronLeft size={14} />
                </IconButton>
                {parentFolder()?.path ??
                  parentFolder()?.name ??
                  "接続先のドライブ"}
              </div>
            )}
            <div class="settings-card remote-project-options">
              <For each={items()} keyed={(project) => project.id}>
                {(project) => (
                  <>
                    {tab() === "projects" ? (
                      <label {...pathTip(() => project().path)}>
                        <Checkbox
                          checked={selected().some(
                            (selectedProject) =>
                              selectedProject.id === project().id,
                          )}
                          onChange={(event) => {
                            const checked = event.currentTarget.checked,
                              item = project();
                            setSelected((previous) =>
                              checked
                                ? [
                                    ...previous.filter(
                                      (selectedProject) =>
                                        selectedProject.id !== item.id,
                                    ),
                                    item,
                                  ]
                                : previous.filter(
                                    (selectedProject) =>
                                      selectedProject.id !== item.id,
                                  ),
                            );
                          }}
                        />
                        {project().name}
                      </label>
                    ) : (
                      <div class="input-row">
                        <Button
                          aria-pressed={attributeValue(
                            folder()?.id === project().id,
                          )}
                          onClick={() => setFolder(project())}
                          {...pathTip(() => project().path)}
                        >
                          <RemoteFolderIcon host={hostId} size={14} />
                          {project().name}
                        </Button>
                        <IconButton
                          aria-label={`${project().name}を開く`}
                          onClick={() => {
                            const item = project();
                            setTrail((previous) => [...previous, item]);
                          }}
                        >
                          <ChevronRight size={14} />
                        </IconButton>
                      </div>
                    )}
                  </>
                )}
              </For>
            </div>
            <p class="mac-note" role="status">
              {notice()}
            </p>
          </Sheet>
        );
      }}
    </For>
  );
}
