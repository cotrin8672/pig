import Link2 from "@lucide/solid/icons/link-2";
import Monitor from "@lucide/solid/icons/monitor";
import Plus from "@lucide/solid/icons/plus";
import SquarePen from "@lucide/solid/icons/square-pen";
import type { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onSettled,
  untrack,
} from "solid-js";
import { attributeValue } from "../../mainview/element-attributes";
import { IndicatorDot } from "../../mainview/IndicatorDot";
import {
  CONNECT_STEPS,
  ConnectBody,
  type ConnectState,
  InviteBody,
  type InviteStage,
} from "../../mainview/PairingDialogs";
import { ConfirmButton } from "../../mainview/patterns/ConfirmButton";
import { Sheet } from "../../mainview/patterns/Sheet";
import { Button } from "../../mainview/primitives/Button";
import { RemoteProjectPicker } from "../../mainview/RemoteProjectPicker";
import { SessionList } from "../../mainview/SessionList";
import { ProjectSessions } from "../../mainview/SidebarSessions";
import { useStore } from "../../mainview/store";
import { TooltipLayer, useTooltip } from "../../mainview/Tooltip";
import { setStoryRemoteProjectRequests } from "../browser-rpc";
import SidebarPreview from "../current-ui/SidebarPreview";
import "../../mainview/settings.css";
import "./remote-pairing-story.css";
import "../motion/snappy-motion.css";

/*
 * Shared by the Remote Pairing stories. 構成の根拠（2026-11 調査）:
 * - Codex（ChatGPT desktop）: Settings > Connections の「Control other devices」で接続先PCを登録し、
 *   サイドバーの「Add project → Remote」で接続先PC上のフォルダーを選ぶと Remote Project として並ぶ。
 * - openai/codex#24295: 「接続先 → Project → チャット」のまとまりが強く要望されている。
 *   pig は接続先PCごとにサイドバーの欄を作る。
 * - OpenCode / Conductor / Claude Code: 招待コード（QR）・失効までの残り時間・端末一覧と即時失効。
 * PC 同士ではカメラを前提にできないため、QR ではなく招待コードのコピー＆貼り付けにする。
 */

export const HOST_NAME = "自宅PC";
export const NEW_DEVICE = "Surface Laptop";
export const remote = (path: string) => `pig-remote://home/${path}`;
export const HOST_CHATS = remote("general");
const BASE = "C:/Users/gummy/ghq/github.com/cotrin8672";

export type RemoteProject = { cwd: string; path: string; titles: string[] };
export const hostProjects: RemoteProject[] = [
  {
    cwd: remote(`${BASE}/pig`),
    path: `${BASE}/pig`,
    titles: ["Remote Pairing の設計", "スクロールバーの端を修正"],
  },
  {
    cwd: remote(`${BASE}/piris`),
    path: `${BASE}/piris`,
    titles: ["画像の取り込みを高速化"],
  },
  {
    cwd: remote(`${BASE}/url-product-compare`),
    path: `${BASE}/url-product-compare`,
    titles: ["価格表の比較ロジック"],
  },
  {
    cwd: remote("C:/Users/gummy/dotfiles"),
    path: "C:/Users/gummy/dotfiles",
    titles: ["mise の設定を整理"],
  },
];
export const hostChatTitles = [
  "引っ越しの手続きメモ",
  "論文の要約",
  "旅行の予定",
];
// Folders on the host, for adding a folder that is not a project yet.
const folderTree: Record<string, string[]> = {
  [remote(`${BASE}/pig`)]: ["apps", "docs", "packages"],
  [remote(`${BASE}/pig/apps`)]: ["desktop"],
  [remote(`${BASE}/piris`)]: ["src"],
};

export type Device = {
  id: string;
  name: string;
  online: boolean;
  seen: string;
};
export type Host = {
  id: string;
  name: string;
  online: boolean;
  chats: boolean;
  projects: string[];
};
export type Dialog = "invite" | "connect" | "add" | "add-folder";
export interface PairingArgs {
  allow: boolean;
  devices: Device[];
  hosts: Host[];
  dialog?: Dialog;
  connectError?: boolean;
}

