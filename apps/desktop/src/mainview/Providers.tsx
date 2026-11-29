/** @jsxImportSource @solidjs/web */

import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";
import {
  type AccountSource,
  providerAccountSources,
} from "../shared/account-models";
import type { AccountTarget } from "../shared/provider-accounts";
import type { ProviderInfo } from "../shared/rpc-schema";
import { ContentPage } from "./ContentPage";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { LogIn, LogOut } from "./lucide";
import { ProviderAccounts } from "./ProviderAccounts";
import { ProviderIcon } from "./ProviderIcon";
import { ProviderModels } from "./ProviderModels";
import { ConfirmButton } from "./patterns/ConfirmButton";
import { Button } from "./primitives/Button";
import { SearchField } from "./primitives/SearchField";
import { SegmentedControl } from "./primitives/SegmentedControl";
import { Spinner } from "./primitives/Spinner";
import { startProviderLogin } from "./provider-login";
import { refresh, rpc } from "./rpc";
import { showError, useStore } from "./store";
import {
  ClassificationSettings,
  ImageModelSettings,
} from "./UtilityModelSettings";

const filters = ["all", "connected", "oauth", "api_key", "extension"] as const;
type Filter = (typeof filters)[number];
const matchesFilter = (p: ProviderInfo, filter: Filter): boolean =>
  filter === "all" ||
  (filter === "connected"
    ? p.configured || !!p.accounts?.some((account) => account.configured)
    : filter === "oauth"
      ? !!p.oauth
      : filter === "api_key"
        ? p.apiKey
        : p.extension);
