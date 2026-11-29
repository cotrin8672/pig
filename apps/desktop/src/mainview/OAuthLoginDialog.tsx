/** @jsxImportSource @solidjs/web */

import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { attributeValue } from "./element-attributes";
import { getTranslationDictionary, useTranslationDictionary } from "./i18n";
import { Check, Copy, ExternalLink, X } from "./lucide";
import { ProviderIcon } from "./ProviderIcon";
import { DialogFrame } from "./patterns/DialogFrame";
import { ErrorAlert } from "./patterns/ErrorAlert";
import { Button } from "./primitives/Button";
import { Spinner } from "./primitives/Spinner";
import { TextField } from "./primitives/TextField";
import { rpc } from "./rpc";
import { type LoginState, useStore } from "./store";
export function OAuthLoginDialog(_props: { login: LoginState }) {
  const translationDictionary = useTranslationDictionary();
  const dialog = {
    current: null,
  } as {
    current: HTMLDialogElement | null;
  };
  const input = {
    current: null,
  } as {
    current: HTMLInputElement | null;
  };
  const [value, setValue] = createSignal("");
  const [copied, setCopied] = createSignal<string>();
  const [copyError, setCopyError] = createSignal<string>();
  const _value = createMemo(() => _props.login);
  const name = useStore((state) => {
    const provider = state.bootstrap.providers.find(
      (p) => p.id === _props.login.provider,
    );
    if (!provider) return _props.login.provider;
    if (_props.login.addAccount) return provider.name;
    return _props.login.accountId
      ? (provider.accounts?.find(
          (account) => account.id === _props.login.accountId,
        )?.label ?? provider.name)
      : (provider.accountLabel ?? provider.name);
  });
  let live = true;
  createEffect(
    () => [],
    () => {
      dialog.current?.show();
      return () => {
        live = false;
      };
    },
  );
  createEffect(
    createMemo(() => _value().prompt),
    (prompt) => {
      if (prompt) {
        setValue("");
        if (prompt.type === "select")
          dialog.current
            ?.querySelector<HTMLButtonElement>(".oauth-option")
            ?.focus();
        else input.current?.focus();
      }
    },
  );
  function cancel() {
    rpc.send.cancelLogin({
      loginId: _props.login.loginId,
    });
    useStore.setState({
      login: undefined,
    });
  }
  function answer(answer: string) {
    rpc.send.resolveLogin({
      loginId: _props.login.loginId,
      value: answer,
    });
    useStore.setState({
      login: {
        ..._props.login,
        prompt: undefined,
      },
    });
  }
  async function copy(text: string) {
    const loginId = _props.login.loginId;
    const translationDictionary = getTranslationDictionary();
    try {
      await navigator.clipboard.writeText(text);
      if (!live || _props.login.loginId !== loginId) return;
      setCopied(text);
      setCopyError(undefined);
    } catch {
      if (!live || _props.login.loginId !== loginId) return;
      setCopyError(
        translationDictionary[
          "Could not copy. Try opening the sign-in page again."
        ],
      );
    }
  }
  const status = createMemo(() => {
    const event = _value().event;
    return event && "message" in event
      ? event.message
      : translationDictionary()["Signing in…"];
  });
  const selectPrompt = createMemo(() => {
    const prompt = _value().prompt;
    return prompt?.type === "select" ? prompt : undefined;
  });
  const inputPrompt = createMemo(() => {
    const prompt = _value().prompt;
    return prompt && prompt.type !== "select" ? prompt : undefined;
  });
  const links = createMemo(() => {
    const event = _value().event;
    return event?.type === "info" ? event.links : undefined;
  });
  return (
    <DialogFrame
      ref={(_element) => (dialog.current = _element)}
      onDismiss={cancel}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      title={
        <>
          <ProviderIcon provider={_props.login.provider} size={22} />
          {_props.login.method === "oauth"
            ? translationDictionary().signIn(name())
            : translationDictionary().setUp(name())}
        </>
      }
      closeAction={
        <button
          type="button"
          aria-label={attributeValue(
            translationDictionary()["Close sign-in dialog"],
          )}
          onClick={cancel}
        >
          <X size={16} aria-hidden="true" />
        </button>
      }
      footer={
        <button type="button" onClick={cancel}>
          {_props.login.error
            ? translationDictionary().Close
            : translationDictionary().Cancel}
        </button>
      }
    >
      {_props.login.error ? (
        <ErrorAlert>{_props.login.error}</ErrorAlert>
      ) : (
        <div class="oauth-status status" role="status">
          <Spinner size={14} />
          {status()}
        </div>
      )}
      {!_props.login.error && (
        <>
          <Show when={_value().authUrl}>
            {(authUrl) => (
              <div class="oauth-block">
                <p
                  role={
                    _props.login.browserOpened === false ? "alert" : undefined
                  }
                >
                  {_props.login.browserOpened === undefined
                    ? translationDictionary()["Opening your browser…"]
                    : _props.login.browserOpened
                      ? translationDictionary()[
                          "Browser opened — finish signing in there"
                        ]
                      : translationDictionary()[
                          "Couldn't open your browser. Copy the link and open it manually."
                        ]}
                </p>
                {authUrl().instructions && (
                  <p class="muted">{authUrl().instructions}</p>
                )}
                <div class="inline-actions">
                  <button
                    type="button"
                    onClick={() => void copy(authUrl().url)}
                  >
                    {copied() === authUrl().url ? (
                      <Check size={13} />
                    ) : (
                      <Copy size={13} />
                    )}
                    {copied() === authUrl().url
                      ? translationDictionary().Copied
                      : translationDictionary()["Copy link"]}
                  </button>
                  <button
                    class="accent-link"
                    type="button"
                    onClick={() =>
                      rpc.send.openExternal({
                        url: authUrl().url,
                      })
                    }
                  >
                    <ExternalLink size={13} />{" "}
                    {translationDictionary()["Open again"]}
                  </button>
                </div>
              </div>
            )}
          </Show>
          <Show when={_value().deviceCode}>
            {(deviceCode) => (
              <div class="oauth-block">
                <p>
                  {
                    translationDictionary()[
                      "Enter this code on the verification page"
                    ]
                  }
                </p>
                <button
                  type="button"
                  class="device-code"
                  aria-label={attributeValue(
                    translationDictionary().copyCode(deviceCode().userCode),
                  )}
                  onClick={() => void copy(deviceCode().userCode)}
                >
                  {deviceCode().userCode}
                  {copied() === deviceCode().userCode ? (
                    <Check size={16} />
                  ) : (
                    <Copy size={16} />
                  )}
                </button>
                <button
                  class="accent-link"
                  type="button"
                  onClick={() =>
                    rpc.send.openExternal({
                      url: deviceCode().verificationUri,
                    })
                  }
                >
                  <ExternalLink size={13} />
                  {deviceCode().verificationUri}
                </button>
              </div>
            )}
          </Show>
          <Show when={_value().prompt}>
            {(prompt) => (
              <div class="oauth-block">
                <p>{prompt().message}</p>
                <Show when={selectPrompt()}>
                  {(selection) => (
                    <div class="oauth-options">
                      {
                        <For
                          each={selection().options}
                          keyed={(option) => option.id}
                        >
                          {(_item, _index) => (
                            <button
                              type="button"
                              class="oauth-option"
                              onClick={() => answer(_item().id)}
                            >
                              <span>{_item().label}</span>
                              {_item().description && (
                                <small class="muted">
                                  {_item().description}
                                </small>
                              )}
                            </button>
                          )}
                        </For>
                      }
                    </div>
                  )}
                </Show>
                <Show when={inputPrompt()}>
                  {(entry) => (
                    <form
                      class="input-row"
                      onSubmit={(e) => {
                        e.preventDefault();
                        // Some text prompts only ask to press Enter (e.g. Bedrock credential chain).
                        if (value().trim() || entry().type === "text")
                          answer(value().trim());
                      }}
                    >
                      <TextField
                        ref={(_element2) => (input.current = _element2)}
                        aria-label={attributeValue(entry().message)}
                        autocomplete="off"
                        class={
                          entry().type === "manual_code"
                            ? "manual-code"
                            : undefined
                        }
                        type={entry().type === "secret" ? "password" : "text"}
                        placeholder={entry().placeholder}
                        value={value()}
                        onInput={(e) => setValue(e.currentTarget.value)}
                      />
                      <Button
                        variant="primary"
                        type="submit"
                        disabled={!value().trim() && entry().type !== "text"}
                      >
                        {translationDictionary().Submit}
                      </Button>
                    </form>
                  )}
                </Show>
              </div>
            )}
          </Show>
          <For each={links()} keyed={(link) => link.url}>
            {(link) => (
              <button
                type="button"
                class="accent-link"
                onClick={() =>
                  rpc.send.openExternal({
                    url: link().url,
                  })
                }
              >
                {link().label || translationDictionary()["More information"]}
                <ExternalLink size={13} />
              </button>
            )}
          </For>
        </>
      )}
      {copyError() && (
        <p class="error" role="alert">
          {copyError()}
        </p>
      )}
    </DialogFrame>
  );
}