export const sampleDevices: Device[] = [
  { id: "lab", name: "研究室PC", online: true, seen: "" },
  { id: "laptop", name: "ThinkPad X1", online: false, seen: "2日前" },
];
export const sampleHome: Host = {
  id: "home",
  name: HOST_NAME,
  online: true,
  chats: true,
  projects: [hostProjects[0].cwd, hostProjects[1].cwd],
};

export const INVITE =
  "pig-pair:1:8f3c91a4e0b7d2654c19f83a7e20b4d1c58a9e3f27b604d1e8c3a5f7b290a91e:4d7e1b90c3a25f84e61d20b9a7c3f5821e4d9a6c0b7f382e5a1d9c4b6e80f213";
const INVITE_SECONDS = 12 * 60 * 60;
const DEMO_PAIR_MS = 2500;
const CONNECT_STEP_MS = 450;
// Collapse time of `.snappy-collapse`; the row is removed after it closes.
const COLLAPSE_MS = 120;

export const leaf = (path: string) => path.split("/").pop() ?? path;
export const projectName = (cwd: string) =>
  leaf(hostProjects.find((p) => p.cwd === cwd)?.path ?? cwd);
const projectOption = (id: string) => ({
  id,
  name: id === HOST_CHATS ? "Projectなしのチャット" : projectName(id),
});

/** Storybook simulation only; no device is contacted. */
export function useConnect(initial = "", initiallyFailed = false) {
  const [value, setValue] = createSignal(initial);
  const [step, setStep] = createSignal(initiallyFailed ? 0 : -1);
  const [failed, setFailed] = createSignal(initiallyFailed);
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    clearInterval(timer);
    timer = undefined;
  };
  onCleanup(stop);
  const state = createMemo<ConnectState>(() =>
    failed()
      ? "error"
      : step() >= CONNECT_STEPS.length
        ? "connected"
        : step() >= 0
          ? "connecting"
          : "input",
  );
  function clear(next = "") {
    stop();
    setValue(next);
    setStep(-1);
    setFailed(false);
  }
  return {
    get value() {
      return value();
    },
    get step() {
      return step();
    },
    get state() {
      return state();
    },
    setValue: clear,
    submit(onConnected?: () => void) {
      const code = value().trim();
      if (!code || state() === "connecting" || state() === "connected") return;
      setStep(0);
      const valid = code.startsWith("pig-pair:1:");
      setFailed(!valid);
      if (!valid) return;
      let next = 0;
      timer = setInterval(() => {
        setStep(++next);
        if (next >= CONNECT_STEPS.length) {
          stop();
          onConnected?.();
        }
      }, CONNECT_STEP_MS);
    },
    reset: () => clear(),
    cancel: stop,
  };
}
export type Connect = ReturnType<typeof useConnect>;

/** Puts the host's chats into the preview store so the production lists render them. */
function useHostSessions() {
  onSettled(() => {
    const now = Date.now();
    const infos = (cwd: string, titles: string[]) =>
      titles.map((title, index) => ({
        id: `${cwd}#${index}`,
        cwd,
        title,
        modified: now - (index + 1) * 3_600_000,
      }));
    useStore.setState((state) => ({
      sessions: {
        ...state.sessions,
        [HOST_CHATS]: infos(HOST_CHATS, hostChatTitles),
        ...Object.fromEntries(
          hostProjects.map((p) => [p.cwd, infos(p.cwd, p.titles)]),
        ),
      },
    }));
  });
}

