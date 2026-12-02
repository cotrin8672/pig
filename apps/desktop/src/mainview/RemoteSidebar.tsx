import Plus from "@lucide/solid/icons/plus";
import SquarePen from "@lucide/solid/icons/square-pen";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onSettled,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { PairingHost } from "../shared/pairing";
import type { RemoteChatItem, RemoteProject } from "../shared/remote-workspace";
import { attributeValue } from "./element-attributes";
import { navigate } from "./navigation";
import { ChatListRow } from "./patterns/ChatListRow";
import { Button } from "./primitives/Button";
import { IconButton } from "./primitives/IconButton";
import { RemoteFolderIcon, RemotePCIcon } from "./RemoteIcons";
import { RemoteProjectPicker } from "./RemoteProjectPicker";
import { remote, remoteSessionId, showRemoteChat } from "./remote-workspace";
import { openRemoteDraft, rpc } from "./rpc";
import { showError, useStore } from "./store";
import { usePathTooltip } from "./Tooltip";
import { findRemoteProject } from "./ui-selectors";

let openSequence = 0;
function ProjectChats(props: { host: PairingHost; project: RemoteProject }) {
  const [expanded, setExpanded] = createSignal(false);
  const [rows, setRows] = createSignal<RemoteChatItem[]>([]);
  const [offset, setOffset] = createSignal(0);
  const [total, setTotal] = createSignal(0);
  const [retry, setRetry] = createSignal(0);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal(false);
  const [opening, setOpening] = createSignal(false);
  const pathTip = usePathTooltip("right");
  const projectPath = useStore(
    (s) => findRemoteProject(s, props.host.id, props.project.id)?.path,
  );
  const activeChat = useStore((s) => {
    const chat = s.page === "chat" && s.active && s.remoteChats[s.active];
    return chat &&
      chat.host === props.host.id &&
      chat.project === props.project.id
      ? chat.chat
      : undefined;
  });
  let alive = false;
  onSettled(() => {
    alive = true;
    return () => {
      alive = false;
    };
  });
  createEffect(
    createMemo(
      () =>
        [
          props.host.id,
          props.project.id,
          expanded(),
          offset(),
          retry(),
        ] as const,
      {
        equals: shallow,
      },
    ),
    ([hostId, projectId, isExpanded, start]) => {
      if (!isExpanded) return;
      let active = true;
      setBusy(true);
      setError(false);
      remote(hostId, {
        op: "list",
        project: projectId,
        offset: start,
      })
        .then(
          (result) => {
            if (!active) return;
            setTotal(result.total);
            setRows((old) =>
              start ? [...old.slice(0, start), ...result.chats] : result.chats,
            );
          },
          () => {
            if (active) setError(true);
          },
        )
        .finally(() => {
          if (active) setBusy(false);
        });
      const refresh = () => setRetry((n) => n + 1);
      window.addEventListener("remote-chat-created", refresh);
      return () => {
        active = false;
        window.removeEventListener("remote-chat-created", refresh);
      };
    },
  );
  async function open(chat: RemoteChatItem) {
    const seq = ++openSequence;
    // Already in the store, like an open local chat: show it at once.
    const id = remoteSessionId(props.host.id, chat.chat);
    if (useStore.getState().snapshots[id]) return navigate("chat", id);
    setOpening(true);
    try {
      const result = await remote(props.host.id, {
        op: "open",
        chat: chat.chat,
      });
      if (seq !== openSequence || !alive) return;
      showRemoteChat(
        {
          host: props.host.id,
          hostName: props.host.name,
          project: props.project.id,
          projectName: props.project.name,
          chat: chat.chat,
          view: result.view,
        },
        result.snapshot,
      );
    } catch (e) {
      showError(e);
    } finally {
      if (alive) setOpening(false);
    }
  }
  return (
    <section class="project">
      <div class="project-heading">
        <button
          class="project-toggle"
          type="button"
          aria-expanded={attributeValue(expanded())}
          {...pathTip(projectPath)}
          onClick={() => {
            setExpanded(!expanded());
            setOffset(0);
          }}
        >
          <RemoteFolderIcon host={props.host.id} />
          <span class="project-name">{props.project.name}</span>
        </button>
        <IconButton
          disabled={opening() || props.host.online === false}
          aria-label={`${props.host.name}の${props.project.name}で新しいチャット`}
          onClick={() => {
            ++openSequence;
            openRemoteDraft({
              host: props.host.id,
              hostName: props.host.name,
              project: props.project.id,
            });
          }}
        >
          <SquarePen size={13} />
        </IconButton>
      </div>
      {expanded() && (
        <div class="project-threads">
          <For each={rows()} keyed={(c) => c.chat}>
            {(item) => (
              <ChatListRow
                label={item().title || "無題"}
                active={activeChat() === item().chat}
                disabled={opening()}
                onClick={() => void open(item())}
              />
            )}
          </For>

          {busy() ? (
            <p class="sidebar-empty">読み込み中…</p>
          ) : error() ? (
            <Button onClick={() => setRetry((n) => n + 1)}>一覧を再取得</Button>
          ) : rows().length < total() ? (
            <Button onClick={() => setOffset(rows().length)}>
              以前のチャット
            </Button>
          ) : (
            !rows().length && (
              <p class="sidebar-empty">チャットはありません。</p>
            )
          )}
        </div>
      )}
    </section>
  );
}
export function RemoteSidebar() {
  const hosts = useStore((s) => s.remoteHosts);
  const [picker, setPicker] = createSignal<string>();
  onSettled(() => {
    let active = true,
      revision = 0;
    const load = () => {
      const ticket = ++revision;
      void rpc.request.remoteHosts({}).then(
        (next) => {
          if (active && ticket === revision)
            useStore.setState({ remoteHosts: next });
        },
        () => {},
      );
    };
    load();
    const timer = setInterval(load, 30000);
    window.addEventListener("remote-sidebar-changed", load);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("remote-sidebar-changed", load);
    };
  });
  return (
    <For each={hosts()} keyed={(h) => h.id}>
      {(item) => (
        <section class="sidebar-section">
          <div class="sidebar-section-heading">
            <h2>
              <RemotePCIcon host={item().id} /> {item().name}{" "}
              {item().online === false ? "· オフライン" : ""}
            </h2>
            <IconButton
              aria-label={`${item().name}からProjectを追加`}
              onClick={() => setPicker(item().id)}
            >
              <Plus size={14} />
            </IconButton>
          </div>
          {item().projects?.length ? (
            <For each={item().projects} keyed={(p) => p.id}>
              {(project) => <ProjectChats host={item()} project={project()} />}
            </For>
          ) : (
            <Button onClick={() => setPicker(item().id)}>Projectを追加…</Button>
          )}
          {picker() === item().id && (
            <div class="pairing-motion">
              <RemoteProjectPicker
                host={item()}
                close={() => setPicker(undefined)}
              />
            </div>
          )}
        </section>
      )}
    </For>
  );
}
