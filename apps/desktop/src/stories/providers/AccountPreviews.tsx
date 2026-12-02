/** @jsxImportSource @solidjs/web */

import Brain from "@lucide/solid/icons/brain";
import Check from "@lucide/solid/icons/check";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import ChevronRight from "@lucide/solid/icons/chevron-right";
import Clock3 from "@lucide/solid/icons/clock-3";
import Image from "@lucide/solid/icons/image";
import LoaderCircle from "@lucide/solid/icons/loader-circle";
import Lock from "@lucide/solid/icons/lock";
import LogIn from "@lucide/solid/icons/log-in";
import LogOut from "@lucide/solid/icons/log-out";
import Pencil from "@lucide/solid/icons/pencil";
import Plus from "@lucide/solid/icons/plus";
import Settings2 from "@lucide/solid/icons/settings-2";
import SquarePen from "@lucide/solid/icons/square-pen";
import Trash2 from "@lucide/solid/icons/trash";
import X from "@lucide/solid/icons/x";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  Show,
  untrack,
} from "solid-js";
import { attributeValue } from "../../mainview/element-attributes";
import { ProviderIcon } from "../../mainview/ProviderIcon";
import { ProviderDetail } from "../../mainview/Providers";
import { ActionsMenu } from "../../mainview/patterns/ActionsMenu";
import { ConfirmButton } from "../../mainview/patterns/ConfirmButton";
import { InlineRename } from "../../mainview/patterns/InlineRename";
import { Chip } from "../../mainview/primitives/Chip";
import { useStore } from "../../mainview/store";
import {
  type Account,
  accounts,
  type Choice,
  choiceKey,
  models,
  modelsOf,
  otherProviders,
  shortLabel,
} from "./accounts-data";
import "./accounts.css";
import "../../mainview/patterns/dialog-frame.css";
import "../../mainview/patterns/picker-option.css";
import { Button } from "../../mainview/primitives/Button";
import { SearchField } from "../../mainview/primitives/SearchField";
import { Spinner } from "../../mainview/primitives/Spinner";

type Row = Omit<Account, "state"> & {
  state: Account["state"] | "signing-in";
};
const subscription = new Set(["openai-codex", "anthropic"]);
const stateLabel = {
  online: "接続済み",
  "signed-out": "サインインが必要",
  "signing-in": "サインイン中",
} as const;

/** Left-side status keeps the right edge free for the row's actions. */
function Dot(props: { state?: Row["state"] }) {
  return (
    <Show
      when={props.state === "signing-in"}
      fallback={
        !props.state ? (
          <span class="acp-dot" aria-hidden="true" />
        ) : (
          <span
            class="acp-dot"
            data-state={props.state}
            role="img"
            aria-label={stateLabel[props.state]}
            title={stateLabel[props.state]}
          />
        )
      }
    >
      <LoaderCircle size={8} class="spinner acp-dot-slot" />
    </Show>
  );
}

// Seed the real store so the detail pane is the production ProviderDetail + ProviderModels.
useStore.setState((state) => ({
  settings: { ...state.settings, language: "ja" },
  bootstrap: {
    ...state.bootstrap,
    providers: [...new Set(accounts.map((a) => a.provider))].map((id) => ({
      id,
      name: accounts.find((a) => a.provider === id)?.providerName ?? id,
      oauth: subscription.has(id) ? { subscription: true } : undefined,
      apiKey: !subscription.has(id),
      configured: true,
      stored: true,
      source: subscription.has(id) ? "OAuth" : "stored",
      extension: false,
    })),
    models: models.map((m) => ({
      provider: m.provider,
      id: m.id,
      name: m.name,
      contextWindow: m.context,
      maxTokens: 128_000,
      reasoning: m.reasoning,
      vision: m.vision,
    })),
    disabledModels: [],
  },
}));

