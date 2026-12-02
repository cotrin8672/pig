import Quote from "@lucide/solid/icons/quote";
import X from "@lucide/solid/icons/x";
import { createMemo, createSignal, For, Show } from "solid-js";
import type { DraftAnnotation } from "../shared/annotations";
import { useAnnotationHighlight } from "./annotation-highlights";
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { clipTooltipText, useTooltip } from "./Tooltip";

type Card = Omit<DraftAnnotation, "id">;
function DraftChip(props: DraftAnnotation & { onRemove(id: string): void }) {
  const translationDictionary = useTranslationDictionary();
  const ref = useAnnotationHighlight(() => props.id);
  const tip = useTooltip();
  const summary = createMemo(() => clipTooltipText(props.quote, 48));
  return (
    <li
      class="composer-annotation"
      ref={ref}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users can preview the quote and see its source highlight.
      tabindex={0}
      {...tip(() => ({
        tier: "detail",
        side: "top",
        label: clipTooltipText(props.quote, 400),
        description: props.comment
          ? clipTooltipText(props.comment, 300)
          : undefined,
      }))}
    >
      <Quote size={13} aria-hidden="true" />
      <span class="composer-annotation-label">{summary()}</span>
      <button
        type="button"
        class="annotation-remove"
        aria-label={`${translationDictionary()["Remove comment"]}: ${summary()}`}
        onClick={() => props.onRemove(props.id)}
      >
        <X size={14} />
      </button>
    </li>
  );
}

/** A sent annotation: the quoted passage and its comment, clamped until clicked. */
export function AnnotationCard(props: Card) {
  const [open, setOpen] = createSignal(false);
  return (
    <li class="annotation-card">
      <button
        type="button"
        aria-expanded={attributeValue(open())}
        data-open={attributeValue(open() || undefined)}
        onClick={() => setOpen(!open())}
      >
        <blockquote>{props.quote}</blockquote>
        {props.comment && <p>{props.comment}</p>}
      </button>
    </li>
  );
}

/** Unsent quotes above the editor, each removable before sending. */
export function AnnotationDrafts(props: {
  annotations: DraftAnnotation[];
  onRemove(id: string): void;
}) {
  return (
    <Show
      when={!props.annotations.length}
      fallback={
        <ul class="composer-annotations">
          <For each={props.annotations} keyed={(annotation) => annotation.id}>
            {(item) => <DraftChip {...item()} onRemove={props.onRemove} />}
          </For>
        </ul>
      }
    >
      {null}
    </Show>
  );
}
