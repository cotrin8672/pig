import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onCleanup,
  Show,
} from "solid-js";
import { effortLabels } from "../shared/effort";
import type { Effort } from "../shared/rpc-schema";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { Brain } from "./lucide";

// Drag/keyboard effort slider; commits only on release so drags don't spam saves.
export function EffortSlider(_props: {
  levels: readonly Effort[];
  value: Effort;
  disabled?: boolean;
  onCommit: (level: Effort) => Promise<unknown>;
}) {
  const translationDictionary = useTranslationDictionary();
  const id = createUniqueId();
  const [draft, setDraft] = createSignal(() => _props.value);
  const [dragging, setDragging] = createSignal(false);
  let revision = 0;
  onCleanup(() => {
    revision++;
  });
  createEffect(
    () => !!_props.disabled || _props.levels.length < 2,
    (blocked) => {
      if (blocked) setDragging(false);
    },
  );
  return (
    <Show when={!(_props.levels.length < 2)}>
      {(_visible) => {
        const index = createMemo(() =>
          Math.max(0, _props.levels.indexOf(draft())),
        );
        const progress = createMemo(() => index() / (_props.levels.length - 1));
        function commit(level: Effort | undefined) {
          if (level === undefined || _props.disabled || level === _props.value)
            return;
          // On failure the parent keeps the old value; restore the thumb to it.
          const current = ++revision;
          void _props.onCommit(level).catch(() => {
            if (revision === current) setDraft(_props.value);
          });
        }
        return (
          <div class="model-reasoning">
            <label for={id}>
              <Brain size={12} aria-hidden="true" />
              <span class="sr-only">
                {translationDictionary()["Reasoning effort"]}
              </span>
            </label>
            <div
              class="effort-slider"
              data-disabled={attributeValue(_props.disabled || undefined)}
              data-dragging={attributeValue(dragging() || undefined)}
              style={{
                "--effort-position": `calc(${progress() * 100}% + ${7 - progress() * 14}px)`,
              }}
            >
              <div class="effort-track" aria-hidden="true">
                <span class="effort-fill" />
              </div>
              <span class="effort-thumb" aria-hidden="true" />
              <div class="effort-ticks" aria-hidden="true">
                {
                  <For each={_props.levels} keyed={(level) => level}>
                    {(_item, _index) => (
                      <span
                        style={{
                          left: `${(_index() / (_props.levels.length - 1)) * 100}%`,
                        }}
                        data-filled={attributeValue(_index() <= index())}
                      />
                    )}
                  </For>
                }
              </div>
              <input
                id={id}
                class="effort-range"
                type="range"
                min={0}
                max={_props.levels.length - 1}
                step={1}
                value={index()}
                disabled={_props.disabled}
                aria-label={attributeValue(
                  translationDictionary()["Reasoning effort"],
                )}
                aria-valuetext={attributeValue(effortLabels[draft()])}
                onInput={(event) => {
                  const level =
                    _props.levels[Number(event.currentTarget.value)];
                  if (level !== undefined) setDraft(level);
                }}
                onPointerDown={(event) => {
                  if (event.button === 0) {
                    setDragging(true);
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }
                }}
                onPointerUp={(event) => {
                  setDragging(false);
                  commit(_props.levels[Number(event.currentTarget.value)]);
                }}
                onLostPointerCapture={() => setDragging(false)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commit(draft());
                  }
                  if (event.key !== "Escape") event.stopPropagation();
                }}
                onKeyUp={(event) => {
                  if (
                    [
                      "ArrowLeft",
                      "ArrowRight",
                      "ArrowUp",
                      "ArrowDown",
                      "Home",
                      "End",
                      "PageUp",
                      "PageDown",
                    ].includes(event.key)
                  )
                    commit(_props.levels[Number(event.currentTarget.value)]);
                }}
                onPointerCancel={() => {
                  setDragging(false);
                  setDraft(_props.value);
                }}
              />
            </div>
            {/* Every label shares one grid cell so the widest fixes the width and the slider never shifts. */}
            <output class="effort-value" for={id}>
              {
                <For each={_props.levels} keyed={(level) => level}>
                  {(_item2, _index2) => (
                    <span
                      data-active={attributeValue(
                        _item2() === draft() || undefined,
                      )}
                    >
                      {effortLabels[_item2()]}
                    </span>
                  )}
                </For>
              }
            </output>
          </div>
        );
      }}
    </Show>
  );
}
