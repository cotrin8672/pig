/** @jsxImportSource @solidjs/web */
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type { PairingStatus } from "../shared/pairing";
import { ConnectBody, InviteBody } from "./PairingDialogs";
import { PairingTable } from "./PairingTable";
import { ConfirmButton } from "./patterns/ConfirmButton";
import { Sheet } from "./patterns/Sheet";
import { Button } from "./primitives/Button";
import { RemoteProjectPicker } from "./RemoteProjectPicker";
import { refreshRemoteSidebar } from "./remote-workspace";
import { rpc } from "./rpc";
import { showError, useStore } from "./store";

const errors = {
  storage:
    "接続先では登録済みの可能性があります。このPCの保存先を確認し、同じコードでもう一度接続してください。",
  invalid: "招待コードを最後まで貼り付けてください。",
  self: "このPCのコードです。別のPCで発行したコードを使ってください。",
  unreachable:
    "接続先に届きません。相手のPCで接続を許可しているか確認してください。",
  rejected: "コードが無効か期限切れです。新しいコードを作ってください。",
};
export function RemotePairing() {
  const [status, setStatus] = createSignal<PairingStatus>();
  const [dialog, setDialog] = createSignal<"connect" | "invite">();
  const connectRequested = useStore((s) => s.pairingConnectRequested);
  const [picker, setPicker] = createSignal<string>();
  const [value, setValue] = createSignal("");
  const [jobId, setJobId] = createSignal<number>();
  const [copied, setCopied] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const revision = {
    current: 0,
  };
  let alive = true,
    acting = false,
    connectInputRevision = 0;
  onCleanup(() => {
    alive = false;
    ++revision.current;
  });
  createEffect(
    createMemo(
      () => ({ requested: connectRequested(), pairingStatus: status() }),
      {
        equals: shallow,
      },
    ),
    ({ requested, pairingStatus }) => {
      if (requested && pairingStatus) {
        useStore.setState({
          pairingConnectRequested: false,
        });
        if (pairingStatus.available) {
          ++connectInputRevision;
          setJobId(
            pairingStatus.connect?.state === "connecting"
              ? pairingStatus.connect.id
              : undefined,
          );
          setValue("");
          setDialog("connect");
        }
      }
    },
  );
  const refresh = async () => {
    const ticket = ++revision.current;
    try {
      const nextStatus = await rpc.request.pairingStatus();
      if (alive && ticket === revision.current) {
        setStatus(nextStatus);
        setFailed(false);
      }
      return nextStatus;
    } catch (error) {
      if (alive && ticket === revision.current) setFailed(true);
      throw error;
    }
  };
  createEffect(
    () => dialog(),
    (requestedDialog) => {
      let active = true;
      let timer: ReturnType<typeof setTimeout> | undefined;
      async function update() {
        try {
          if (!(await refresh()).available) return;
        } catch {
          // refresh rejects stale generations before publishing failure.
        }
        if (active && alive)
          timer = setTimeout(update, requestedDialog ? 600 : 5000);
      }
      void update();
      return () => {
        active = false;
        ++revision.current;
        clearTimeout(timer);
      };
    },
  );
  async function act(operation: () => Promise<unknown>) {
    if (!alive || acting) return;
    acting = true;
    setBusy(true);
    try {
      await operation();
      if (alive) await refresh();
      refreshRemoteSidebar();
    } catch (error) {
      if (alive) showError(error);
    } finally {
      acting = false;
      if (alive) setBusy(false);
    }
  }
  const close = () => setDialog(undefined);
  const invite = createMemo(() => status()?.invite);
  const job = createMemo(() => {
    const currentConnect = status()?.connect;
    return currentConnect?.id === jobId() ? currentConnect : undefined;
  });
  const connectedJob = createMemo(() => {
    const currentConnect = job();
    return currentConnect?.state === "connected" ? currentConnect : undefined;
  });
  const jobError = createMemo(() => {
    const connectError = job()?.error;
    return connectError ? errors[connectError] : undefined;
  });
  const notice = createMemo(() => {
    const currentStatus = status();
    return failed()
      ? "接続情報を読み込めませんでした。"
      : !currentStatus
        ? "読み込み中…"
        : !currentStatus.available
          ? "PCのペアリングは Windows Tauri 版で利用できます。"
          : currentStatus.listener === "failed"
            ? "待ち受けが停止しました。再起動を試しています。"
            : currentStatus.listener === "starting"
              ? "待ち受けを開始しています…"
              : undefined;
  });
  const seen = (time?: number) =>
    time ? new Date(time).toLocaleString() : undefined;
  return (
    <div class="pairing-motion">
      <PairingTable
        addProjects={setPicker}
        disabled={busy() || !status()?.available || failed()}
        allow={!!status()?.allow}
        notice={notice()}
        rows={[
          ...(status()?.hosts ?? []).map((h) => ({
            ...h,
            out: true,
            seen: seen(h.lastSeen),
            sidebar: `${h.projects?.length ?? 0} 件`,
          })),
          ...(status()?.devices ?? []).map((d) => ({
            ...d,
            out: false,
            seen: seen(d.lastSeen),
          })),
        ]}
        setAllow={(allow) =>
          void act(() =>
            rpc.request.pairingSetAllow({
              allow,
            }),
          )
        }
        removeHost={(id) =>
          void act(() =>
            rpc.request.pairingRemoveHost({
              id,
            }),
          )
        }
        removeDevice={(id) =>
          void act(() =>
            rpc.request.pairingRevoke({
              id,
            }),
          )
        }
        rename={(id, name) =>
          void act(() =>
            rpc.request.pairingRename({
              id,
              name,
            }),
          )
        }
        openInvite={() =>
          void act(async () => {
            const currentInvite = invite();
            if (
              currentInvite &&
              !currentInvite.code &&
              !currentInvite.pairedWith
            ) {
              setDialog("invite");
              return;
            }
            const result = await rpc.request.pairingInvite();
            if (!alive) return;
            setStatus(
              (old) =>
                old && {
                  ...old,
                  invite: result,
                },
            );
            setDialog("invite");
          })
        }
        openConnect={() => {
          const currentConnect = status()?.connect;
          ++connectInputRevision;
          setJobId(
            currentConnect?.state === "connecting"
              ? currentConnect.id
              : undefined,
          );
          setValue("");
          setDialog("connect");
        }}
      />
      <Sheet
        open={dialog() === "invite"}
        title="PCを追加"
        onClose={close}
        footer={
          invite() && !invite()?.pairedWith ? (
            <ConfirmButton
              disabled={busy()}
              onConfirm={() =>
                void act(async () => {
                  await rpc.request.pairingCancelInvite();
                  if (alive) close();
                })
              }
            >
              コードを取り消す
            </ConfirmButton>
          ) : (
            <Button variant="primary" onClick={close}>
              完了
            </Button>
          )
        }
      >
        <Show
          when={invite()}
          fallback={
            <p role="status">
              招待が終了しました。新しいコードを作成してください。
            </p>
          }
        >
          {(currentInvite) => (
            <>
              {!currentInvite().code && !currentInvite().pairedWith ? (
                <>
                  <p>発行済みの招待があります。コードは再表示できません。</p>
                  <Button
                    disabled={busy()}
                    onClick={() => void act(() => rpc.request.pairingInvite())}
                  >
                    新しいコードに置き換える
                  </Button>
                </>
              ) : (
                <InviteBody
                  code={currentInvite().code}
                  peer={currentInvite().pairedWith}
                  stage={
                    currentInvite().pairedWith
                      ? "paired"
                      : copied() === currentInvite().code
                        ? "waiting"
                        : "idle"
                  }
                  left={Math.max(
                    0,
                    Math.ceil((currentInvite().expires - Date.now()) / 1000),
                  )}
                  onCopy={() => {
                    const copiedInvite = invite();
                    if (alive && copiedInvite) setCopied(copiedInvite.code);
                  }}
                />
              )}
            </>
          )}
        </Show>
      </Sheet>
      <Sheet
        open={dialog() === "connect"}
        title="PCに接続"
        onClose={close}
        footer={
          <Show when={connectedJob()}>
            {(connection) => (
              <>
                <Button onClick={close}>あとで</Button>
                <Button
                  variant="primary"
                  onClick={() => {
                    const hostId = connection().hostId;
                    close();
                    setPicker(hostId);
                  }}
                >
                  Projectを選ぶ…
                </Button>
              </>
            )}
          </Show>
        }
      >
        <ConnectBody
          c={{
            value: value(),
            setValue: (next) => {
              ++connectInputRevision;
              setJobId(undefined);
              setValue(next);
            },
            state: job()?.state ?? "input",
            step: job()?.step ?? -1,
            host: job()?.host,
            errorText: jobError(),
          }}
          submit={() => {
            const submittedCode = value(),
              requestedInputRevision = connectInputRevision;
            void act(async () => {
              const result = await rpc.request.pairingConnect({
                code: submittedCode,
              });
              if (alive && connectInputRevision === requestedInputRevision)
                setJobId(result.id);
            });
          }}
        />
      </Sheet>
      <For
        each={status()?.hosts.filter((host) => host.id === picker())}
        keyed={(host) => host.id}
      >
        {(host) => (
          <RemoteProjectPicker
            host={host()}
            close={() => {
              setPicker(undefined);
              void refresh().catch((error) => {
                if (alive) showError(error);
              });
            }}
          />
        )}
      </For>
    </div>
  );
}
