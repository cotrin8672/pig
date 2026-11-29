import type { JSX } from "@solidjs/web";
import type { Evidence } from "./catalog";
import "./catalog.css";

/** Storybook-only documentation shell; never imported by the production UI. */
export function CatalogPage(props: {
  title: string;
  intro: string;
  children: JSX.Element;
}) {
  return (
    <main class="ds-review" aria-label={props.title}>
      <header class="ds-review-header">
        <span class="ds-review-kicker">Design system · Review only</span>
        <h1>{props.title}</h1>
        <p>{props.intro}</p>
        <p class="ds-review-boundary">
          Storybookで方針を確認する段階です。本番UI・共通CSS・通信処理は変更せず、
          合意後に部品ごとに移行します。ここでの操作はサンプル内で完結します。
        </p>
      </header>
      {props.children}
    </main>
  );
}

export function CatalogSection(props: {
  title: string;
  children: JSX.Element;
}) {
  return (
    <section class="ds-review-section">
      <h2>{props.title}</h2>
      {props.children}
    </section>
  );
}

export function Example(props: {
  title: string;
  evidence: Evidence;
  source: string;
  use: string;
  avoid: string;
  children: JSX.Element;
}) {
  return (
    <section class="ds-review-card" data-ui-surface="card">
      <header>
        <span class="ds-review-tag">{props.evidence}</span>
        <h3>{props.title}</h3>
        <code class="ds-review-source">{props.source}</code>
      </header>
      <dl class="ds-review-guidance">
        <div>
          <dt>使うとき</dt>
          <dd>{props.use}</dd>
        </div>
        <div>
          <dt>使わないとき</dt>
          <dd>{props.avoid}</dd>
        </div>
      </dl>
      <div class="ds-review-demo">{props.children}</div>
    </section>
  );
}
