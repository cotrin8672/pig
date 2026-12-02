import Check from "@lucide/solid/icons/check";
import Copy from "@lucide/solid/icons/copy";
import ExternalLink from "@lucide/solid/icons/external-link";
import X from "@lucide/solid/icons/x";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import { getTranslationDictionary, useTranslationDictionary } from "./i18n";
import { ProviderIcon } from "./ProviderIcon";
import { DialogFrame } from "./patterns/DialogFrame";
import { ErrorAlert } from "./patterns/ErrorAlert";
import { Button } from "./primitives/Button";
import { Spinner } from "./primitives/Spinner";
import { TextField } from "./primitives/TextField";
import { rpc } from "./rpc";
import { type LoginState, useStore } from "./store";
export function OAuthLoginDialog(props: { login: LoginState }) {
  const login = createMemo(() => props.login);
  const translationDictionary = useTranslationDictionary();
  let dialog: HTMLDialogElement | null = null;
  let input: HTMLInputElement | null = null;
  const [value, setValue] = createSignal("");
  const [copied, setCopied] = createSignal<string>();
  const [copyError, setCopyError] = createSignal<string>();
  const name = useStore((state) => {
    const provider = state.bootstrap.providers.find(
      (p) => p.id === login().provider,
    );
    if (!provider) return login().provider;
    if (login().addAccount) return provider.name;
    return login().accountId
      ? (provider.accounts?.find((account) => account.id === login().accountId)
          ?.label ?? provider.name)
      : (provider.accountLabel ?? provider.name);
  });
  let live = true;
  onCleanup(() => {
    live = false;
  });
  createEffect(
    createMemo(() => login().prompt),
    (prompt) => {
      dialog?.show();
      if (prompt) {
        setValue("");
        if (prompt.type === "select")
          dialog?.querySelector<HTMLButtonElement>(".oauth-option")?.focus();
        else input?.focus();
      }
    },
  );
  function cancel() {
    rpc.send.cancelLogin({ loginId: login().loginId });
    useStore.setState({ login: undefined });
  }
  function answer(answer: string) {
    rpc.send.resolveLogin({ loginId: login().loginId, value: answer });
    useStore.setState({ login: { ...login(), prompt: undefined } });
  }
  async function copy(text: string) {
    const loginId = login().loginId;
    const translationDictionary = getTranslationDictionary();
    try {
      await navigator.clipboard.writeText(text);
      if (!live || login().loginId !== loginId) return;
      setCopied(text);
      setCopyError(undefined);
    } catch {
      if (!live || login().loginId !== loginId) return;
      setCopyError(
        translationDictionary[
          "Could not copy. Try opening the sign-in page again."
        ],
      );
    }
  }
  const status = createMemo(() => {
    const event = login().event;
    return event && "message" in event
      ? event.message
      : translationDictionary()["Signing in…"];
  });
  const selectPrompt = createMemo(() => {
    const prompt = login().prompt;
    return prompt?.type === "select" ? prompt : undefined;
  });
  const inputPrompt = createMemo(() => {
    const prompt = login().prompt;
    return prompt && prompt.type !== "select" ? prompt : undefined;
  });
  const links = createMemo(() => {
    const event = login().event;
    return event?.type === "info" ? event.links : undefined;
  });
  return (
    <DialogFrame
      ref={(_element) => (dialog = _element)}
      onDismiss={cancel}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      title={
        <>
          <ProviderIcon provider={login().provider} size={22} />
          {login().method === "oauth"
            ? translationDictionary().signIn(name())
            : translationDictionary().setUp(name())}
        </>
      }
      closeAction={
        <button
          type="button"
          aria-label={translationDictionary()["Close sign-in dialog"]}
          onClick={cancel}
        >
          <X size={16} aria-hidden="true" />
        </button>
      }
      footer={
        <button type="button" onClick={cancel}>
          {login().error
            ? translationDictionary().Close
            : translationDictionary().Cancel}
        </button>
      }
    >
      {login().error ? (
        <ErrorAlert>{login().error}</ErrorAlert>
      ) : (
        <div class="oauth-status status" role="status">
          <Spinner size={14} />
          {status()}
        </div>
      )}
      {!login().error && (
        <>
          <Show when={login().authUrl}>
            {(authUrl) => (
              <div class="oauth-block">
                <p role={login().browserOpened === false ? "alert" : undefined}>
                  {login().browserOpened === undefined
                    ? translationDictionary()["Opening your browser…"]
                    : login().browserOpened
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
                      rpc.send.openExternal({ url: authUrl().url })
                    }
                  >
                    <ExternalLink size={13} />{" "}
                    {translationDictionary()["Open again"]}
                  </button>
                </div>
              </div>
            )}
          </Show>
          <Show when={login().deviceCode}>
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
                  aria-label={translationDictionary().copyCode(
                    deviceCode().userCode,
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
                    rpc.send.openExternal({ url: deviceCode().verificationUri })
                  }
                >
                  <ExternalLink size={13} />
                  {deviceCode().verificationUri}
                </button>
              </div>
            )}
          </Show>
          <Show when={login().prompt}>
            {(prompt) => (
              <div class="oauth-block">
                <p>{prompt().message}</p>
                <Show when={selectPrompt()}>
                  {(selection) => (
                    <div class="oauth-options">
                      <For
                        each={selection().options}
                        keyed={(option) => option.id}
                      >
                        {(item) => (
                          <button
                            type="button"
                            class="oauth-option"
                            onClick={() => answer(item().id)}
                          >
                            <span>{item().label}</span>
                            {item().description && (
                              <small class="muted">{item().description}</small>
                            )}
                          </button>
                        )}
                      </For>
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
                        ref={(_element2) => (input = _element2)}
                        aria-label={entry().message}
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
                onClick={() => rpc.send.openExternal({ url: link().url })}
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