/** Unchanged detail pane: only the title and connection reflect the selected account. */
function AccountDetail(props: { account: Row }) {
  const provider = useStore((s) =>
    s.bootstrap.providers.find((p) => p.id === props.account.provider),
  );
  const online = createMemo(() => props.account.state === "online");
  return (
    <Show when={provider()}>
      {(currentProvider) => (
        <ProviderDetail
          provider={{
            ...currentProvider(),
            name: props.account.label,
            configured: online(),
            stored: online(),
            source: online() ? currentProvider().source : undefined,
          }}
        />
      )}
    </Show>
  );
}
function AccountItem(props: {
  account: Row;
  selected: boolean;
  onSelect: () => void;
  onRename: (label: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onRemove: () => void;
}) {
  const [renaming, setRenaming] = createSignal(false);
  return (
    <div
      class="acp-row"
      data-nested="true"
      aria-current={attributeValue(props.selected || undefined)}
    >
      {renaming() ? (
        <div class="provider-row acp-renaming">
          <Dot state={props.account.state} />
          <InlineRename
            value={props.account.label}
            label="アカウント名"
            placeholder={props.account.label}
            onCommit={props.onRename}
            onDone={() => setRenaming(false)}
          />
        </div>
      ) : (
        <button
          type="button"
          class="provider-row"
          onClick={() => props.onSelect()}
        >
          <Dot state={props.account.state} />
          <span class="provider-row-name">{props.account.label}</span>
          {props.account.standard && <Chip variant="tag">既定</Chip>}
        </button>
      )}
      {!renaming() && (
        <div class="acp-row-actions">
          <ActionsMenu label={`アカウントの操作: ${props.account.label}`}>
            {(close) => (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    setRenaming(true);
                  }}
                >
                  <Pencil size={13} />
                  名前を変更
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    close();
                    if (props.account.state === "online") props.onSignOut();
                    else props.onSignIn();
                  }}
                >
                  {props.account.state === "online" ? (
                    <LogOut size={13} />
                  ) : (
                    <LogIn size={13} />
                  )}
                  {props.account.state === "online"
                    ? "サインアウト"
                    : "サインイン"}
                </button>
                {!props.account.standard && (
                  <ConfirmButton
                    role="menuitem"
                    class="session-menu-delete"
                    onConfirm={() => {
                      close();
                      props.onRemove();
                    }}
                  >
                    <Trash2 size={13} />
                    アカウントを削除
                  </ConfirmButton>
                )}
              </>
            )}
          </ActionsMenu>
        </div>
      )}
    </div>
  );
}

/** `OpenAI Codex 1`, `OpenAI Codex 2`, …: the lowest number not yet used. */
function nextLabel(providerName: string, rows: Row[]) {
  for (let n = 1; ; n++) {
    const label = `${providerName} ${n}`;
    if (!rows.some((row) => row.label === label)) return label;
  }
}

function ProviderGroup(props: {
  provider: string;
  rows: Row[];
  selected: string;
  onSelect: (key: string) => void;
  onRows: (change: (rows: Row[]) => Row[]) => void;
  onSignIn: (account?: Row) => void;
}) {
  const [expanded, setExpanded] = createSignal(true);
  const firstAccount = createMemo(() => props.rows[0]);
  const nested = createMemo(() => props.rows.length > 1);
  const canAdd = createMemo(
    () =>
      subscription.has(props.provider) && firstAccount()?.state === "online",
  );
  const patch = (key: string, change: Partial<Row>) =>
    props.onRows((all) =>
      all.map((row) => (row.key === key ? { ...row, ...change } : row)),
    );
  return (
    <Show when={firstAccount()}>
      {(first) => (
        <div class="acp-provider-group">
          <div
            class="acp-row"
            aria-current={attributeValue(
              (!nested() && first().key === props.selected) || undefined,
            )}
          >
            <button
              type="button"
              class="provider-row"
              aria-expanded={attributeValue(nested() ? expanded() : undefined)}
              onClick={() => {
                if (nested()) setExpanded((previous) => !previous);
                else props.onSelect(first().key);
              }}
            >
              {nested() ? (
                <ChevronRight
                  class="acp-chevron"
                  size={12}
                  aria-hidden="true"
                />
              ) : (
                <Dot state={first().state} />
              )}
              <ProviderIcon provider={props.provider} size={16} />
              <span class="provider-row-name">{first().providerName}</span>
            </button>
            {canAdd() && (
              <div class="acp-row-actions" data-visible="true">
                <button
                  type="button"
                  aria-label={`${first().providerName} にアカウントを追加`}
                  title="アカウントを追加"
                  onClick={() => {
                    setExpanded(true);
                    props.onSignIn();
                  }}
                >
                  <Plus size={13} />
                </button>
              </div>
            )}
          </div>
          {nested() && expanded() && (
            <For each={props.rows} keyed={(row) => row.key}>
              {(row) => (
                <AccountItem
                  account={row()}
                  selected={row().key === props.selected}
                  onSelect={() => props.onSelect(row().key)}
                  onRename={(label) => patch(row().key, { label })}
                  onSignIn={() => props.onSignIn(row())}
                  onSignOut={() => patch(row().key, { state: "signed-out" })}
                  onRemove={() => {
                    const key = row().key;
                    props.onRows((all) =>
                      all.filter((account) => account.key !== key),
                    );
                  }}
                />
              )}
            </For>
          )}
        </div>
      )}
    </Show>
  );
}

