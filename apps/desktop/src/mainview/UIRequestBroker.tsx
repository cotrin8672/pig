import { Portal } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onSettled,
  Show,
  untrack,
} from "solid-js";
import type { UIReply, UIRequest } from "../shared/extension-ui";
import { addressKey, sameAddress } from "./chat-snapshot";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { navigationRevision } from "./navigation";
import { ProjectTrustPrompt } from "./ProjectTrustPrompt";
import { TextField } from "./primitives/TextField";
import { cancelOpening, rpc } from "./rpc";
import {
  liveAddress,
  ownedTerminalCommand,
  subscribeTerminal,
} from "./runtime-events";
import { SolidBlurFilter } from "./SolidBlurFilter";
import { showError, useStore } from "./store";
import { TerminalDialog } from "./TerminalDialog";
import {
  focusedRequest,
  foregroundRequests,
  uiKey,
  validReply,
} from "./ui-request-state";
import { selectBrokerView } from "./ui-selectors";
import "./sdk-ui.css";

/** Root-owned: startup/trust UI must not depend on a Chat or Composer mounting. */
export const UIRequestBroker = function UIRequestBroker() {
  const state = useStore(selectBrokerView);
  // ask_user prompts live in their chat's Composer (AskUserPanel).
  const requests = createMemo(() =>
    state().pendingUI.filter(
      (request): request is Exclude<UIRequest, { kind: "ask" }> =>
        request.kind !== "ask",
    ),
  );
  const [selected, setSelected] = createSignal<{
    key: string;
    revision: number;
  }>();
  const [started, setStarted] = createSignal<Set<string>>(new Set());
  const [dismissed, setDismissed] = createSignal<Set<string>>(new Set());
  const dismiss = (key: string) =>
    setDismissed((previous) => new Set([...previous, key]));
  const restore = (key: string) =>
    setDismissed(
      (previous) => new Set([...previous].filter((item) => item !== key)),
    );
  const selectedKey = createMemo(() => {
    const current = selected();
    return current && current.revision === state().navigationRevision
      ? current.key
      : undefined;
  });
  const focus = createMemo(() => {
    const current = state(),
      key = selectedKey();
    return focusedRequest(
      foregroundRequests(
        requests().filter((request) => !dismissed().has(uiKey(request))),
        {
          page: current.page,
          active: current.active,
          openingAddress:
            current.opening &&
            current.openingViewRevision === current.navigationRevision
              ? current.openingAddress
              : undefined,
        },
        key,
      ),
      key,
    );
  });
  const focusKey = createMemo(() => {
    const current = focus();
    return current && uiKey(current);
  });
  createEffect(
    () => focus(),
    (currentFocus) => {
      if (currentFocus?.kind === "terminal") {
        const key = uiKey(currentFocus);
        setStarted((previous) =>
          previous.has(key) ? previous : new Set([...previous, key]),
        );
      }
    },
  );
  return (
    <>
      {requests().length > 0 && (!focus() || requests().length > 1) && (
        <RequestQueue
          requests={requests()}
          focused={focus()}
          select={(key) => {
            restore(key);
            setSelected({ key, revision: navigationRevision });
          }}
        />
      )}

      <For each={requests()} keyed={uiKey}>
        {(item) => {
          const key = createMemo(() => uiKey(item()));
          const nativeRequest = createMemo(() => {
            const request = item();
            return request.kind !== "terminal" ? request : undefined;
          });
          const terminalRequest = createMemo(() => {
            const request = item();
            return request.kind === "terminal" ? request : undefined;
          });
          return (
            <>
              <Show when={nativeRequest()}>
                {(request) => (
                  <NativeRequest
                    request={request()}
                    active={key() === focusKey()}
                    onDismiss={() => dismiss(key())}
                    onRestore={() => restore(key())}
                  />
                )}
              </Show>
              <Show when={terminalRequest()}>
                {(request) => {
                  const terminal = createMemo(() => state().terminals[key()]);
                  return (
                    <Show when={started().has(key()) || key() === focusKey()}>
                      <TerminalDialog
                        request={terminal() ?? { ...request(), type: "open" }}
                        ready={!!terminal() && !dismissed().has(key())}
                        active={key() === focusKey()}
                        modal={false}
                        onDismiss={() => dismiss(key())}
                        subscribe={subscribeTerminal}
                        onError={showError}
                        openExternal={(url) => rpc.send.openExternal({ url })}
                        send={(command) => {
                          try {
                            void rpc.request
                              .terminalCommand(
                                ownedTerminalCommand(request(), command),
                              )
                              .catch(showError);
                          } catch (error) {
                            showError(error);
                          }
                        }}
                      />
                    </Show>
                  );
                }}
              </Show>
            </>
          );
        }}
      </For>
    </>
  );
};
function NativeRequest(props: {
  request: Exclude<UIRequest, { kind: "terminal" | "ask" }>;
  active: boolean;
  onDismiss: () => void;
  /** Shows the dialog again after its answer was refused. */
  onRestore: () => void;
}) {
  let dialog: HTMLDialogElement | null = null;
  const initialRequest = untrack(() => props.request);
  const [value, setValue] = createSignal(
    "initialValue" in initialRequest ? (initialRequest.initialValue ?? "") : "",
  );
  const [submitting, setSubmitting] = createSignal(false);
  let submitted = false;
  const [error, setError] = createSignal<string>();
  const [remember, setRemember] = createSignal(true);
  const translationDictionary = useTranslationDictionary();
  let live = true;
  onSettled(() => () => {
    live = false;
  });
  async function reply(answer: UIReply) {
    const request = props.request;
    if (submitted || !validReply(request, answer)) return;
    submitted = true;
    setSubmitting(true);
    // The answer is final once given; close now instead of waiting for requestEnd.
    props.onDismiss();
    try {
      await rpc.request.resolveExtensionUI(answer);
      if (
        request.kind === "project-trust" &&
        answer.kind === "project-trust" &&
        liveAddress(request)
      ) {
        const key = addressKey(request);
        useStore.setState((state) => ({
          capabilities: {
            ...state.capabilities,
            [key]: [
              ...(state.capabilities[key] ?? []).filter(
                (message) => !message.startsWith("Safe mode:"),
              ),
              ...(answer.value === "safe"
                ? [
                    `Safe mode: project resources were not granted trust for ${request.cwd}. Review and reload to trust them.`,
                    ...request.resources.map(
                      (resource) =>
                        `Safe mode: not approved — ${resource.kind}: ${resource.path}`,
                    ),
                  ]
                : []),
            ],
          },
        }));
      }
    } catch (failure) {
      showError(failure);
      if (!live || !liveAddress(request)) return;
      submitted = false;
      setSubmitting(false);
      setError(String(failure));
      props.onRestore();
    }
  }
  const cancel = () => {
    props.onDismiss();
    // Once submitted, closing the view must not send a contradictory reply.
    if (!submitted) void reply({ ...props.request, kind: "cancel" });
  };
  createEffect(
    createMemo(() => props.active),
    (active) => {
      dialog?.close();
      if (active) dialog?.show();
    },
  );
  createEffect(
    createMemo(() => props.request),
    (request) => {
      if (request.expiresAt === undefined) return;
      const timer = setTimeout(
        () => {
          // Deadline is cancellation, never implicit permission.
          if (live && !submitted && liveAddress(request)) {
            submitted = true;
            setSubmitting(true);
            void rpc.request
              .resolveExtensionUI({ ...request, kind: "cancel" })
              .catch(showError);
          }
        },
        Math.max(0, request.expiresAt - Date.now()),
      );
      return () => clearTimeout(timer);
    },
  );
  const ErrorMessage = () => (
    <>
      {error() && (
        <p role="alert" class="error">
          {error()}
        </p>
      )}
    </>
  );
  return (
    <dialog
      ref={(_element) => (dialog = _element)}
      class={`sdk-request${props.request.kind === "project-trust" ? " trust-request" : ""}`}
      aria-label={
        props.request.kind === "project-trust"
          ? translationDictionary().trustTitle
          : props.request.title
      }
      aria-modal="false"
      onCancel={(event) => {
        event.preventDefault();
        cancel();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          cancel();
        }
      }}
    >
      <SolidBlurFilter id="sdk-request-solid" />
      {props.request.kind === "project-trust" ? (
        <ProjectTrustPrompt
          cwd={props.request.cwd}
          resources={props.request.resources}
          remember={remember()}
          onRemember={setRemember}
          submitting={submitting()}
          error={<ErrorMessage />}
          onCancel={cancel}
          onSafe={() =>
            void reply({
              ...props.request,
              kind: "project-trust",
              value: "safe",
            })
          }
          onAccept={() =>
            void reply({
              ...props.request,
              kind: "project-trust",
              value: remember() ? "persist" : "once",
            })
          }
        />
      ) : (
        <>
          <h2>{props.request.title}</h2>
          {props.request.expiresAt && (
            <p class="muted">
              Expires {new Date(props.request.expiresAt).toLocaleTimeString()}
            </p>
          )}
          {props.request.kind === "confirm" && <p>{props.request.message}</p>}
          {props.request.kind === "select" && (
            <div class="sdk-options">
              <For each={props.request.options}>
                {(item) => (
                  <button
                    type="button"
                    disabled={submitting()}
                    onClick={() =>
                      void reply({
                        ...props.request,
                        kind: "select",
                        value: item,
                      })
                    }
                  >
                    {item}
                  </button>
                )}
              </For>
            </div>
          )}
          {(props.request.kind === "input" ||
            props.request.kind === "editor") && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const request = props.request;
                if (request.kind !== "input" && request.kind !== "editor")
                  return;
                void reply({
                  ...request,
                  kind: request.kind,
                  value: value(),
                });
              }}
            >
              {props.request.kind === "editor" ? (
                <textarea
                  aria-label={props.request.title}
                  value={value()}
                  onInput={(event) => setValue(event.currentTarget.value)}
                  rows={12}
                />
              ) : (
                <TextField
                  aria-label={props.request.title}
                  placeholder={props.request.placeholder}
                  value={value()}
                  onInput={(event) => setValue(event.currentTarget.value)}
                />
              )}
              <button type="submit" disabled={submitting()}>
                Submit
              </button>
            </form>
          )}
          <ErrorMessage />
          <div class="dialog-actions">
            <button type="button" onClick={cancel}>
              {translationDictionary().cancel}
            </button>
            {props.request.kind === "confirm" && (
              <>
                <button
                  type="button"
                  disabled={submitting()}
                  onClick={() =>
                    void reply({
                      ...props.request,
                      kind: "confirm",
                      value: false,
                    })
                  }
                >
                  No
                </button>
                <button
                  type="button"
                  disabled={submitting()}
                  onClick={() =>
                    void reply({
                      ...props.request,
                      kind: "confirm",
                      value: true,
                    })
                  }
                >
                  Yes
                </button>
              </>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}

/** Put the single waiting list inside the current modal's top layer; controls
 * outside a showModal dialog are inert and cannot switch independent requests. */
function RequestQueue(props: {
  requests: UIRequest[];
  focused?: UIRequest;
  select: (key: string) => void;
}) {
  const [target, setTarget] = createSignal<Element | null>(null);
  const pendingOpens = useStore((s) => s.pendingOpens);
  const focusKey = createMemo(() =>
    props.focused ? uiKey(props.focused) : undefined,
  );
  const openingId = createMemo(() => {
    const current = props.focused;
    if (!current) return undefined;
    return Object.entries(pendingOpens()).find(([, opening]) => {
      const address = opening.address;
      return address && sameAddress(address, current);
    })?.[0];
  });
  onSettled(() => {
    const update = () =>
      setTarget(
        document.querySelector(".sdk-request[open], [data-terminal-ui][open]"),
      );
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    return () => observer.disconnect();
  });
  const queue = (
    <nav
      class={`ui-waiting${target() ? "" : " ui-waiting-floating"}`}
      aria-label="Waiting extension requests"
    >
      <For each={props.requests} keyed={uiKey}>
        {(item) => (
          <button
            type="button"
            aria-pressed={attributeValue(focusKey() === uiKey(item()))}
            onClick={() => props.select(uiKey(item()))}
          >
            {item().title} · {item().sessionId.slice(0, 12)}
          </button>
        )}
      </For>

      <Show when={props.focused}>
        {(request) => (
          <>
            <button
              type="button"
              onClick={() => void rpc.request.abort(request()).catch(showError)}
            >
              Stop session
            </button>
            <button
              type="button"
              onClick={() =>
                void rpc.request.closeSession(request()).catch(showError)
              }
            >
              Close session
            </button>
            <Show when={openingId()}>
              {(id) => (
                <button
                  type="button"
                  onClick={() => void cancelOpening(id()).catch(showError)}
                >
                  Cancel startup
                </button>
              )}
            </Show>
          </>
        )}
      </Show>
    </nav>
  );
  return (
    <Show when={target()} fallback={queue}>
      {(mount) => <Portal mount={mount()}>{queue}</Portal>}
    </Show>
  );
}
