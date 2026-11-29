import { Portal } from "@solidjs/web";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import type {
  TerminalClientCommand,
  TerminalHostEvent,
  TerminalOpenEvent,
} from "../shared/terminal-ui";
import { terminalAddressKey, validDimensions } from "../shared/terminal-ui";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { X } from "./lucide";
import { createTerminalConnection, safeTerminalURL } from "./terminal-ui";
import "@xterm/xterm/css/xterm.css";
import "./terminal.css";
export type TerminalDialogProps = {
  request: TerminalOpenEvent;
  /** The dialog shell may precede the host's terminal-open event. */
  ready?: boolean;
  /** Retain started surfaces at root when switching tabs or opening child dialogs. */
  active?: boolean;
  /** Startup UI must not make chat navigation inert. */
  modal?: boolean;
  send: (command: TerminalClientCommand) => void;
  subscribe: (listener: (event: TerminalHostEvent) => void) => () => void;
  /** Bun must independently reject every non-http(s) scheme. */
  openExternal: (url: string) => void;
  onError?: (error: unknown) => void;
  onDismiss?: () => void;
};
/** The root UI broker selects/retains instances; this component owns no request queue. */
export function TerminalDialog(props: TerminalDialogProps) {
  return (
    <Portal mount={document.body}>
      <For each={[props.request]} keyed={terminalAddressKey}>
        {(request) => <TerminalModal {...props} request={request()} />}
      </For>
    </Portal>
  );
}
function TerminalModal(props: TerminalDialogProps) {
  const translationDictionary = useTranslationDictionary();
  const [dialog, setDialog] = createSignal<HTMLDialogElement | null>(null);
  const [viewport, setViewport] = createSignal<HTMLDivElement | null>(null);
  const connection: {
    current: ReturnType<typeof createTerminalConnection> | null;
  } = { current: null };
  const fitNow: { current: (() => void) | null } = { current: null };
  const resources: { current: (() => void) | null } = { current: null };
  const releaseResources = () => {
    const dispose = resources.current;
    resources.current = null;
    dispose?.();
  };
  onCleanup(releaseResources);
  const [error, setError] = createSignal<string>();
  createEffect(
    createMemo(
      () =>
        [
          props.request.sessionId,
          props.request.epoch,
          props.request.uiId,
          props.ready ?? true,
          props.active ?? true,
          dialog(),
          viewport(),
        ] as const,
      {
        equals: shallow,
      },
    ),
    ([
      sessionId,
      epoch,
      uiId,
      ready,
      active,
      terminalDialog,
      viewportElement,
    ]) => {
      if (!ready || !terminalDialog || !viewportElement) {
        releaseResources();
        return;
      }
      if (resources.current || !active) return;
      const send = props.send,
        subscribe = props.subscribe;
      const cleanups: (() => void)[] = [];
      const report = (failure: unknown) => {
        setError(
          failure instanceof Error
            ? failure.message
            : "Terminal transport failed",
        );
        try {
          props.onError?.(failure);
        } catch {
          /* Advisory diagnostic. */
        }
      };
      let terminal: Terminal | undefined;
      const client = createTerminalConnection(
        {
          sessionId,
          epoch,
          uiId,
        },
        {
          send,
          write: (data, processed) => {
            if (!terminal) throw new Error("Terminal parser unavailable");
            terminal.write(data, processed);
          },
          onClose: () => terminalDialog.close(),
          onError: report,
        },
      );
      connection.current = client;
      resources.current = () => {
        fitNow.current = null;
        connection.current = null;
        client.dispose();
        for (const cleanup of cleanups.reverse()) {
          try {
            cleanup();
          } catch {
            /* Release remaining subscriptions. */
          }
        }
      };
      try {
        const terminalTheme = () => {
          const style = getComputedStyle(terminalDialog);
          return {
            background: style.backgroundColor,
            foreground: style.color,
            cursor: style.color,
          };
        };
        const term = new Terminal({
          cursorBlink: true,
          fontFamily: '"Cascadia Mono", Consolas, monospace',
          fontSize: 14,
          scrollback: 500,
          screenReaderMode: true,
          theme: terminalTheme(),
          linkHandler: {
            activate: (_event, value) => {
              const url = safeTerminalURL(value);
              if (url) props.openExternal(url);
            },
          },
        });
        terminal = term;
        cleanups.push(() => term.dispose());
        const fit = new FitAddon();
        term.loadAddon(fit);
        term.open(viewportElement);
        // Only default ink/canvas follow the UI; ANSI indices and RGB stay intact.
        const themeObserver = new MutationObserver(() => {
          term.options.theme = terminalTheme();
        });
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["style"],
        });
        cleanups.push(() => themeObserver.disconnect());
        // Subscribe before ready: Bun can synchronously emit from the ready handler.
        cleanups.push(subscribe(client.receive));
        const input = term.onData((data) => client.input(data, "text"));
        const binary = term.onBinary((data) => client.input(data, "binary"));
        const resize = term.onResize(({ cols, rows }) =>
          client.resize(cols, rows),
        );
        cleanups.push(
          () => input.dispose(),
          () => binary.dispose(),
          () => resize.dispose(),
        );
        // Do not preventDefault: xterm owns IME, keyboard, paste and Escape handling.
        const stop = (event: KeyboardEvent) => event.stopPropagation();
        terminalDialog.addEventListener("keydown", stop);
        terminalDialog.addEventListener("keyup", stop);
        cleanups.push(() => {
          terminalDialog.removeEventListener("keydown", stop);
          terminalDialog.removeEventListener("keyup", stop);
        });
        let frame = 0;
        const fitViewport = () => {
          if (!terminalDialog.open) return;
          try {
            const dimensions = fit.proposeDimensions();
            if (!dimensions) return;
            const cols = Math.max(2, Math.min(500, dimensions.cols));
            const rows = Math.max(2, Math.min(200, dimensions.rows));
            if (!validDimensions(cols, rows)) return;
            term.resize(cols, rows);
            client.ready(cols, rows);
          } catch (failure) {
            client.cancel();
            report(failure);
          }
        };
        fitNow.current = () => {
          fitViewport();
          term.focus();
        };
        const observer = new ResizeObserver(() => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(fitViewport);
        });
        observer.observe(viewportElement);
        cleanups.push(() => {
          observer.disconnect();
          cancelAnimationFrame(frame);
        });
      } catch (failure) {
        client.cancel();
        report(failure);
      }
    },
  );
  createEffect(
    createMemo(
      () =>
        [
          props.active ?? true,
          props.modal ?? true,
          props.ready ?? true,
          dialog(),
          viewport(),
        ] as const,
      {
        equals: shallow,
      },
    ),
    ([active, modal, ready, element]) => {
      try {
        element?.close();
        if (active) {
          if (modal) element?.showModal();
          else element?.show();
          if (ready) fitNow.current?.();
        }
      } catch (failure) {
        connection.current?.cancel();
        setError(
          failure instanceof Error
            ? failure.message
            : "Terminal view unavailable",
        );
      }
    },
  );
  return (
    <dialog
      ref={setDialog}
      data-terminal-ui="true"
      class="terminal-dialog window-no-drag"
      aria-label={attributeValue(
        props.request.title ?? translationDictionary().Extension,
      )}
      aria-modal={attributeValue(props.modal ?? true)}
      onCancel={(event) => event.preventDefault()}
      onKeyDown={(event) => event.stopPropagation()}
      onKeyUp={(event) => event.stopPropagation()}
    >
      <header>
        <strong>
          {props.request.title ?? translationDictionary().Extension}
        </strong>
        <button
          type="button"
          aria-label={attributeValue(translationDictionary().Close)}
          onClick={() => {
            const { sessionId, epoch, uiId } = props.request,
              client = connection.current,
              send = props.send;
            dialog()?.close();
            props.onDismiss?.();
            if (client) client.cancel();
            else
              send({
                sessionId,
                epoch,
                uiId,
                type: "cancel",
              });
          }}
        >
          <X size={18} />
        </button>
      </header>
      <div class="terminal-viewport" ref={setViewport} />
      {error() && <p role="alert">{error()}</p>}
    </dialog>
  );
}
