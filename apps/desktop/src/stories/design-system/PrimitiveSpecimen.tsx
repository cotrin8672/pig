import type { JSX } from "@solidjs/web";
import { createMemo, For } from "solid-js";
import "./specimen.css";

export function PrimitiveSpecimen(props: {
  layer?: "Primitives" | "Patterns" | "Domain" | "ChatRenderer";
  wide?: boolean;
  title: string;
  intro: string;
  context: string;
  children: JSX.Element;
  variants?: readonly { label: string; sample: JSX.Element }[];
}) {
  const layer = createMemo(() => props.layer ?? "Primitives");
  const renderer = createMemo(() => layer() === "ChatRenderer");
  const variants = createMemo(() => props.variants ?? []);
  return (
    <main
      class="ds-specimen"
      data-wide={props.wide || renderer() ? "true" : undefined}
    >
      <header>
        <small>{renderer() ? layer() : `Design system / ${layer()}`}</small>
        <h1>{props.title}</h1>
        <p>{props.intro}</p>
      </header>
      <figure class="ds-specimen-stage">
        <figcaption>{props.context}</figcaption>
        <div class="ds-specimen-example">{props.children}</div>
      </figure>
      {variants().length > 0 && (
        <section aria-label="バリエーション">
          <h2>バリエーション</h2>
          <div class="ds-specimen-variants">
            <For each={variants()} keyed={(variant) => variant.label}>
              {(variant) => (
                <figure>
                  <div class="ds-specimen-sample">{variant().sample}</div>
                  <figcaption>{variant().label}</figcaption>
                </figure>
              )}
            </For>
          </div>
        </section>
      )}
    </main>
  );
}
