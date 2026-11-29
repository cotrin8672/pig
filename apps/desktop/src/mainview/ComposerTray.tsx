/** @jsxImportSource @solidjs/web */
import { type JSX, Portal } from "@solidjs/web";
import {
  type Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  Show,
  untrack,
  useContext,
} from "solid-js";
import { attributeValue } from "./element-attributes";
import { Divider } from "./primitives/Divider";
import "./composer.css";

type Tray = {
  open: Accessor<string | null>;
  setOpen: (value: string | null) => void;
  slot: Accessor<HTMLElement | undefined>;
  setSlot: (element: HTMLElement) => void;
};
// null, not undefined: Solid throws for a missing context without a default.
const TrayContext = createContext<Tray | null>(null);

/** One tray section per composer: opening a counter closes any other. */
export function ComposerTrayScope(props: { children: JSX.Element }) {
  const [open, setOpen] = createSignal<string | null>(null);
  const [slot, setSlot] = createSignal<HTMLElement>();
  return (
    <TrayContext
      value={{
        open,
        setOpen: (value) => setOpen(() => value),
        slot,
        setSlot: (element) => setSlot(() => element),
      }}
    >
      {props.children}
    </TrayContext>
  );
}

/** Where the open section rests: on the composer's top edge, under waiting messages. */
export function ComposerTraySlot() {
  const tray = useContext(TrayContext);
  return <div class="composer-tray-slot" ref={(el) => tray?.setSlot(el)} />;
}

const reducedMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Counter buttons that open one section in the composer tray. Without a
 * surrounding scope (previews, SSR) the section renders in place.
 */
export function useComposerTray<T extends string>(
  sections: Accessor<readonly T[]>,
  initialSection?: Accessor<T | undefined>,
) {
  const id = createUniqueId(),
    buttons: Partial<Record<T, HTMLButtonElement>> = {};
  const tray = useContext(TrayContext);
  const initial = untrack(() => initialSection?.());
  const [local, setLocal] = createSignal<string | null>(
    initial ? `${id}:${initial}` : null,
  );
  const open = tray?.open ?? local,
    setOpen = tray?.setOpen ?? ((value: string | null) => setLocal(value));
  const selected = createMemo(() => {
    const value = open();
    if (!value?.startsWith(`${id}:`)) return null;
    const section = value.slice(id.length + 1) as T;
    return sections().includes(section) ? section : null;
  });
  // The rendered section outlives the selection while it slides away.
  let element: HTMLElement | undefined;
  const first = untrack(selected);
  const [shown, setShown] = createSignal<T | null>(() => first);
  createEffect(selected, (next) => {
    if (next !== null) return void setShown(() => next);
    const leaving = element;
    if (!leaving || untrack(shown) === null || reducedMotion())
      return void setShown(null);
    const animation = leaving.animate(
      [
        { height: `${leaving.offsetHeight}px`, opacity: 1 },
        { height: "0px", opacity: 0 },
      ],
      { duration: 160, easing: "ease-in" },
    );
    void animation.finished.then(
      () => selected() === null && setShown(null),
      () => {},
    );
    return () => animation.cancel();
  });
  const close = () => {
    const section = selected();
    setOpen(null);
    if (section !== null) buttons[section]?.focus();
  };
  function Panel(props: {
    class: string;
    "aria-label"?: string;
    children: JSX.Element;
  }) {
    const body = (
      <Show when={shown()}>
        <section
          ref={(el) => (element = el)}
          id={id}
          class="composer-tray-panel"
          aria-label={attributeValue(props["aria-label"])}
          tabindex={-1}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.stopPropagation();
            close();
          }}
        >
          <Divider class="composer-tray-divider" dashed />
          <div class={props.class}>{props.children}</div>
        </section>
      </Show>
    );
    return tray ? (
      <Show when={tray.slot()}>
        {(slot) => <Portal mount={slot()}>{body}</Portal>}
      </Show>
    ) : (
      body
    );
  }
  return {
    shown,
    element: () => element,
    close,
    trigger: (section: T) => ({
      ref: (button: HTMLButtonElement) => {
        buttons[section] = button;
      },
      get "aria-expanded"() {
        return attributeValue(selected() === section);
      },
      "aria-controls": id,
      onClick() {
        setOpen(selected() === section ? null : `${id}:${section}`);
      },
    }),
    Panel,
  };
}
