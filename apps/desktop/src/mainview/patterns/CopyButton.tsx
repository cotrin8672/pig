import Check from "@lucide/solid/icons/check";
import Copy from "@lucide/solid/icons/copy";
import {
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { IconButton } from "../primitives/IconButton";
import "./copy-button.css";
export function CopyButton(
  props: {
    label: string;
    copiedLabel?: string;
    copy: () => Promise<void>;
    onError: (error: unknown) => void;
    persistent?: boolean;
    disabled?: boolean;
  } & (
    | {
        variant?: "inline";
        class?: string;
      }
    | {
        variant: "icon";
        class?: never;
      }
  ),
) {
  let alive = true;
  onCleanup(() => {
    alive = false;
  });
  const [copied, setCopied] = createSignal(0);
  createEffect(
    createMemo(() => [copied(), props.persistent] as const, {
      equals: shallow,
    }),
    ([count, persistent]) => {
      if (!count || persistent) return;
      const timer = setTimeout(() => setCopied(0), 1500);
      return () => clearTimeout(timer);
    },
  );
  const button = {
    get "aria-label"() {
      return copied() ? (props.copiedLabel ?? props.label) : props.label;
    },
    get disabled() {
      return props.disabled;
    },
    onClick: async () => {
      const copy = props.copy,
        onError = props.onError;
      try {
        await copy();
        if (alive) setCopied((previous) => previous + 1);
      } catch (error) {
        onError(error);
      }
    },
  };
  const icon = (
    <Show when={copied()} fallback={<Copy size={14} aria-hidden="true" />}>
      <For each={[copied()]}>
        {() => <Check size={14} class="completion-pop" aria-hidden="true" />}
      </For>
    </Show>
  );
  return (
    <Show
      when={props.variant === "icon"}
      fallback={
        <button
          {...button}
          type="button"
          class={props.class ? `copy-button ${props.class}` : "copy-button"}
        >
          {icon}
        </button>
      }
    >
      <IconButton {...button}>{icon}</IconButton>
    </Show>
  );
}
