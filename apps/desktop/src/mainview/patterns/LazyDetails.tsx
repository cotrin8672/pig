import { JSX } from "@solidjs/web";
import {
  Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  merge,
  useContext,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "../element-attributes";
export const DisclosureContext = createContext<
  Accessor<{
    values?: Record<string, boolean>;
    scope: string;
    reveal: number;
  }>
>(() => ({
  scope: "",
  reveal: 0,
}));

/** Only small view state survives navigation, never the body DOM. */
export function DisclosureScope(_props: {
  id: string;
  values?: Record<string, boolean>;
  reveal?: number;
  children: JSX.Element;
}) {
  const parent = useContext(DisclosureContext);
  const resolvedValues = createMemo(() => _props.values ?? parent().values);
  const resolvedReveal = createMemo(() => _props.reveal ?? parent().reveal);
  const scope = createMemo(() => `${parent().scope}/${_props.id}`);
  const context = createMemo(() => ({
    values: resolvedValues(),
    scope: scope(),
    reveal: resolvedReveal(),
  }));
  return (
    <DisclosureContext value={context}>{_props.children}</DisclosureContext>
  );
}
/**
 * A disclosure body grows from its summary: it stays mounted while closing and
 * is clipped only while `::details-content` moves, so focus rings stay visible.
 */
export function createDisclosureMotion() {
  const [moving, setMoving] = createSignal(false);
  let serial = 0;
  return {
    moving,
    /** Call from `toggle`, before the body unmounts. */
    toggle(details: HTMLDetailsElement) {
      const current = ++serial;
      // `::details-content` transitions fire no events and are not in getAnimations().
      const duration = Math.max(
        ...getComputedStyle(details, "::details-content")
          .transitionDuration.split(",")
          .map(parseFloat),
      );
      setMoving(duration > 0);
      if (duration > 0)
        setTimeout(() => {
          if (current === serial) setMoving(false);
        }, duration * 1000);
    },
  };
}
export function LazyDetails(_props2: {
  summary: JSX.Element;
  children: () => JSX.Element;
  class?: string;
  name?: string;
}) {
  _props2 = merge(
    {
      name: "body",
    },
    _props2,
  );
  const _value = useContext(DisclosureContext);
  const localValues: Record<string, boolean> = {};
  const values = createMemo(() => _value().values ?? localValues);
  const key = createMemo(() => `${_value().scope}/${_props2.name}`);
  const reveal = createMemo(() => _value().reveal);
  const [open, setOpen] = createSignal<boolean>(() => {
    const owner = values(),
      name = key();
    return !!reveal() || (owner[name] ?? false);
  });
  createEffect(
    createMemo(() => [reveal(), key(), values()] as const, {
      equals: shallow,
    }),
    ([serial, name, owner]) => {
      if (serial) owner[name] = true;
    },
  );
  const motion = createDisclosureMotion();
  return (
    <details
      class={_props2.class}
      data-disclosure={attributeValue(_props2.name)}
      data-moving={attributeValue(motion.moving() || undefined)}
      open={open()}
      onToggle={(event) => {
        const next = event.currentTarget.open;
        motion.toggle(event.currentTarget);
        values()[key()] = next;
        setOpen(next);
      }}
    >
      <summary>{_props2.summary}</summary>
      {(open() || motion.moving()) && _props2.children()}
    </details>
  );
}
