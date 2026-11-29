import { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createSignal,
  merge,
  untrack,
} from "solid-js";
import { shallow } from "zustand/vanilla/shallow";
/** @jsxImportSource @solidjs/web */
import { attributeValue } from "./element-attributes";
import { useTranslationDictionary } from "./i18n";
import { Columns2, Copy, Minus, Rows2, Square, X } from "./lucide";
import type { SplitAxis } from "./pane-layout";

type WindowAction = "minimize" | "toggleMaximize" | "close";
export function isTitlebarHotzone(
  x: number,
  y: number,
  bounds: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
  expanded = false,
) {
  const margin = expanded ? 24 : 0;
  return (
    x >= bounds.left - margin &&
    x <= bounds.right + margin &&
    y >= bounds.top - margin &&
    y <= Math.max(bounds.top + 16, bounds.bottom) + margin
  );
}
export class TitlebarHover {
  expanded = false;
  private timer?: ReturnType<typeof setTimeout>;
  private dragging = false;
  constructor(
    private show: (visible: boolean) => void,
    private isHovered: (expanded: boolean) => boolean,
  ) {}
  enter = () => {
    this.dispose();
    this.expanded = true;
    this.show(true);
  };
  leave = () => {
    if (this.dragging || this.timer !== undefined) return;
    // Native window moves can briefly report a false mouseleave.
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (!this.dragging && !this.isHovered(this.expanded)) this.reset();
    }, 200);
  };
  startDrag = () => {
    this.dragging = true;
    this.enter();
  };
  endDrag = () => {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.isHovered(this.expanded)) this.enter();
    else this.leave();
  };
  reset = () => {
    this.dragging = false;
    this.dispose();
    this.expanded = false;
    this.show(false);
  };
  dispose = () => {
    clearTimeout(this.timer);
    this.timer = undefined;
  };
}
export function WindowTitlebar(_props: {
  maximized: boolean;
  onAction: (action: WindowAction) => void;
  onSplit?: (axis: SplitAxis) => void;
  splitDisabled?: boolean;
  children?: JSX.Element;
  /** Live sidebar width while dragging (see App). */
  style?: JSX.CSSProperties;
}) {
  _props = merge(
    {
      splitDisabled: false,
    },
    _props,
  );
  const translationDictionary = useTranslationDictionary();
  const root = {
    current: null,
  } as {
    current: HTMLDivElement | null;
  };
  const pointer = {
    current: null,
  } as {
    current: {
      x: number;
      y: number;
    } | null | null;
  };
  const previousMaximized = untrack(() => ({
    current: _props.maximized,
  }));
  const [expanded, setExpanded] = createSignal(false);
  const hover = untrack(
    () =>
      new TitlebarHover(setExpanded, (expanded) => {
        const point = pointer.current;
        const bounds = root.current?.getBoundingClientRect();
        return (
          !!point &&
          !!bounds &&
          isTitlebarHotzone(point.x, point.y, bounds, expanded)
        );
      }),
  );
  createEffect(
    createMemo(() => [hover], {
      equals: shallow,
    }),
    () => {
      const _current = hover;
      // WebView2's native move loop may consume mouseup; recover on the next move.
      const onMouseMove = (event: MouseEvent) => {
        pointer.current = {
          x: event.clientX,
          y: event.clientY,
        };
        const bounds = root.current?.getBoundingClientRect();
        if (
          bounds &&
          isTitlebarHotzone(
            event.clientX,
            event.clientY,
            bounds,
            _current.expanded,
          )
        )
          _current.enter();
        else _current.leave();
        if (event.buttons === 0) _current.endDrag();
      };
      const onLeaveWindow = (event: MouseEvent) => {
        // Snapped Windows frames can report a leave just above the client area.
        pointer.current = {
          x: event.clientX,
          y: event.clientY,
        };
        _current.leave();
      };
      const onBlur = () => {
        pointer.current = null;
        _current.reset();
      };
      window.addEventListener("mouseup", _current.endDrag);
      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("blur", onBlur);
      document.documentElement.addEventListener("mouseleave", onLeaveWindow);
      return () => {
        _current.dispose();
        window.removeEventListener("mouseup", _current.endDrag);
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("blur", onBlur);
        document.documentElement.removeEventListener(
          "mouseleave",
          onLeaveWindow,
        );
      };
    },
  );
  createEffect(
    createMemo(() => [hover, _props.maximized], {
      equals: shallow,
    }),
    () => {
      const _current2 = previousMaximized,
        _current3 = _props.maximized,
        _current4 = hover;
      if (_current2.current !== _current3) {
        _current2.current = _current3;
        _current4.reset();
      }
    },
  );
  return (
    <div
      ref={(_element) => (root.current = _element)}
      class="window-titlebar"
      style={_props.style}
      role="toolbar"
      aria-label={attributeValue(translationDictionary()["Window controls"])}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard entry point reveals the collapsed toolbar before its buttons can receive focus.
      tabindex={0}
      data-expanded={attributeValue(expanded())}
      onMouseDown={(event) => event.preventDefault()}
      onMouseEnter={hover.enter}
      onMouseLeave={(event) => {
        pointer.current = {
          x: event.clientX,
          y: event.clientY,
        };
        hover.leave();
      }}
    >
      <div class="window-titlebar-content">
        {/* biome-ignore lint/a11y/noStaticElementInteractions: Native drag handle; the maximize button provides a keyboard alternative. */}
        <div
          class="window-titlebar-drag window-drag-region"
          onMouseDown={(event) => {
            if (
              event.button === 0 &&
              event.detail === 1 &&
              event.target instanceof Element &&
              !event.target.closest(".window-no-drag")
            )
              hover.startDrag();
          }}
        >
          {_props.children}
        </div>
        {_props.onSplit && (
          <div class="window-controls window-pane-controls window-no-drag">
            <button
              type="button"
              aria-label={attributeValue(
                translationDictionary().paneSplitColumns,
              )}
              disabled={_props.splitDisabled}
              onClick={() => _props.onSplit?.("columns")}
            >
              <Columns2 size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={attributeValue(translationDictionary().paneSplitRows)}
              disabled={_props.splitDisabled}
              onClick={() => _props.onSplit?.("rows")}
            >
              <Rows2 size={14} aria-hidden="true" />
            </button>
          </div>
        )}
        <div class="window-controls window-no-drag">
          <button
            type="button"
            aria-label={attributeValue(translationDictionary().Minimize)}
            onClick={() => _props.onAction("minimize")}
          >
            <Minus size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={attributeValue(
              _props.maximized
                ? translationDictionary().Restore
                : translationDictionary().Maximize,
            )}
            onClick={() => _props.onAction("toggleMaximize")}
          >
            {_props.maximized ? (
              <Copy size={12} aria-hidden="true" />
            ) : (
              <Square size={12} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            class="window-close"
            aria-label={attributeValue(translationDictionary()["Close window"])}
            onClick={() => _props.onAction("close")}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