/** All pairing state of one story: every layout drives the same flows. */
export function usePairing(args: PairingArgs) {
  useHostSessions();
  const initial = untrack(() => ({
    allow: args.allow,
    devices: args.devices,
    hosts: args.hosts,
    dialog: args.dialog,
    connectError: args.connectError,
  }));
  const [allow, setAllowState] = createSignal(initial.allow);
  const [devices, setDevices] = createSignal(initial.devices);
  const [hosts, setHosts] = createSignal(initial.hosts);
  {
    const registered = new Set(hostProjects.map(({ cwd }) => cwd));
    const disposeRequests = setStoryRemoteProjectRequests({
      remoteWorkspace({ query }) {
        switch (query.op) {
          case "projects":
            return [HOST_CHATS, ...registered].map(projectOption);
          case "folders": {
            const { parent } = query;
            return (
              parent
                ? (folderTree[parent] ?? []).map((name) => `${parent}/${name}`)
                : [...registered]
            ).map(projectOption);
          }
          case "addFolder":
            registered.add(query.folder);
            return projectOption(query.folder);
          default:
            throw new Error("この操作はプレビューに接続していません。");
        }
      },
      remoteProjectsSave({ id, projects }) {
        setHosts((list) =>
          list.map((host) =>
            host.id === id
              ? {
                  ...host,
                  chats: projects.some((p) => p.id === HOST_CHATS),
                  projects: projects
                    .filter((p) => p.id !== HOST_CHATS)
                    .map((p) => p.id),
                }
              : host,
          ),
        );
        return true;
      },
    });
    onCleanup(disposeRequests);
  }
  const [leaving, setLeaving] = createSignal<string[]>([]);
  const [open, setOpen] = createSignal<Dialog | undefined>(initial.dialog);
  const [inviteStage, setInviteStage] = createSignal<InviteStage>("idle");
  const paired = createMemo(() => inviteStage() === "paired");
  const [expires, setExpires] = createSignal<number | undefined>(
    initial.dialog === "invite"
      ? Date.now() + INVITE_SECONDS * 1000
      : undefined,
  );
  const [now, setNow] = createSignal(Date.now());
  const connection = useConnect(
    initial.connectError ? "無効なコード" : "",
    initial.connectError,
  );
  let pairTimer: ReturnType<typeof setTimeout> | undefined;
  const removalTimers = new Set<ReturnType<typeof setTimeout>>();
  createEffect(expires, (expiry) => {
    if (!expiry) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  });
  onCleanup(() => {
    clearTimeout(pairTimer);
    for (const timer of removalTimers) clearTimeout(timer);
  });

  function later(id: string, done: () => void) {
    setLeaving((ids) => [...ids, id]);
    const timer = setTimeout(() => {
      removalTimers.delete(timer);
      done();
      setLeaving((ids) => ids.filter((other) => other !== id));
    }, COLLAPSE_MS);
    removalTimers.add(timer);
  }
  function cancelInvite() {
    clearTimeout(pairTimer);
    setExpires(undefined);
    setOpen(undefined);
  }
  const model = {
    get allow() {
      return allow();
    },
    get devices() {
      return devices();
    },
    get hosts() {
      return hosts();
    },
    get leaving() {
      return leaving();
    },
    get open() {
      return open();
    },
    get paired() {
      return paired();
    },
    get inviteStage() {
      return inviteStage();
    },
    get expires() {
      return expires();
    },
    get left() {
      const expiry = expires();
      return expiry ? Math.max(0, Math.round((expiry - now()) / 1000)) : 0;
    },
    connection,
    setOpen,
    setAllow(next: boolean) {
      setAllowState(next);
      if (!next) cancelInvite();
    },
    removeDevice: (id: string) =>
      later(id, () => setDevices((list) => list.filter((d) => d.id !== id))),
    removeHost: (id: string) =>
      later(id, () => setHosts((list) => list.filter((h) => h.id !== id))),
    rename(id: string, name: string) {
      setHosts((list) =>
        list.map((h) => (h.id === id && name ? { ...h, name } : h)),
      );
      setDevices((list) =>
        list.map((d) => (d.id === id && name ? { ...d, name } : d)),
      );
    },
    openInvite() {
      if (!expires()) setExpires(Date.now() + INVITE_SECONDS * 1000);
      setInviteStage("idle");
      setOpen("invite");
    },
    cancelInvite,
    closeInvite() {
      setOpen(undefined);
      if (paired()) setExpires(undefined);
    },
    copied() {
      clearTimeout(pairTimer);
      if (!paired()) setInviteStage("waiting");
      pairTimer = setTimeout(() => {
        setInviteStage("paired");
        setDevices((list) => [
          { id: `pc-${Date.now()}`, name: NEW_DEVICE, online: true, seen: "" },
          ...list,
        ]);
      }, DEMO_PAIR_MS);
    },
    openConnect() {
      connection.reset();
      setOpen("connect");
    },
    closeConnect() {
      connection.cancel();
      setOpen(undefined);
    },
    submitCode() {
      connection.submit(() => {
        setHosts((list) =>
          list.length
            ? list
            : [
                {
                  id: "home",
                  name: HOST_NAME,
                  online: true,
                  chats: false,
                  projects: [],
                },
              ],
        );
      });
    },
    /** Shows or hides one host item (a project cwd, or HOST_CHATS) in the sidebar. */
    toggleShown(hostId: string, item: string, shown: boolean) {
      setHosts((list) =>
        list.map((host) => {
          if (host.id !== hostId) return host;
          if (item === HOST_CHATS) return { ...host, chats: shown };
          const rest = host.projects.filter((cwd) => cwd !== item);
          return { ...host, projects: shown ? [...rest, item] : rest };
        }),
      );
    },
  };
  return model;
}
export type Pairing = ReturnType<typeof usePairing>;