/**
 * Stand-in for the app's existing OAuth sign-in card (OAuthLoginDialog),
 * which "+" opens unchanged. Production keeps its real prompts and links.
 */
function SignInCard(props: {
  providerName: string;
  provider: string;
  onCancel: () => void;
  onSuccess: () => void;
}) {
  // Preview only: the browser "completes" sign-in after a moment.
  const onSuccess = untrack(() => props.onSuccess);
  createEffect(
    () => undefined,
    () => {
      const timer = setTimeout(onSuccess, 2400);
      return () => clearTimeout(timer);
    },
  );
  return (
    <div class="dialog-frame acp-signin" role="dialog" aria-label="サインイン">
      <div class="dialog-heading">
        <h2>
          <ProviderIcon provider={props.provider} size={22} />
          {props.providerName} にサインイン
        </h2>
        <button
          type="button"
          aria-label="閉じる"
          onClick={() => props.onCancel()}
        >
          <X size={16} />
        </button>
      </div>
      <div class="oauth-status status" role="status">
        <Spinner size={14} /> サインイン中…
      </div>
      <div class="oauth-block">
        <p>ブラウザでサインインを完了してください。</p>
        <button type="button" class="accent-link">
          サインインページを再度開く
        </button>
      </div>
      <div class="dialog-actions">
        <button type="button" onClick={() => props.onCancel()}>
          キャンセル
        </button>
      </div>
    </div>
  );
}

/** Accounts nest under their Provider; "+" opens sign-in, and success adds the row. */
export function ProvidersNested(props: {
  initial?: Row[];
  /** Open the sign-in card for this Provider, as right after pressing "+". */
  adding?: string;
}) {
  const initialRows = untrack(() => props.initial ?? accounts);
  const [rows, setRows] = createSignal<Row[]>(initialRows);
  const [selected, setSelected] = createSignal(
    initialRows.find((a) => !a.standard)?.key ?? initialRows[0]?.key ?? "",
  );
  const [signIn, setSignIn] = createSignal<
    { provider: string; key?: string } | undefined
  >(
    untrack(() => {
      const provider = props.adding;
      return provider ? { provider } : undefined;
    }),
  );
  const providers = createMemo(() => [
    ...new Set(rows().map((account) => account.provider)),
  ]);
  const detailAccounts = createMemo(() => {
    const current =
      rows().find((account) => account.key === selected()) ?? rows()[0];
    return current ? [current] : [];
  });
  const signInTargets = createMemo(() => {
    const request = signIn();
    if (!request) return [];
    const account = rows().find((row) => row.provider === request.provider);
    return account ? [{ request, providerName: account.providerName }] : [];
  });
  return (
    <div class="acp-page">
      <h1>Providers</h1>
      <p class="muted page-description">
        サブスクリプションやAPIキーを接続します。接続済みのサブスクリプションは「+」で別のアカウントを追加できます。
      </p>
      <div class="providers-layout">
        <div class="provider-browser">
          <SearchField
            aria-label="Providerを検索"
            placeholder="Providerを検索"
          />
          <div class="provider-groups">
            <h2 class="provider-group-title">接続済み</h2>
            <For each={providers()}>
              {(provider) => (
                <ProviderGroup
                  provider={provider}
                  rows={rows().filter((row) => row.provider === provider)}
                  selected={selected()}
                  onSelect={setSelected}
                  onSignIn={(account) =>
                    setSignIn({ provider: provider, key: account?.key })
                  }
                  onRows={(change) => {
                    const providerId = provider;
                    setRows((all) => {
                      const at = all.findIndex(
                        (r) => r.provider === providerId,
                      );
                      const rest = all.filter((r) => r.provider !== providerId);
                      const next = change(
                        all.filter((r) => r.provider === providerId),
                      );
                      return [...rest.slice(0, at), ...next, ...rest.slice(at)];
                    });
                  }}
                />
              )}
            </For>
            <h2 class="provider-group-title">Providers</h2>
            <For each={otherProviders} keyed={(provider) => provider.id}>
              {(provider) => (
                <div class="acp-row">
                  <button type="button" class="provider-row">
                    <Dot />
                    <ProviderIcon provider={provider().id} size={16} />
                    <span class="provider-row-name">{provider().name}</span>
                  </button>
                </div>
              )}
            </For>
          </div>
        </div>
        <For each={detailAccounts()} keyed={(account) => account.key}>
          {(account) => <AccountDetail account={account()} />}
        </For>
      </div>
      <For each={signInTargets()} keyed={(target) => target.request}>
        {(target) => {
          const request = untrack(() => target().request);
          return (
            <SignInCard
              provider={request.provider}
              providerName={target().providerName}
              onCancel={() => setSignIn(undefined)}
              onSuccess={() => {
                if (signIn() !== request) return;
                const providerName = target().providerName;
                const key = request.key ?? `${request.provider}-${Date.now()}`;
                setRows((all) => {
                  if (request.key)
                    return all.map(
                      (r): Row =>
                        r.key === key ? { ...r, state: "online" } : r,
                    );
                  const mine = all.filter(
                    (r) => r.provider === request.provider,
                  );
                  const last = mine.at(-1);
                  const at = last ? all.indexOf(last) + 1 : 0;
                  const added: Row = {
                    key,
                    provider: request.provider,
                    providerName,
                    label: nextLabel(providerName, mine),
                    state: "online",
                  };
                  return [...all.slice(0, at), added, ...all.slice(at)];
                });
                setSelected(key);
                setSignIn(undefined);
              }}
            />
          );
        }}
      </For>
    </div>
  );
}

