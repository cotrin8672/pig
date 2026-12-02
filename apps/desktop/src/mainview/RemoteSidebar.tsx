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
import Plus from "@lucide/solid/icons/plus";
import SquarePen from "@lucide/solid/icons/square-pen";
import { navigate } from "./navigation";
import { ChatListRow } from "./patterns/ChatListRow";
import { Button } from "./primitives/Button";
import { IconButton } from "./primitives/IconButton";
import { RemoteFolderIcon, RemotePCIcon } from "./RemoteIcons";
import { RemoteProjectPicker } from "./RemoteProjectPicker";
import { remote } from "./remote-workspace";
import { openRemoteDraft, rpc } from "./rpc";
import { showError, useStore } from "./store";
import { usePathTooltip } from "./Tooltip";
import { findRemoteProject } from "./ui-selectors";

let openSequence = 0;
function ProjectChats(_props: { host: PairingHost; project: RemoteProject }) {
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
    (s) => findRemoteProject(s, _props.host.id, _props.project.id)?.path,
  );
  const activeChat = useStore((s) =>
    s.page === "remoteChat" &&
    s.remoteThread?.host === _props.host.id &&
    s.remoteThread.project === _props.project.id
      ? s.remoteThread.chat
      : undefined,
  );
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
          _props.host.id,
          _props.project.id,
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
    setOpening(true);
    try {
      const result = await remote(_props.host.id, {
        op: "open",
        chat: chat.chat,
      });
      if (seq !== openSequence || !alive) return;
      useStore.setState({
        remoteThread: {
          chat: result.chat,
          host: _props.host.id,
          hostName: _props.host.name,
          project: _props.project.id,
          projectName: _props.project.name,
          title: chat.title || "新しいチャット",
          view: result.view,
        },
      });
      navigate("remoteChat");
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
          <RemoteFolderIcon host={_props.host.id} />
          <span class="project-name">{_props.project.name}</span>
        </button>
        <IconButton
          disabled={opening() || _props.host.online === false}
          aria-label={`${_props.host.name}の${_props.project.name}で新しいチャット`}
          onClick={() => {
            ++openSequence;
            openRemoteDraft({
              host: _props.host.id,
              hostName: _props.host.name,
              project: _props.project.id,
            });
          }}
        >
          <SquarePen size={13} />
        </IconButton>
      </div>
      {expanded() && (
        <div class="project-threads">
          <For each={rows()} keyed={(c) => c.chat}>
            {(_item) => (
              <ChatListRow
                label={_item().title || "無題"}
                active={activeChat() === _item().chat}
                disabled={opening()}
                onClick={() => void open(_item())}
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
    <>
      <For each={hosts()} keyed={(h) => h.id}>
        {(_item3) => (
          <section class="sidebar-section">
            <div class="sidebar-section-heading">
              <h2>
                <RemotePCIcon host={_item3().id} /> {_item3().name}{" "}
                {_item3().online === false ? "· オフライン" : ""}
              </h2>
              <IconButton
                aria-label={`${_item3().name}からProjectを追加`}
                onClick={() => setPicker(_item3().id)}
              >
                <Plus size={14} />
              </IconButton>
            </div>
            {_item3().projects?.length ? (
              <For each={_item3().projects} keyed={(p) => p.id}>
                {(_item2) => (
                  <ProjectChats host={_item3()} project={_item2()} />
                )}
              </For>
            ) : (
              <Button onClick={() => setPicker(_item3().id)}>
                Projectを追加…
              </Button>
            )}
            {picker() === _item3().id && (
              <div class="pairing-motion">
                <RemoteProjectPicker
                  host={_item3()}
                  close={() => setPicker(undefined)}
                />
              </div>
            )}
          </section>
        )}
      </For>
    </>
  );
}