/** Grows in and collapses out, so lists never jump. */
function Grow(props: { leaving?: boolean; children: JSX.Element }) {
  return (
    <div
      class="snappy-collapse mac-grow"
      data-open={props.leaving ? undefined : ""}
      inert={props.leaving}
    >
      <div>{props.children}</div>
    </div>
  );
}

export function AddRow(props: {
  disabled?: boolean;
  onClick: () => void;
  children: JSX.Element;
}) {
  return (
    <button
      type="button"
      class="mac-add-row"
      disabled={props.disabled}
      onClick={() => props.onClick()}
    >
      <Plus size={14} aria-hidden="true" />
      {props.children}
    </button>
  );
}

/** The host's section in the sidebar: chats without a project, then its projects. */
function RemoteHostSection(props: { host: Host; onAdd: () => void }) {
  const tooltip = useTooltip();
  return (
    <section class="sidebar-section remote-host" aria-label={props.host.name}>
      <div class="sidebar-section-heading">
        <h2>
          <Monitor size={11} aria-hidden="true" />
          {props.host.name}
          {props.host.online ? (
            <IndicatorDot state="completed" label="接続中" />
          ) : (
            <span class="remote-host-offline">オフライン</span>
          )}
        </h2>
        <span class="remote-host-actions">
          <button
            type="button"
            aria-label={`${props.host.name}で新しいチャット`}
            disabled={!props.host.online}
            {...tooltip(() => ({
              tier: "label",
              side: "top",
              label: `${props.host.name}で新しいチャット`,
            }))}
          >
            <SquarePen size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`${props.host.name}からProjectを追加`}
            disabled={!props.host.online}
            onClick={() => props.onAdd()}
            {...tooltip({ tier: "label", side: "top", label: "Projectを追加" })}
          >
            <Plus size={14} aria-hidden="true" />
          </button>
        </span>
      </div>
      <Grow leaving={!props.host.chats}>
        <SessionList cwd={HOST_CHATS} />
      </Grow>
      <For each={props.host.projects}>
        {(cwd) => (
          <Grow>
            <ProjectSessions cwd={cwd} />
          </Grow>
        )}
      </For>
      {!props.host.chats && !props.host.projects.length && (
        <AddRow onClick={() => props.onAdd()}>
          {props.host.name}のProjectを追加
        </AddRow>
      )}
    </section>
  );
}

