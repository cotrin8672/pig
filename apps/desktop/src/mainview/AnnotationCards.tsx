/** @jsxImportSource @solidjs/web */

import { createMemo, createSignal, For } from "solid-js";
import type { DraftAnnotation } from "../shared/annotations";
import { useAnnotationHighlight } from "./annotation-highlights";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { Quote, X } from "./lucide";
import { clipTooltipText, useTooltip } from "./Tooltip";

type Card = Omit<DraftAnnotation, "id">;
function DraftChip(
  _props: DraftAnnotation & {
    onRemove(id: string): void;
  },
) {
  const translationDictionary = useTranslationDictionary();
  const ref = useAnnotationHighlight(() => _props.id);
  const tip = useTooltip();
  const summary = createMemo(() => clipTooltipText(_props.quote, 48));
  return (
    <li
      class="composer-annotation"
      ref={ref}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users can preview the quote and see its source highlight.
      tabindex={0}
      {...tip(() => ({
        tier: "detail",
        side: "top",
        label: clipTooltipText(_props.quote, 400),
        description: _props.comment
          ? clipTooltipText(_props.comment, 300)
          : undefined,
      }))}
    >
      <Quote size={13} aria-hidden="true" />
      <span class="composer-annotation-label">{summary()}</span>
      <button
        type="button"
        class="annotation-remove"
        aria-label={attributeValue(
          `${translationDictionary()["Remove comment"]}: ${summary()}`,
        )}
        onClick={() => _props.onRemove(_props.id)}
      >
        <X size={14} />
      </button>
    </li>
  );
}

/** A sent annotation: the quoted passage and its comment, clamped until clicked. */
export function AnnotationCard(_props2: Card) {
  const [open, setOpen] = createSignal(false);
  return (
    <li class="annotation-card">
      <button
        type="button"
        aria-expanded={attributeValue(open())}
        data-open={attributeValue(open() || undefined)}
        onClick={() => setOpen(!open())}
      >
        <blockquote>{_props2.quote}</blockquote>
        {_props2.comment && <p>{_props2.comment}</p>}
      </button>
    </li>
  );
}

/** Unsent quotes above the editor, each removable before sending. */
export function AnnotationDrafts(_props3: {
  annotations: DraftAnnotation[];
  onRemove(id: string): void;
}) {
  return (
    <>
      {!_props3.annotations.length ? null : (
        <ul class="composer-annotations">
          {
            <For
              each={_props3.annotations}
              keyed={(annotation) => annotation.id}
            >
              {(_item, _index) => (
                <DraftChip {..._item()} onRemove={_props3.onRemove} />
              )}
            </For>
          }
        </ul>
      )}
    </>
  );
}
