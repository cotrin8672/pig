import type { JSX } from "@solidjs/web";
import CircleAlert from "@lucide/solid/icons/circle-exclamation-point";
import "./error-alert.css";

export function ErrorAlert(props: { children: JSX.Element }) {
  return (
    <div class="error-alert" role="alert">
      <CircleAlert size={16} aria-hidden="true" />
      {props.children}
    </div>
  );
}
