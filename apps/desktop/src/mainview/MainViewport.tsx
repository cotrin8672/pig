import type { JSX } from "@solidjs/web";
import { attributeValue } from "./element-attributes";
/** Reveal window chrome by clipping the page, never by resizing its layout. */
export function MainViewport(props: { busy?: boolean; children: JSX.Element }) {
  return (
    <main aria-busy={attributeValue(props.busy)}>
      <div class="main-clip">
        <div class="main-viewport">{props.children}</div>
      </div>
    </main>
  );
}
