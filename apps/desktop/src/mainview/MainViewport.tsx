/** @jsxImportSource @solidjs/web */

import { JSX } from "@solidjs/web";
import { attributeValue } from "./element-attributes";
/** Reveal window chrome by clipping the page, never by resizing its layout. */
export function MainViewport(_props: {
  busy?: boolean;
  children: JSX.Element;
}) {
  return (
    <main aria-busy={attributeValue(_props.busy)}>
      <div class="main-clip">
        <div class="main-viewport">{_props.children}</div>
      </div>
    </main>
  );
}