export function Providers() {
  const translationDictionary = useTranslationDictionary();
  const providers = useStore((s) => s.bootstrap.providers);
  const [query, setQuery] = createSignal("");
  const [filter, setFilter] = createSignal<Filter>("all");
  const selected = useStore((s) => s.providerSelection);
  const select = (target: AccountTarget) =>
    useStore.setState({
      providerSelection: target,
    });
  const [category, setCategory] = createSignal("chat");
  const q = createMemo(() => query().trim().toLowerCase());
  const matches = createMemo(() =>
    providers().filter(
      (p) =>
        matchesFilter(p, filter()) &&
        (!q() ||
          `${p.name} ${p.id} ${providerAccountSources(p)
            .map((account) => account.label)
            .join(" ")}`
            .toLowerCase()
            .includes(q())),
    ),
  );
  const groups = createMemo(() =>
    [
      {
        label: translationDictionary().Connected,
        items: matches().filter((p) => matchesFilter(p, "connected")),
      },
      {
        label: translationDictionary().Providers,
        items: matches().filter((p) => !matchesFilter(p, "connected")),
      },
    ].filter((group) => group.items.length),
  );
  const current = createMemo(
    () =>
      matches().find((p) => p.id === selected()?.provider) ??
      groups()[0]?.items[0],
  );
  const account = createMemo(() => {
    const provider = current();
    if (!provider) return undefined;
    const target = selected(),
      accountId =
        target && target.provider === provider.id
          ? target.accountId
          : undefined;
    return providerAccountSources(provider).find(
      (entry) => entry.accountId === accountId,
    );
  });
  const activeTarget = createMemo<AccountTarget | undefined>(() => {
    const provider = current();
    if (!provider) return undefined;
    const target = selected();
    return target?.provider === provider.id
      ? target
      : { provider: provider.id };
  });
  const detail = createMemo(() => {
    const provider = current();
    if (!provider) return [];
    const source = account();
    return [{ key: source?.key ?? provider.id, provider, account: source }];
  });
  const filterLabels = createMemo<Record<Filter, string>>(() => ({
    all: translationDictionary().All,
    connected: translationDictionary().Connected,
    oauth: translationDictionary()["Sign in"],
    api_key: translationDictionary()["API key"],
    extension: translationDictionary().Extension,
  }));
  return (
    <ContentPage
      class="providers-page"
      title={translationDictionary().Providers}
      description={
        translationDictionary()[
          "Connect a subscription or API key. Providers can also use credentials from the environment."
        ]
      }
    >
      <SegmentedControl
        class="provider-categories"
        aria-label={attributeValue(translationDictionary().Providers)}
        value={category()}
        onChange={setCategory}
        options={(
          [
            ["chat", "Agent"],
            ["images", "Image"],
            ["classification", "Classification"],
          ] as const
        ).map(([id, label]) => ({
          value: id,
          id: `provider-category-${id}`,
          label,
        }))}
      />
      {category() === "images" ? (
        <div class="provider-utility-panel">
          <ImageModelSettings onConnect={() => setCategory("chat")} />
        </div>
      ) : category() === "classification" ? (
        <div class="provider-utility-panel">
          <ClassificationSettings />
        </div>
      ) : !providers().length ? (
        <p class="model-list-empty">
          {translationDictionary()["No matching providers"]}
        </p>
      ) : (
        <div class="providers-layout">
          <div class="provider-browser">
            <SearchField
              aria-label={attributeValue(
                translationDictionary()["Search providers"],
              )}
              placeholder={translationDictionary()["Search providers"]}
              spellcheck="false"
              value={query()}
              onInput={(event) => setQuery(event.currentTarget.value)}
              onClear={() => setQuery("")}
              clearLabel={translationDictionary()["Clear provider search"]}
            />
            <fieldset
              class="provider-filters"
              aria-label={attributeValue(
                translationDictionary()["Provider filters"],
              )}
            >
              {
                <For each={filters} keyed={(id) => id}>
                  {(_item, _index) => {
                    const count = createMemo(
                      () =>
                        providers().filter((p) => matchesFilter(p, _item()))
                          .length,
                    );
                    return (
                      <>
                        {_item() === "extension" && !count() ? null : (
                          <button
                            type="button"
                            aria-pressed={attributeValue(filter() === _item())}
                            onClick={() => setFilter(_item())}
                          >
                            {filterLabels()[_item()]}
                            {_item() !== "all" && <small>{count()}</small>}
                          </button>
                        )}
                      </>
                    );
                  }}
                </For>
              }
            </fieldset>
            <div class="provider-groups">
              {
                <For each={groups()} keyed={(group) => group.label}>
                  {(_item3, _index3) => (
                    <section aria-label={attributeValue(_item3().label)}>
                      <h2 class="provider-group-title">{_item3().label}</h2>
                      {
                        <For each={_item3().items} keyed={(p) => p.id}>
                          {(_item2, _index2) => (
                            <ProviderAccounts
                              provider={_item2()}
                              selected={activeTarget()}
                              query={q()}
                              onSelect={select}
                            />
                          )}
                        </For>
                      }
                    </section>
                  )}
                </For>
              }
              {!groups().length && (
                <p class="model-list-empty">
                  {translationDictionary()["No matching providers"]}
                </p>
              )}
            </div>
          </div>
          <For each={detail()} keyed={(entry) => entry.key}>
            {(entry) => (
              <ProviderDetail
                provider={entry().provider}
                account={entry().account}
              />
            )}
          </For>
        </div>
      )}
    </ContentPage>
  );
}
export function ProviderDetail(_props: {
  provider: ProviderInfo;
  account?: AccountSource;
  children?: JSX.Element;
}) {
  const target = createMemo(() => ({
    provider: _props.provider.id,
    accountId: _props.account?.accountId,
  }));
  const p = createMemo<ProviderInfo>(() => {
    const provider = _props.provider,
      account = _props.account;
    return account?.accountId
      ? {
          ...provider,
          name: account.label,
          configured: account.configured,
          stored: account.configured,
          source: account.configured ? "OAuth" : undefined,
          apiKey: false,
        }
      : { ...provider, name: account?.label ?? provider.name };
  });
  const titleId = createUniqueId();
  const translationDictionary = useTranslationDictionary();
  const login = useStore((s) => s.login);
  const [loggingOut, setLoggingOut] = createSignal(false);
  const mine = createMemo(() => {
    const current = login();
    return (
      !!current &&
      current.provider === p().id &&
      current.accountId === _props.account?.accountId &&
      !current.addAccount
    );
  });
  const error = createMemo(() => (mine() ? login()?.error : undefined));
  const busy = createMemo(() => mine() && !error());
  const state = createMemo(() =>
    error() ? "error" : busy() ? "busy" : p().configured ? "online" : "offline",
  );
  // "stored"/"runtime" are pi-internal; other sources are env vars or file labels.
  const via = createMemo(() =>
    p().configured &&
    p().source &&
    p().source !== "stored" &&
    p().source !== "runtime"
      ? p().source
      : undefined,
  );
  const viaDescription = createMemo(() => {
    const source = via();
    return source ? translationDictionary().connectedVia(source) : undefined;
  });
  const status = createMemo(
    () =>
      error() ||
      (busy()
        ? translationDictionary()["Signing in"]
        : p().configured
          ? via()
            ? `${translationDictionary().Connected} · ${via()}`
            : translationDictionary().Connected
          : translationDictionary()["Not connected"]),
  );
  return (
    <section class="provider-detail" aria-labelledby={attributeValue(titleId)}>
      <header class="provider-detail-header">
        <ProviderIcon provider={p().id} size={28} />
        <div>
          <h2 id={titleId}>{p().name}</h2>
          <code>{p().id}</code>
        </div>
        <span
          class="provider-status"
          data-state={attributeValue(state())}
          role="status"
          aria-description={attributeValue(viaDescription())}
        >
          {busy() && <Spinner size={11} />}
          <span>{status()}</span>
        </span>
        <div class="inline-actions">
          {p().stored ? (
            <ConfirmButton
              disabled={loggingOut()}
              onConfirm={() => {
                const requested = target();
                const current = useStore.getState().login;
                if (
                  current &&
                  current.provider === requested.provider &&
                  current.accountId === requested.accountId &&
                  !current.addAccount
                ) {
                  rpc.send.cancelLogin({
                    loginId: current.loginId,
                  });
                  useStore.setState({
                    login: undefined,
                  });
                }
                setLoggingOut(true);
                void rpc.request
                  .logout(requested)
                  .then(refresh)
                  .catch(showError)
                  .finally(() => setLoggingOut(false));
              }}
            >
              <LogOut size={14} /> {translationDictionary()["Sign out"]}
            </ConfirmButton>
          ) : (
            <>
              <Show when={p().oauth}>
                {(oauth) => (
                  <Button
                    variant="primary"
                    onClick={() => startProviderLogin(target(), "oauth")}
                  >
                    <LogIn size={14} />{" "}
                    {oauth().label ?? translationDictionary()["Sign in"]}
                  </Button>
                )}
              </Show>
              {p().apiKey && (
                <button
                  type="button"
                  class={p().oauth ? undefined : "primary"}
                  onClick={() => startProviderLogin(target(), "api_key")}
                >
                  {translationDictionary()["API key"]}
                </button>
              )}
            </>
          )}
        </div>
      </header>
      {!p().configured && !p().oauth && !p().apiKey && (
        <p class="provider-hint muted">
          {
            translationDictionary()[
              "This provider uses environment variables or cloud credentials."
            ]
          }
        </p>
      )}
      {_props.children ?? (
        <ProviderModels provider={p().id} connected={p().configured} />
      )}
    </section>
  );
}