function PairingSheets(props: { p: Pairing }) {
  const pickers = createMemo(() => {
    const pairing = props.p;
    return (pairing.open === "add" || pairing.open === "add-folder") &&
      pairing.hosts[0]
      ? pairing.hosts.slice(0, 1)
      : [];
  });
  return (
    <>
      <Sheet
        open={props.p.open === "invite"}
        title="PCを追加"
        onClose={() => props.p.closeInvite()}
        footer={
          props.p.paired ? (
            <Button variant="primary" onClick={() => props.p.closeInvite()}>
              完了
            </Button>
          ) : (
            <ConfirmButton onConfirm={() => props.p.cancelInvite()}>
              コードを取り消す
            </ConfirmButton>
          )
        }
      >
        <InviteBody
          code={INVITE}
          peer={NEW_DEVICE}
          left={props.p.left}
          stage={props.p.inviteStage}
          onCopy={() => props.p.copied()}
        />
      </Sheet>

      <Sheet
        open={props.p.open === "connect"}
        title="PCに接続"
        onClose={() => props.p.closeConnect()}
        footer={
          props.p.connection.state === "connected" ? (
            <>
              <Button onClick={() => props.p.closeConnect()}>あとで</Button>
              <Button variant="primary" onClick={() => props.p.setOpen("add")}>
                Projectを選ぶ…
              </Button>
            </>
          ) : undefined
        }
      >
        <ConnectBody
          c={{ ...props.p.connection, host: HOST_NAME }}
          submit={() => props.p.submitCode()}
        />
      </Sheet>

      <For each={pickers()} keyed={(host) => host.id}>
        {(host) => (
          <RemoteProjectPicker
            host={{
              ...host(),
              projects: [
                ...(host().chats ? [HOST_CHATS] : []),
                ...host().projects,
              ].map(projectOption),
            }}
            initialTab={props.p.open === "add-folder" ? "folders" : "projects"}
            close={() => props.p.setOpen(undefined)}
          />
        )}
      </For>
    </>
  );
}

/** The real sidebar with remote sections, the Pairing icon, and every sheet. */
export function PairingShell(props: {
  p: Pairing;
  /** Whether the Pairing page is the one shown. */
  active?: boolean;
  children: JSX.Element;
}) {
  const tooltip = useTooltip();
  const anyOnline = createMemo(
    () =>
      (props.p.allow && props.p.devices.some((device) => device.online)) ||
      props.p.hosts.some((host) => host.online),
  );
  return (
    <SidebarPreview
      sessionsAfter={
        <For each={props.p.hosts} keyed={(host) => host.id}>
          {(host) => (
            <RemoteHostSection
              host={host()}
              onAdd={() => props.p.setOpen("add")}
            />
          )}
        </For>
      }
      afterStatistics={
        <button
          type="button"
          class={`sidebar-icon ${(props.active ?? true) ? "active" : ""}`}
          aria-label={`Pairing: ${props.p.allow ? "接続を許可中" : "オフ"}`}
          aria-pressed={attributeValue(props.active ?? true)}
          {...tooltip({ tier: "label", side: "top", label: "Pairing" })}
        >
          <Link2 size={16} aria-hidden="true" />
          {(props.p.allow || props.p.hosts.length > 0) && (
            <span
              class={`sidebar-provider-dot ${anyOnline() ? "connected" : ""}`}
              aria-hidden="true"
            />
          )}
        </button>
      }
      main={
        <div class="pairing-motion">
          {props.children}
          <PairingSheets p={props.p} />
        </div>
      }
    />
  );
}

/** Wraps a layout with the shared state, shell and tooltips. */
export function PairingStory(props: {
  args: PairingArgs;
  page: (p: Pairing) => JSX.Element;
  pageActive?: boolean;
}) {
  return (
    <TooltipLayer>
      <PairingHost
        args={props.args}
        page={props.page}
        pageActive={props.pageActive}
      />
    </TooltipLayer>
  );
}
function PairingHost(props: {
  args: PairingArgs;
  page: (p: Pairing) => JSX.Element;
  pageActive?: boolean;
}) {
  const p = usePairing(props.args);
  return (
    <PairingShell p={p} active={props.pageActive}>
      {props.page(p)}
    </PairingShell>
  );
}
