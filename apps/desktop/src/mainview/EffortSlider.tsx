import Brain from "@lucide/solid/icons/brain";
import {
  createMemo,
  createSignal,
  createUniqueId,
  For,
  onCleanup,
  Show,
} from "solid-js";
import { effortLabels } from "../shared/effort";
import type { Effort } from "../shared/rpc-schema";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";

// Drag/keyboard effort slider; commits only on release so drags don't spam saves.
export function EffortSlider(props: {
  levels: readonly Effort[];
  value: Effort;
  disabled?: boolean;
  onCommit: (level: Effort) => Promise<unknown>;
}) {
  const translationDictionary = useTranslationDictionary();
  const id = createUniqueId();
  const [draft, setDraft] = createSignal(() => props.value);
  const blocked = createMemo(() => !!props.disabled || props.levels.length < 2);
  // Dragging ends whenever the slider becomes (un)usable.
  const [dragging, setDragging] = createSignal(() => {
    blocked();
    return false;
  });
  let revision = 0;
  onCleanup(() => {
    revision++;
  });
  return (
    <Show when={!(props.levels.length < 2)}>
      {(_visible) => {
        const index = createMemo(() =>
          Math.max(0, props.levels.indexOf(draft())),
        );
        const progress = createMemo(() => index() / (props.levels.length - 1));
        function commit(level: Effort | undefined) {
          if (level === undefined || props.disabled || level === props.value)
            return;
          // On failure the parent keeps the old value; restore the thumb to it.
          const current = ++revision;
          void props.onCommit(level).catch(() => {
            if (revision === current) setDraft(props.value);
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
              data-disabled={attributeValue(props.disabled || undefined)}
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
                <For each={props.levels}>
                  {(item, position) => (
                    <span
                      style={{
                        left: `${(position() / (props.levels.length - 1)) * 100}%`,
                      }}
                      data-filled={attributeValue(position() <= index())}
                    />
                  )}
                </For>
              </div>
              <input
                id={id}
                class="effort-range"
                type="range"
                min={0}
                max={props.levels.length - 1}
                step={1}
                value={index()}
                disabled={props.disabled}
                aria-label={translationDictionary()["Reasoning effort"]}
                aria-valuetext={effortLabels[draft()]}
                onInput={(event) => {
                  const level = props.levels[event.currentTarget.valueAsNumber];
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
                  commit(props.levels[event.currentTarget.valueAsNumber]);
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
                    commit(props.levels[event.currentTarget.valueAsNumber]);
                }}
                onPointerCancel={() => {
                  setDragging(false);
                  setDraft(props.value);
                }}
              />
            </div>
            {/* Every label shares one grid cell so the widest fixes the width and the slider never shifts. */}
            <output class="effort-value" for={id}>
              <For each={props.levels}>
                {(item) => (
                  <span
                    data-active={attributeValue(item === draft() || undefined)}
                  >
                    {effortLabels[item]}
                  </span>
                )}
              </For>
            </output>
          </div>
        );
      }}
    </Show>
  );
}
