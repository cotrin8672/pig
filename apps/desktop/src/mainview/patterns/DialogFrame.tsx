import { type JSX, Portal } from "@solidjs/web";
import { createUniqueId, omit } from "solid-js";
import "./dialog-frame.css";

type DialogFrameProps = Pick<
  JSX.IntrinsicElements["dialog"],
  "ref" | "onCancel" | "class" | "children" | `data-${string}`
> & {
  title: JSX.Element;
  closeAction: JSX.Element;
  onDismiss: () => void;
  footer?: JSX.Element;
};
export function DialogFrame(props: DialogFrameProps) {
  const heading = createUniqueId();
  const dialog = omit(
    props,
    "title",
    "closeAction",
    "onDismiss",
    "footer",
    "class",
    "children",
  );
  return (
    <Portal mount={document.body}>
      <dialog
        {...dialog}
        class={["dialog-frame", props.class]}
        aria-modal="false"
        aria-labelledby={heading}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.isComposing) return;
          event.preventDefault();
          event.stopPropagation();
          props.onDismiss();
        }}
      >
        <div class="dialog-heading">
          <h2 id={heading}>{props.title}</h2>
          {props.closeAction}
        </div>
        {props.children}
        {props.footer && <div class="dialog-actions">{props.footer}</div>}
      </dialog>
    </Portal>
  );
}
