/** @jsxImportSource @solidjs/web */

import type { JSX } from "@solidjs/web";
import { createEffect, createSignal, omit } from "solid-js";
import { attributeValue } from "../element-attributes";
import { useTranslationDictionary } from "../i18n";
import "./confirm-button.css";

/** How long the armed state waits for the second press. Matches the ring animation. */
const ARMED_MS = 3000;

/**
 * Two-press confirmation instead of a modal dialog: the first press arms the
 * button (a countdown ring runs around it), a second press within ARMED_MS
 * runs `onConfirm`. Timeout, Escape or losing focus disarms it. Both labels
 * share one grid cell, so the button never changes width.
 */
export function ConfirmButton(
  props: Omit<JSX.IntrinsicElements["button"], "onClick" | "type" | "class"> & {
    class?: string;
    onConfirm: () => void;
    children: JSX.Element;
    /** Shown while armed; defaults to the "Confirm" label. */
    armedLabel?: JSX.Element;
  },
) {
  const rest = omit(
    props,
    "onConfirm",
    "children",
    "armedLabel",
    "class",
    "onBlur",
    "onKeyDown",
  );
  const translationDictionary = useTranslationDictionary();
  const [armed, setArmed] = createSignal(false);
  createEffect(armed, (isArmed) => {
    if (!isArmed) return;
    const timer = setTimeout(() => setArmed(false), ARMED_MS);
    return () => clearTimeout(timer);
  });
  return (
    <button
      {...rest}
      type="button"
      class={`confirm-button ${props.class ?? ""} ${armed() ? "armed" : ""}`}
      onClick={() => {
        if (!armed()) return setArmed(true);
        setArmed(false);
        props.onConfirm();
      }}
      onBlur={(event) => {
        setArmed(false);
        const handler = props.onBlur;
        if (typeof handler === "function") handler(event);
        else handler?.[0](handler[1], event);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && armed()) {
          event.preventDefault();
          event.stopPropagation();
          setArmed(false);
          return;
        }
        const handler = props.onKeyDown;
        if (typeof handler === "function") handler(event);
        else handler?.[0](handler[1], event);
      }}
    >
      <span class="confirm-label">
        <span class="confirm-idle" aria-hidden={attributeValue(armed())}>
          {props.children}
        </span>
        <span class="confirm-armed" aria-hidden={attributeValue(!armed())}>
          {props.armedLabel ?? translationDictionary().Confirm}
        </span>
      </span>
      <span class="sr-only" aria-live="polite">
        {armed() ? translationDictionary()["Press again to confirm"] : ""}
      </span>
    </button>
  );
}
