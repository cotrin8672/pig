import type { JSX } from "@solidjs/web";
import { createEffect } from "solid-js";
import X from "@lucide/solid/icons/x";
import { IconButton } from "../primitives/IconButton";
import { DialogFrame } from "./DialogFrame";
import "./sheet.css";

export function Sheet(props: {
  open: boolean;
  title: JSX.Element;
  onClose: () => void;
  children: JSX.Element;
  footer?: JSX.Element;
  wide?: boolean;
}) {
  let dialog: HTMLDialogElement | undefined;
  let opener: HTMLElement | null = null;
  createEffect(
    () => props.open,
    (open) => {
      if (!dialog) return;
      if (open && !dialog.open) {
        opener = document.activeElement as HTMLElement | null;
        dialog.show();
        const opened = dialog;
        queueMicrotask(() => {
          if (opened.isConnected && opened.open && props.open)
            opened
              .querySelector<HTMLElement>(
                "input:not([type=checkbox]), .primary",
              )
              ?.focus();
        });
      } else if (!open && dialog.open) {
        dialog.close();
        if (opener?.isConnected) opener.focus();
      }
    },
  );
  return (
    <DialogFrame
      ref={(node) => {
        dialog = node;
      }}
      class="mac-sheet"
      data-wide={props.wide ? "true" : undefined}
      title={props.title}
      onDismiss={() => props.onClose()}
      closeAction={
        <IconButton aria-label="閉じる" onClick={() => props.onClose()}>
          <X size={15} aria-hidden="true" />
        </IconButton>
      }
      footer={props.footer}
    >
      {props.children}
    </DialogFrame>
  );
}
