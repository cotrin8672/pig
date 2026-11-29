import type { JSX } from "@solidjs/web";
import "./composer-form.css";

export function ComposerForm(props: {
  children: JSX.Element;
  toolbar?: JSX.Element;
  submit: JSX.Element;
  onSubmit: JSX.EventHandler<HTMLFormElement, SubmitEvent>;
}) {
  return (
    <form class="composer" onSubmit={(event) => props.onSubmit(event)}>
      {props.children}
      <div class="composer-toolbar">
        {props.toolbar}
        <div class="send-controls">{props.submit}</div>
      </div>
    </form>
  );
}