/** Today's state: one account each. The default takes "Provider 1" once a second is added. */
export const singleAccounts: Row[] = accounts
  .filter((a) => a.standard)
  .map((a) => ({ ...a, label: `${a.providerName} 1` }));

const recent: Choice[] = [
  { account: accounts[1], model: models[0] },
  { account: accounts[0], model: models[0] },
  { account: accounts[2], model: models[3] },
];

export function ModelPickerPreview(props: {
  hasHistory?: boolean;
  initial?: Choice;
}) {
  const [currentChoice, setCurrentChoice] = createSignal<Choice>(
    untrack(() => props.initial ?? recent[0]),
  );
  const [sourceKey, setSourceKey] = createSignal("recent");
  const [query, setQuery] = createSignal("");
  const normalizedQuery = createMemo(() => query().trim().toLowerCase());
  const searching = createMemo(() => !!normalizedQuery());
  const sourceAccount = createMemo(() =>
    accounts.find((account) => account.key === sourceKey()),
  );
  const locked = (account: Account) =>
    !!props.hasHistory &&
    account.provider === currentChoice().account.provider &&
    account.key !== currentChoice().account.key;
  const visibleChoices = createMemo<Choice[]>(() => {
    const query = normalizedQuery();
    if (query) {
      return accounts.flatMap((account) =>
        modelsOf(account)
          .filter((model) => model.name.toLowerCase().includes(query))
          .map((model) => ({ account, model })),
      );
    }
    if (sourceKey() === "recent") return recent;
    const account = sourceAccount();
    return account
      ? modelsOf(account).map((model) => ({ account, model }))
      : [];
  });
  const tagged = createMemo(() => searching() || sourceKey() === "recent");
  const signedOutAccount = createMemo(() => {
    const account = sourceAccount();
    return !searching() && account?.state === "signed-out"
      ? account
      : undefined;
  });
  const blockedAccount = createMemo(() => {
    const account = sourceAccount();
    return !searching() && account && locked(account) ? account : undefined;
  });
  return (
    <div class="acp-picker-stage">
      <div class="picker-panel model-panel acp-panel">
        <SearchField
          variant="inline"
          class="model-search"
          aria-label="モデルを検索"
          placeholder="モデルを検索"
          value={query()}
          onInput={(event) => setQuery(event.currentTarget.value)}
        >
          <button type="button" aria-label="モデルを管理">
            <Settings2 size={14} />
          </button>
        </SearchField>
        <div class="model-browser" data-has-rail="true">
          <nav class="model-source-rail" aria-label="モデルのソース">
            <button
              type="button"
              aria-pressed={attributeValue(
                sourceKey() === "recent" && !searching(),
              )}
              onClick={() => setSourceKey("recent")}
            >
              <Clock3 size={12} />
              <span>最近使用</span>
              <small>{recent.length}</small>
            </button>
            <For each={accounts} keyed={(account) => account.key}>
              {(account) => (
                <button
                  type="button"
                  aria-pressed={attributeValue(
                    sourceKey() === account().key && !searching(),
                  )}
                  data-account-state={account().state}
                  data-locked={attributeValue(locked(account()) || undefined)}
                  title={
                    locked(account())
                      ? "このチャットでは切り替えできません"
                      : account().state === "signed-out"
                        ? "サインインが必要"
                        : undefined
                  }
                  onClick={() => setSourceKey(account().key)}
                >
                  <ProviderIcon provider={account().provider} size={12} />
                  <span>{account().label}</span>
                  {locked(account()) ? (
                    <Lock size={10} aria-label="ロック" />
                  ) : (
                    <small>
                      {account().state === "online"
                        ? modelsOf(account()).length
                        : "!"}
                    </small>
                  )}
                </button>
              )}
            </For>
          </nav>
          <div class="model-results" role="listbox" aria-label="モデル">
            <Show
              when={signedOutAccount()}
              fallback={
                <>
                  <Show when={blockedAccount()}>
                    {(account) => (
                      <div class="acp-locked">
                        <p>
                          このチャットは「{currentChoice().account.label}
                          」で開始しました。
                        </p>
                        <button type="button">
                          <SquarePen size={13} /> 「{account().label}
                          」で新しいチャット
                        </button>
                      </div>
                    )}
                  </Show>
                  <For each={visibleChoices()} keyed={choiceKey}>
                    {(choice, index) => {
                      const selected = createMemo(
                        () =>
                          choiceKey(choice()) === choiceKey(currentChoice()),
                      );
                      const disabled = createMemo(
                        () =>
                          locked(choice().account) ||
                          choice().account.state === "signed-out",
                      );
                      const showGroup = createMemo(
                        () =>
                          searching() &&
                          (index() === 0 ||
                            visibleChoices()[index() - 1]?.account.key !==
                              choice().account.key),
                      );
                      return (
                        <div>
                          {showGroup() && (
                            <div class="picker-group-title">
                              {choice().account.label}
                            </div>
                          )}
                          <button
                            type="button"
                            class="model-option"
                            role="option"
                            aria-selected={attributeValue(selected())}
                            aria-disabled={attributeValue(
                              disabled() || undefined,
                            )}
                            onClick={() => {
                              if (!disabled()) setCurrentChoice(choice());
                            }}
                          >
                            {tagged() && !searching() && (
                              <ProviderIcon
                                provider={choice().account.provider}
                                size={12}
                              />
                            )}
                            <span class="model-option-name">
                              {choice().model.name}
                            </span>
                            {tagged() &&
                              !searching() &&
                              shortLabel(choice().account) && (
                                <small class="acp-account-chip">
                                  {shortLabel(choice().account)}
                                </small>
                              )}
                            <span class="model-capabilities">
                              {choice().model.reasoning && (
                                <Brain size={12} aria-label="推論" />
                              )}
                              {choice().model.vision && (
                                <Image size={12} aria-label="画像" />
                              )}
                              <small>
                                {Math.round(choice().model.context / 1000)}k
                              </small>
                            </span>
                            <span class="model-selected-mark">
                              {selected() && <Check size={13} />}
                            </span>
                          </button>
                        </div>
                      );
                    }}
                  </For>
                  {!visibleChoices().length && (
                    <p class="picker-empty">一致するモデルがありません</p>
                  )}
                </>
              }
            >
              {(account) => (
                <div class="acp-empty">
                  <p>「{account().label}」はサインインが必要です。</p>
                  <Button variant="primary">
                    <LogIn size={13} /> サインイン
                  </Button>
                </div>
              )}
            </Show>
          </div>
        </div>
      </div>
      <div class="composer acp-composer">
        <div class="acp-composer-text">メッセージを入力…</div>
        <div class="composer-toolbar">
          <button
            type="button"
            class="picker-trigger acp-trigger"
            aria-label={`モデル: ${currentChoice().model.name}, ${currentChoice().account.label}`}
          >
            <Show when={shortLabel(currentChoice().account)}>
              {(label) => (
                <span class="acp-trigger-account">
                  <ProviderIcon
                    provider={currentChoice().account.provider}
                    size={11}
                  />
                  {label()}
                </span>
              )}
            </Show>
            <span class="picker-model-label">{currentChoice().model.name}</span>
            <span class="picker-effort-label">Medium</span>
            <ChevronDown size={12} />
          </button>
        </div>
      </div>
    </div>
  );
}
