import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";
import {
  type AccountSource,
  accountColorSlot,
  providerAccountSources,
} from "../shared/account-models";
import type { AccountTarget } from "../shared/provider-accounts";
import type { ProviderInfo } from "../shared/rpc-schema";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { ChevronRight, LogIn, LogOut, Pencil, Plus, Trash2 } from "./lucide";
import { ProviderIcon } from "./ProviderIcon";
import { ActionsMenu } from "./patterns/ActionsMenu";
import { ConfirmButton } from "./patterns/ConfirmButton";
import { InlineRename } from "./patterns/InlineRename";
import { Chip } from "./primitives/Chip";
import { startProviderLogin } from "./provider-login";
import { refresh, rpc } from "./rpc";
import { showError, useStore } from "./store";
import "./provider-accounts.css";
export function ProviderAccounts(_props: {
  provider: ProviderInfo;
  selected?: AccountTarget;
  query: string;
  onSelect: (target: AccountTarget) => void;
}) {
  const translationDictionary = useTranslationDictionary();
  const [expanded, setExpanded] = createSignal(true);
  const [renaming, setRenaming] = createSignal<string>();
  const [busy, setBusy] = createSignal(false);
  const listId = createUniqueId();
  const accounts = createMemo(() => providerAccountSources(_props.provider));
  const nested = createMemo(() => accounts().length > 1);
  const canAdd = createMemo(
    () =>
      _props.provider.oauth?.subscription &&
      accounts().some((account) => account.configured),
  );
  const mine = createMemo(
    () => _props.selected?.provider === _props.provider.id,
  );
  const visible = createMemo(() => expanded() || !!_props.query);
  function target(account: AccountSource): AccountTarget {
    return {
      provider: _props.provider.id,
      accountId: account.accountId,
    };
  }
  function rename(account: AccountSource, label: string) {
    const change = account.accountId
      ? rpc.request.renameProviderAccount({
          provider: _props.provider.id,
          accountId: account.accountId,
          label,
        })
      : rpc.request.renameDefaultProviderAccount({
          provider: _props.provider.id,
          label,
        });
    void change.then(refresh).catch(showError);
  }
  async function signOut(account: AccountSource, remove = false) {
    setBusy(true);
    try {
      const login = useStore.getState().login;
      if (
        login?.provider === _props.provider.id &&
        login.accountId === account.accountId &&
        !login.addAccount
      ) {
        rpc.send.cancelLogin({
          loginId: login.loginId,
        });
        useStore.setState({
          login: undefined,
        });
      }
      if (remove && account.accountId) {
        await rpc.request.removeProviderAccount({
          provider: _props.provider.id,
          accountId: account.accountId,
        });
        if (_props.selected?.accountId === account.accountId)
          _props.onSelect({
            provider: _props.provider.id,
          });
      } else await rpc.request.logout(target(account));
      await refresh();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }
  function actions(account: AccountSource) {
    return (
      <Show when={_props.provider.oauth?.subscription}>
        {(_visible) => {
          return (
            <ActionsMenu
              label={translationDictionary().accountActions(account.label)}
              disabled={busy()}
            >
              {(close) => (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      setRenaming(account.key);
                    }}
                  >
                    <Pencil size={13} /> {translationDictionary()["Edit name"]}
                  </button>
                  {account.configured &&
                  (account.accountId || _props.provider.stored) ? (
                    <ConfirmButton
                      role="menuitem"
                      onConfirm={() => {
                        close();
                        void signOut(account);
                      }}
                    >
                      <LogOut size={13} /> {translationDictionary()["Sign out"]}
                    </ConfirmButton>
                  ) : !account.configured ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        close();
                        startProviderLogin(target(account));
                      }}
                    >
                      <LogIn size={13} /> {translationDictionary()["Sign in"]}
                    </button>
                  ) : null}
                  {account.accountId && (
                    <ConfirmButton
                      role="menuitem"
                      class="session-menu-delete"
                      onConfirm={() => {
                        close();
                        void signOut(account, true);
                      }}
                    >
                      <Trash2 size={13} />{" "}
                      {translationDictionary().removeAccount}
                    </ConfirmButton>
                  )}
                </>
              )}
            </ActionsMenu>
          );
        }}
      </Show>
    );
  }
  function status(account: AccountSource) {
    return (
      <span
        class="provider-account-dot"
        data-connected={attributeValue(account.configured || undefined)}
        role="img"
        aria-label={attributeValue(
          account.configured
            ? translationDictionary().Connected
            : translationDictionary()["Not connected"],
        )}
      />
    );
  }
  // Nested account rows show the account's colour, which the model picker and usage reuse.
  function icon(account: AccountSource) {
    return (
      <ProviderIcon
        provider={_props.provider.id}
        size={16}
        accountColor={accountColorSlot(
          [_props.provider],
          _props.provider.id,
          account.accountId,
        )}
      />
    );
  }
  function row(account: AccountSource, child = false) {
    const active = createMemo(
      () => mine() && _props.selected?.accountId === account.accountId,
    );
    return (
      <For
        each={[
          {
            key: account.key,
          },
        ]}
        keyed={(_identity) => _identity.key}
      >
        {() => (
          <div
            class="provider-account-row"
            data-nested={attributeValue(child || undefined)}
            data-current={attributeValue(active() || undefined)}
          >
            {renaming() === account.key ? (
              <div class="provider-row provider-account-renaming">
                {status(account)}
                {icon(account)}
                <InlineRename
                  value={account.label}
                  label={translationDictionary().accountName}
                  onCommit={(name) => rename(account, name)}
                  onDone={() => setRenaming(undefined)}
                />
              </div>
            ) : (
              <button
                type="button"
                class="provider-row"
                aria-current={attributeValue(active() || undefined)}
                onClick={() => _props.onSelect(target(account))}
              >
                {status(account)}
                {icon(account)}
                <span class="provider-row-name">{account.label}</span>
                {child && !account.accountId && (
                  <Chip variant="tag">
                    {translationDictionary().standardAccount}
                  </Chip>
                )}
                {!child && _props.provider.extension && (
                  <Chip variant="accent-tag">
                    {translationDictionary().Extension}
                  </Chip>
                )}
              </button>
            )}
            <div class="provider-account-actions">
              {!child && canAdd() && addButton()}
              {renaming() !== account.key && actions(account)}
            </div>
          </div>
        )}
      </For>
    );
  }
  function addButton() {
    return (
      <button
        type="button"
        class="provider-account-add"
        aria-label={attributeValue(
          translationDictionary().addAccountTo(_props.provider.name),
        )}
        onClick={() => {
          setExpanded(true);
          startProviderLogin({
            provider: _props.provider.id,
            addAccount: true,
          });
        }}
      >
        <Plus size={13} />
      </button>
    );
  }
  return (
    <>
      {!nested() ? (
        row(accounts()[0])
      ) : (
        <section
          class="provider-account-group"
          aria-label={attributeValue(_props.provider.name)}
        >
          <div class="provider-account-row">
            <button
              type="button"
              class="provider-row"
              aria-expanded={attributeValue(visible())}
              aria-controls={attributeValue(listId)}
              onClick={() => setExpanded(!visible())}
            >
              <ChevronRight
                class="provider-account-chevron"
                size={12}
                aria-hidden="true"
              />
              <ProviderIcon provider={_props.provider.id} size={16} />
              <span class="provider-row-name">{_props.provider.name}</span>
            </button>
            {canAdd() && (
              <div class="provider-account-actions">{addButton()}</div>
            )}
          </div>
          <div id={listId} hidden={!visible()}>
            {accounts().map((account) => row(account, true))}
          </div>
        </section>
      )}
    </>
  );
}
