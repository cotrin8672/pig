/** @jsxImportSource @solidjs/web */
import "./divider.css";

/** The one divider line: solid between rows, dashed where one group ends and the next begins. */
export function Divider(props: { dashed?: boolean; class?: string }) {
  return (
    <hr
      class={props.class ? `ui-divider ${props.class}` : "ui-divider"}
      data-dashed={props.dashed ? "" : undefined}
    />
  );
}
