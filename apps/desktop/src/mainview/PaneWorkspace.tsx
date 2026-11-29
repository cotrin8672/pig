/** @jsxImportSource @solidjs/web */

import { dynamic, JSX } from "@solidjs/web";
import { createMemo, createSignal, For, omit, onCleanup, Show } from "solid-js";
import { ChatOpening } from "./ChatOpening";
import type { ChatSnapshot } from "./chat-snapshot";
import { attributeValue } from "./element-attributes";
import { getTranslationDictionary, useTranslationDictionary } from "./i18n";
import { SquarePen, X } from "./lucide";
import {
  PaneDragGrip,
  PaneDropOverlay,
  paneRect,
  usePaneDrag,
} from "./PaneDrag";
import { type PaneNode, paneGeometry } from "./pane-layout";
import { closePane, dropPane, focusPane, newChatInPane } from "./pane-state";
import { ResizeDivider } from "./ResizeDivider";
import { useStore } from "./store";
import { usePathTooltip } from "./Tooltip";
import { selectPaneHeading } from "./ui-selectors";
import "./panes.css";
function isPaneCloseTarget(target: EventTarget | null) {
  return target instanceof Element && !!target.closest(".pane-close");
}
export function PaneWorkspace(_props: {
  children: JSX.Element;
  snapshot?: ChatSnapshot;
  renderChat(props: { snapshot: ChatSnapshot }): JSX.Element;
}) {
  const translationDictionary = useTranslationDictionary();
  const _value = useStore((s) => ({
    tree: s.paneTree,
    panes: s.panes,
    active: s.activePane,
  }));
  const [preview, setPreview] = createSignal<{
    from: PaneNode;
    next: PaneNode;
  }>();
  // Only settled splits belong in the store (its workspace cache writes synchronously).
  const layout = createMemo(() => {
    const value = preview();
    return value && value.from === _value().tree ? value.next : _value().tree;
  });
  const geometry = createMemo(() => {
    const { panes, dividers } = paneGeometry(layout());
    return {
      // Re-inserting a pane's DOM resets its scroll position in Chromium.
      panes: panes
        // Keep every pane ahead of the dividers (reading-order: 0).
        .map((pane, index) => ({
          ...pane,
          readingOrder: index - panes.length,
        }))
        .sort((a, b) => a.id - b.id),
      dividers,
    };
  });
  let workspace: HTMLDivElement | undefined;
  const paneDrag = usePaneDrag(
    () => _value().tree,
    () => workspace,
    dropPane,
  );
  const winbarProps = paneDrag.winbarProps;
  const movable = createMemo(() => geometry().panes.length > 1);
  return (
    <div
      class="pane-workspace"
      ref={(element) => {
        workspace = element;
      }}
      data-dragging={attributeValue(!!paneDrag.dragging)}
    >
      {
        <For
          each={geometry().panes}
          keyed={({ id, bounds, readingOrder }) => id}
        >
          {(_item, _index) => {
            let section: HTMLElement | undefined;
            const select = (event: Event) => {
              if (!isPaneCloseTarget(event.target)) focusPane(_item().id);
            };
            onCleanup(() => {
              section?.removeEventListener("pointerdown", select, true);
              section?.removeEventListener("focus", select, true);
            });
            return (
              <section
                class="pane-view"
                data-pane-id={attributeValue(_item().id)}
                data-active={attributeValue(_value().active === _item().id)}
                aria-label={attributeValue(`Pane ${_item().id}`)}
                ref={(element) => {
                  section = element;
                  element.addEventListener("pointerdown", select, true);
                  element.addEventListener("focus", select, true);
                }}
                style={
                  {
                    ...paneRect(_item().bounds),
                    "--pane-reading-order": _item().readingOrder,
                  } as JSX.CSSProperties
                }
              >
                <PaneWinbar
                  paneId={_item().id}
                  {...winbarProps(_item().id, movable())}
                />
                <PaneContent
                  sessionId={_value().panes[_item().id]?.sessionId}
                  openId={_value().panes[_item().id]?.openId}
                  focused={_value().active === _item().id}
                  snapshot={_props.snapshot}
                  renderChat={_props.renderChat}
                >
                  {_value().active === _item().id ? _props.children : null}
                </PaneContent>
                <div class="pane-actions window-no-drag">
                  <button
                    type="button"
                    class="pane-action pane-new-chat"
                    aria-label={attributeValue(
                      `${translationDictionary()["New chat"]}: Pane ${_item().id}`,
                    )}
                    onClick={() => newChatInPane(_item().id)}
                  >
                    <SquarePen size={14} aria-hidden="true" />
                  </button>
                  {geometry().panes.length > 1 && (
                    <button
                      type="button"
                      class="pane-action pane-close"
                      aria-label={attributeValue(
                        `${translationDictionary().paneClose}: Pane ${_item().id}`,
                      )}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => closePane(_item().id)}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </section>
            );
          }}
        </For>
      }
      {!paneDrag.dragging && (
        <For
          each={geometry().dividers}
          keyed={(divider) => `${divider.path.join(".")}:${divider.index}`}
        >
          {(_item2, _index2) => (
            <ResizeDivider
              divider={_item2()}
              tree={_value().tree}
              onPreview={(next, from) =>
                setPreview({
                  from,
                  next,
                })
              }
              onChange={(paneTree, from) => {
                setPreview(undefined);
                const current = useStore.getState().paneTree;
                if ((!from || from === current) && paneTree !== current)
                  useStore.setState({
                    paneTree,
                  });
              }}
            />
          )}
        </For>
      )}
      <Show when={paneDrag.dragging}>
        {(drag) => (
          <PaneDropOverlay
            tree={_value().tree}
            drag={drag()}
            label={(id) => {
              _value();
              return paneLabel(id);
            }}
          />
        )}
      </Show>
    </div>
  );
}
function paneLabel(id: number) {
  const translationDictionary = getTranslationDictionary();
  const heading = selectPaneHeading(useStore.getState(), id);
  return {
    project:
      (heading.general ? translationDictionary.Chats : heading.project) ?? "",
    title: heading.title ?? translationDictionary["New chat"],
  };
}
const PaneWinbar = function PaneWinbar(
  _props2: {
    paneId: number;
  } & JSX.HTMLAttributes<HTMLElement>,
) {
  const drag = omit(_props2, "paneId");
  const translationDictionary = useTranslationDictionary();
  const heading = useStore((s) => selectPaneHeading(s, _props2.paneId));
  const project = createMemo(() =>
    heading().general ? translationDictionary().Chats : heading().project,
  );
  const title = createMemo(
    () => heading().title ?? translationDictionary()["New chat"],
  );
  const pathTip = usePathTooltip();
  return (
    <header class="pane-winbar" {...drag}>
      {"data-draggable" in drag && <PaneDragGrip />}
      <span
        class="pane-winbar-project"
        aria-description={attributeValue(project())}
        {...pathTip(() => (heading().general ? undefined : heading().path))}
      >
        {project()}
      </span>
      <span class="pane-winbar-separator" aria-hidden="true">
        /
      </span>
      <span
        class="pane-winbar-title"
        aria-description={attributeValue(title())}
      >
        {title()}
      </span>
    </header>
  );
};
const PaneContent = function PaneContent(_props3: {
  sessionId?: string;
  openId?: string;
  focused: boolean;
  snapshot?: ChatSnapshot;
  children: JSX.Element;
  renderChat(props: { snapshot: ChatSnapshot }): JSX.Element;
}) {
  const translationDictionary = useTranslationDictionary();
  const background = useStore((s) =>
    _props3.sessionId ? s.snapshots[_props3.sessionId] : undefined,
  );
  const localDraft = useStore(
    (s) => !!(_props3.openId && s.pendingOpens[_props3.openId]?.draftId),
  );
  const selected = createMemo(() => {
    if (_props3.focused) return _props3.snapshot;
    const snapshot = background();
    return snapshot?.ready !== false ? snapshot : undefined;
  });
  const RenderChat = dynamic(() => _props3.renderChat);
  return (
    <div class="pane-content">
      <Show
        when={!localDraft()}
        fallback={<ChatOpening openId={_props3.openId} />}
      >
        <Show
          when={selected()}
          fallback={
            _props3.focused ? (
              _props3.children
            ) : (
              <p class="muted">{translationDictionary()["Opening chat…"]}</p>
            )
          }
        >
          {(snapshot) => <RenderChat snapshot={snapshot()} />}
        </Show>
      </Show>
    </div>
  );
};
