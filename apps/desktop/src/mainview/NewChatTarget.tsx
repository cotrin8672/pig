import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { projectLabel } from "../shared/projects";
import { type ChatPC, type ChatTarget, ChatTargetTray } from "./ChatTargetTray";
import { useTranslationDictionary } from "./i18n";
import { navigate } from "./navigation";
import { RemoteProjectPicker } from "./RemoteProjectPicker";
import { remote } from "./remote-workspace";
import { rpc } from "./rpc";
import { useStore } from "./store";
import { remoteListKey } from "./ui-selectors";

const local = "local";
export function NewChatTarget(props: { openId: string; busy: boolean }) {
  const translationDictionary = useTranslationDictionary();
  const remoteHosts = useStore((state) => state.remoteHosts);
  const pendingOpen = useStore((state) => state.pendingOpens[props.openId]);
  const bootstrap = useStore((state) => state.bootstrap);
  const remoteLists = useStore((state) => state.remoteLists);
  const onlineHosts = createMemo(
    () =>
      remoteHosts()
        .filter((host) => host.online !== false)
        .map((host) => host.id),
    { equals: shallow },
  );
  // Refresh each online PC's project list in the background; the tray shows the cached one meanwhile.
  createEffect(onlineHosts, (ids) => {
    for (const id of ids)
      void remote(id, { op: "projects" }).catch(() => {
        // Unreachable: stop showing "loading" and fall back to the sidebar projects.
        const key = remoteListKey(id);
        useStore.setState((s) =>
          s.remoteLists[key]
            ? s
            : {
                remoteLists: {
                  ...s.remoteLists,
                  [key]:
                    s.remoteHosts.find((host) => host.id === id)?.projects ??
                    [],
                },
              },
        );
      });
  });
  const workingDirectory = createMemo(() => pendingOpen()?.cwd);
  const localProjects = createMemo(() => {
    const currentBootstrap = bootstrap(),
      currentDirectory = workingDirectory();
    return currentBootstrap.projects
      .filter(
        (path) =>
          path !== currentBootstrap.generalCwd &&
          (path === currentDirectory ||
            !currentBootstrap.desktop.projects?.[path]?.archived),
      )
      .map((path) => ({
        id: path,
        name: projectLabel(path, currentBootstrap.desktop.projects?.[path]),
        path,
      }));
  });
  const pendingTargets = createMemo(() => {
    const currentTarget = pendingOpen();
    return currentTarget?.deferred
      ? [{ openId: props.openId, target: currentTarget }]
      : [];
  });
  return (
    <For
      each={pendingTargets()}
      keyed={(pendingTarget) => pendingTarget.openId}
    >
      {(pendingTarget) => {
        const [addProjectHostId, setAddProjectHostId] = createSignal<string>();
        const remoteTarget = createMemo(() => pendingTarget().target.remote);
        const pcs = createMemo<ChatPC[]>(() => {
          const availablePCs: ChatPC[] = [
            {
              id: local,
              name: translationDictionary().chatTargetLocal,
              online: true,
              local: true,
            },
            ...remoteHosts().map((host) => ({
              ...host,
              online: host.online !== false,
            })),
          ];
          const selectedRemote = remoteTarget();
          if (
            selectedRemote &&
            !availablePCs.some((pc) => pc.id === selectedRemote.host)
          ) {
            availablePCs.push({
              id: selectedRemote.host,
              name: selectedRemote.hostName,
              online: false,
            });
          }
          return availablePCs;
        });
        const selectedTarget = createMemo<ChatTarget>(() => {
          const currentTarget = pendingTarget().target,
            selectedRemote = currentTarget.remote;
          return selectedRemote
            ? { pc: selectedRemote.host, project: selectedRemote.project }
            : {
                pc: local,
                project:
                  currentTarget.cwd === bootstrap().generalCwd
                    ? undefined
                    : currentTarget.cwd,
              };
        });
        const addProjectHost = createMemo(() =>
          remoteHosts().find((host) => host.id === addProjectHostId()),
        );
        function selectTarget(nextTarget: ChatTarget) {
          const openId = pendingTarget().openId;
          useStore.setState((state) => {
            const currentPending = state.pendingOpens[openId];
            if (!currentPending?.deferred) return state;
            const selectedHost = state.remoteHosts.find(
              (host) => host.id === nextTarget.pc,
            );
            if (
              nextTarget.pc !== local &&
              (!selectedHost || selectedHost.online === false)
            )
              return state;
            const updatedTarget = {
              ...currentPending,
              cwd: selectedHost
                ? currentPending.cwd
                : (nextTarget.project ?? state.bootstrap.generalCwd),
              remote: selectedHost
                ? {
                    host: selectedHost.id,
                    hostName: selectedHost.name,
                    project: nextTarget.project,
                  }
                : undefined,
            };
            return {
              pendingOpens: { ...state.pendingOpens, [openId]: updatedTarget },
              ...(state.openId === openId
                ? { openingTarget: updatedTarget }
                : {}),
            };
          });
        }
        return (
          <>
            <ChatTargetTray
              pcs={pcs()}
              projects={{
                ...Object.fromEntries(
                  remoteHosts().map((host) => [
                    host.id,
                    remoteLists()[remoteListKey(host.id)] ??
                      (host.projects?.length ? host.projects : undefined),
                  ]),
                ),
                [local]: localProjects(),
              }}
              value={selectedTarget()}
              onChange={selectTarget}
              onConnect={() => {
                useStore.setState({ pairingConnectRequested: true });
                navigate("pairing");
              }}
              onAddProject={(pcId) =>
                pcId === local
                  ? rpc.send.addProject()
                  : setAddProjectHostId(pcId)
              }
              busy={props.busy}
            />
            <Show when={addProjectHost()}>
              {(host) => (
                <div class="pairing-motion">
                  <RemoteProjectPicker
                    host={host()}
                    initialTab="folders"
                    close={() => setAddProjectHostId(undefined)}
                    onAdded={(project) =>
                      selectTarget({ pc: host().id, project: project.id })
                    }
                  />
                </div>
              )}
            </Show>
          </>
        );
      }}
    </For>
  );
}
