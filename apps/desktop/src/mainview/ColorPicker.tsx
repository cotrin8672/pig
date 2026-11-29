import { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  untrack,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
import { defaultThemeColor, normalizeThemeColor } from "../shared/theme-color";
import { colorAtPoint, type Hsv, hexToHsv, hsvToHex } from "./color-space";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { ChevronDown, RotateCcw } from "./lucide";
import { TextField } from "./primitives/TextField";
import "./color-picker.css";
export const colorPresets = [
  defaultThemeColor,
  "#b39be8",
  "#dc91b6",
  "#e89c89",
  "#d9ba76",
  "#93b99b",
  "#7dbfbd",
  "#a8a8a8",
];
export function ColorPicker(_props: {
  value: string;
  onChange: (color: string) => void;
  label: string;
}) {
  const translationDictionary = useTranslationDictionary();
  const id = createUniqueId();
  const trigger = {
    current: null,
  } as {
    current: HTMLButtonElement | null;
  };
  const panel = {
    current: null,
  } as {
    current: HTMLDivElement | null;
  };
  const [open, setOpen] = createSignal(false);
  const [hsv, setHsv] = createSignal((() => hexToHsv(_props.value))());
  const [draft, setDraft] = createSignal(_props.value);
  const emitted = untrack(() => ({
    current: _props.value,
  }));
  const frame = {
    current: undefined,
  } as {
    current: number | undefined | undefined;
  };
  const pending = {
    current: undefined,
  } as {
    current: string | undefined | undefined;
  };
  createEffect(
    createMemo(() => [_props.value], {
      equals: shallow,
    }),
    () => {
      const _current = _props.value,
        _current2 = emitted;
      setDraft(_current);
      if (_current !== _current2.current) {
        _current2.current = _current;
        setHsv((previous) => hexToHsv(_current, previous.h));
      }
    },
  );
  // At most one preview/store update per painted frame while dragging.
  function emit(color: string) {
    emitted.current = color;
    pending.current = color;
    if (frame.current !== undefined) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = undefined;
      if (pending.current) _props.onChange(pending.current);
      pending.current = undefined;
    });
  }
  function flush() {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
    if (pending.current) _props.onChange(pending.current);
    pending.current = undefined;
  }
  createEffect(
    () => [],
    () => {
      return () => {
        if (frame.current !== undefined) cancelAnimationFrame(frame.current);
        // A navigation/close between pointer frames must not lose the final choice.
        if (pending.current) _props.onChange(pending.current);
      };
    },
  );
  createEffect(
    createMemo(() => [open()], {
      equals: shallow,
    }),
    () => {
      const _current4 = open();
      const element = panel.current;
      if (!element) return;
      if (!_current4) return;
      function position() {
        const anchor = trigger.current?.getBoundingClientRect();
        if (!anchor || !element) return;
        const margin = 12;
        const width = element.getBoundingClientRect().width;
        const height = element.getBoundingClientRect().height;
        const below = anchor.bottom + 8;
        element.style.left = `${Math.max(margin, Math.min(anchor.right - width, window.innerWidth - width - margin))}px`;
        element.style.top = `${Math.max(margin, Math.min(below + height <= window.innerHeight - margin ? below : anchor.top - height - 8, window.innerHeight - height - margin))}px`;
      }
      position();
      window.addEventListener("resize", position);
      document.addEventListener("scroll", position, true);
      return () => {
        window.removeEventListener("resize", position);
        document.removeEventListener("scroll", position, true);
      };
    },
  );
  function update(next: Hsv) {
    setHsv(next);
    const color = hsvToHex(next);
    setDraft(color);
    emit(color);
  }
  function select(color: string) {
    setHsv((previous) => hexToHsv(color, previous.h));
    setDraft(color);
    emit(color);
    flush();
  }
  function commitHex() {
    const normalized = normalizeThemeColor(draft());
    if (normalized) select(normalized);
    else setDraft(_props.value);
  }
  function point(
    event: PointerEvent & {
      currentTarget: HTMLDivElement;
    },
  ) {
    const bounds = event.currentTarget.getBoundingClientRect();
    update({
      ...hsv(),
      ...colorAtPoint(
        event.clientX - bounds.left,
        event.clientY - bounds.top,
        bounds.width,
        bounds.height,
      ),
    });
  }
  const paint = createMemo(
    () =>
      ({
        "--picker-color": _props.value,
        "--picker-hue": `hsl(${hsv().h} 100% 50%)`,
        "--picker-x": `${hsv().s}%`,
        "--picker-y": `${100 - hsv().v}%`,
      }) as JSX.CSSProperties,
  );
  return (
    <div class="color-picker" style={paint()}>
      <button
        ref={(_element) => (trigger.current = _element)}
        type="button"
        class="color-picker-trigger"
        aria-label={attributeValue(
          `${_props.label}: ${_props.value.toUpperCase()}`,
        )}
        aria-expanded={attributeValue(open())}
        aria-controls={attributeValue(id)}
        aria-haspopup="dialog"
        popovertarget={id}
      >
        <i class="color-picker-swatch" aria-hidden="true" />
        <span>{_props.value.toUpperCase()}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      <div
        ref={(_element2) => (panel.current = _element2)}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={attributeValue(_props.label)}
        class="color-picker-panel"
        onToggle={() => {
          const visible = !!panel.current?.matches(":popover-open");
          setOpen(visible);
          if (!visible) {
            flush();
            if (
              document.activeElement === document.body ||
              panel.current?.contains(document.activeElement)
            )
              trigger.current?.focus();
          }
        }}
      >
        {open() && (
          <>
            <div class="color-picker-heading">
              <span>{_props.label}</span>
              <button
                type="button"
                class="color-picker-reset"
                aria-label={attributeValue(
                  translationDictionary()["Reset to default"],
                )}
                onClick={() => select(defaultThemeColor)}
              >
                <RotateCcw size={14} aria-hidden="true" />
              </button>
            </div>
            {/* Pointer enhancement; both dimensions also have native keyboard-accessible sliders. */}
            <div
              class="color-picker-plane"
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                event.currentTarget.querySelector("input")?.focus({
                  preventScroll: true,
                });
                point(event);
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId))
                  point(event);
              }}
              onPointerUp={flush}
              onPointerCancel={flush}
            >
              <input
                class="color-picker-plane-input"
                type="range"
                min="0"
                max="100"
                step="1"
                aria-label={attributeValue(
                  translationDictionary().colorSaturation,
                )}
                value={hsv().s}
                onInput={(event) =>
                  update({
                    ...hsv(),
                    s: Number(event.currentTarget.value),
                  })
                }
              />
              <input
                class="color-picker-plane-input"
                type="range"
                min="0"
                max="100"
                step="1"
                aria-label={attributeValue(
                  translationDictionary().colorBrightness,
                )}
                value={hsv().v}
                onInput={(event) =>
                  update({
                    ...hsv(),
                    v: Number(event.currentTarget.value),
                  })
                }
              />
              <i class="color-picker-cursor" aria-hidden="true" />
            </div>
            <input
              class="color-picker-hue"
              type="range"
              min="0"
              max="360"
              step="1"
              aria-label={attributeValue(translationDictionary().colorHue)}
              value={hsv().h}
              onInput={(event) =>
                update({
                  ...hsv(),
                  h: Number(event.currentTarget.value),
                })
              }
            />
            <fieldset
              class="color-picker-presets"
              aria-label={attributeValue(translationDictionary().colorPresets)}
            >
              {
                <For each={colorPresets} keyed={(color) => color}>
                  {(_item, _index) => (
                    <button
                      type="button"
                      class="color-picker-preset"
                      aria-label={attributeValue(_item().toUpperCase())}
                      aria-pressed={attributeValue(_props.value === _item())}
                      style={
                        {
                          "--swatch": _item(),
                        } as JSX.CSSProperties
                      }
                      onClick={() => select(_item())}
                    />
                  )}
                </For>
              }
            </fieldset>
            <div class="color-picker-hex">
              <label for={`${id}-hex`}>HEX</label>
              <TextField
                id={`${id}-hex`}
                value={draft()}
                maxlength={7}
                spellcheck="false"
                autocomplete="off"
                aria-label={attributeValue(translationDictionary().colorHex)}
                aria-invalid={attributeValue(!normalizeThemeColor(draft()))}
                onInput={(event) => {
                  const text = event.currentTarget.value;
                  setDraft(text);
                  if (/^#?[\da-f]{6}$/i.test(text)) {
                    const normalized = normalizeThemeColor(text);
                    if (normalized) {
                      setHsv((previous) => hexToHsv(normalized, previous.h));
                      emit(normalized);
                    }
                  }
                }}
                onBlur={commitHex}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.isComposing) {
                    event.preventDefault();
                    commitHex();
                  }
                }}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
