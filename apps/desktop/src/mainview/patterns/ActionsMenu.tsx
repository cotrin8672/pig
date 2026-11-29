import { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "../element-attributes";
import { MoreHorizontal } from "../lucide";
import "./actions-menu.css";

/** Shared native popover, positioning and keyboard behavior for sidebar actions. */
export function ActionsMenu(_props: {
  label: string;
  disabled?: boolean;
  children: (close: () => void) => JSX.Element;
  onOpen?: () => void;
}) {
  const trigger = {
    current: null,
  } as {
    current: HTMLButtonElement | null;
  };
  const menu = {
    current: null,
  } as {
    current: HTMLDivElement | null;
  };
  const id = createUniqueId();
  const [open, setOpen] = createSignal(false);
  function close() {
    if (menu.current?.matches(":popover-open")) menu.current.hidePopover();
  }
  createEffect(
    createMemo(() => [open()], {
      equals: shallow,
    }),
    () => {
      const _current = open();
      if (!_current) return;
      const close = () => {
        if (menu.current?.matches(":popover-open")) menu.current.hidePopover();
      };
      const list = trigger.current?.closest(".project-list");
      list?.addEventListener("scroll", close);
      window.addEventListener("resize", close);
      return () => {
        list?.removeEventListener("scroll", close);
        window.removeEventListener("resize", close);
      };
    },
  );
  return (
    <>
      <button
        ref={(_element) => (trigger.current = _element)}
        type="button"
        class="thread-more"
        popovertarget={id}
        aria-haspopup="menu"
        aria-expanded={attributeValue(open())}
        aria-label={attributeValue(_props.label)}
        disabled={_props.disabled}
        onClick={() => {
          if (menu.current?.matches(":popover-open")) return;
          _props.onOpen?.();
          requestAnimationFrame(() => {
            const popup = menu.current,
              button = trigger.current;
            if (!popup?.matches(":popover-open") || !button) return;
            // offset* ignores the opening scale, so the menu lands at its full size.
            const anchor = button.getBoundingClientRect(),
              panel = {
                width: popup.offsetWidth,
                height: popup.offsetHeight,
              },
              below = anchor.bottom + panel.height + 4 <= innerHeight - 8;
            popup.style.left = `${Math.max(8, Math.min(innerWidth - panel.width - 8, anchor.right - panel.width))}px`;
            popup.style.top = `${Math.max(8, Math.min(innerHeight - panel.height - 8, below ? anchor.bottom + 4 : anchor.top - panel.height - 4))}px`;
            popup.style.transformOrigin = below ? "top right" : "bottom right";
            popup
              .querySelector<HTMLButtonElement>("button:not(:disabled)")
              ?.focus();
          });
        }}
      >
        <MoreHorizontal size={15} />
      </button>
      <div
        ref={(_element2) => (menu.current = _element2)}
        id={id}
        popover="auto"
        class="session-menu"
        role="menu"
        aria-label={attributeValue(_props.label)}
        onToggle={() => setOpen(!!menu.current?.matches(":popover-open"))}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            close();
            trigger.current?.focus();
            return;
          }
          if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key))
            return;
          event.preventDefault();
          const buttons = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              "button:not(:disabled)",
            ),
          );
          const index = buttons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? buttons.length - 1
                : (index +
                    (event.key === "ArrowDown" ? 1 : -1) +
                    buttons.length) %
                  buttons.length;
          buttons[next]?.focus();
        }}
      >
        {_props.children(close)}
      </div>
    </>
  );
}
