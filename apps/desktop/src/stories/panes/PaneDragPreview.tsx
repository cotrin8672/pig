/** @jsxImportSource @solidjs/web */

import ArrowUp from "@lucide/solid/icons/arrow-up";
import ChevronDown from "@lucide/solid/icons/chevron-down";
import SquarePen from "@lucide/solid/icons/square-pen";
import X from "@lucide/solid/icons/x";
import {
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
  untrack,
} from "solid-js";
import { ChatTextArea } from "../../mainview/ChatTextArea";
import { attributeValue } from "../../mainview/element-attributes";
import {
  PaneDragGrip,
  PaneDropOverlay,
  paneRect,
  usePaneDrag,
} from "../../mainview/PaneDrag";
import {
  initialPaneTree,
  type PaneLayout,
  paneGeometry,
} from "../../mainview/pane-layout";
import { MessageBubble } from "../../mainview/patterns/MessageBubble";
import { ResizeDivider } from "../../mainview/ResizeDivider";
import "../../mainview/panes.css";
import "./panes.css";
import "./pane-drag.css";

const sessions: Record<
  number,
  { project: string; title: string; prompt: string; response: string }
> = {
  1: {
    project: "piris",
    title: "pane機能のレイアウトを検討",
    prompt: "winbarをつまんでpaneを移動したい。",
    response: "移動後のレイアウトをドラッグ中に重ねて表示します。",
  },
  2: {
    project: "LLEs",
    title: "DualPumpLLEのコードを確認",
    prompt: "計算結果の保存処理を確認して。",
    response:
      "保存処理を確認しました。出力先とファイル名の規則は揃っています。",
  },
  3: {
    project: "piris",
    title: "変更内容のレビュー",
    prompt: "レイアウトが崩れていないかレビューして。",
    response: "通常幅と狭い幅を比較します。",
  },
  4: {
    project: "Chats",
    title: "New chat",
    prompt: "ドラッグで分割方向を変えられる？",
    response: "下端にドロップすると上下分割になります。",
  },
};

/** Story-only: drag a pane's winbar to move it; the overlay shows the layout after drop. */
export function PaneDragPreview(props: { initialLayout?: PaneLayout }) {
  const [tree, setTree] = createSignal(
    untrack(() => initialPaneTree(props.initialLayout ?? "columns")),
  );
  const [active, setActive] = createSignal(1);
  let workspace: HTMLDivElement | undefined;
  onCleanup(() => {
    workspace = undefined;
  });
  const geometry = createMemo(() => paneGeometry(tree()));
  const paneDrag = usePaneDrag(
    tree,
    () => workspace,
    (id, result) => {
      setTree(result);
      setActive(id);
    },
  );

  return (
    <div class="pane-drag-window sidebar-collapsed">
      <main>
        <div class="pane-drag-clip">
          <div
            class="pane-workspace"
            ref={(element) => {
              workspace = element;
            }}
            data-dragging={attributeValue(!!paneDrag.dragging)}
          >
            <For each={geometry().panes} keyed={(pane) => pane.id}>
              {(pane) => {
                let section: HTMLElement | undefined;
                const activate = () => setActive(pane().id);
                onCleanup(() =>
                  section?.removeEventListener("pointerdown", activate, true),
                );
                return (
                  <section
                    class="pane-view"
                    data-pane-id={pane().id}
                    data-active={attributeValue(active() === pane().id)}
                    data-drag-source={attributeValue(
                      paneDrag.dragging?.id === pane().id,
                    )}
                    aria-label={`Pane ${pane().id}`}
                    ref={(element) => {
                      section = element;
                      element.addEventListener("pointerdown", activate, true);
                    }}
                    style={paneRect(pane().bounds)}
                  >
                    <header
                      class="pane-winbar"
                      {...paneDrag.winbarProps(
                        pane().id,
                        geometry().panes.length > 1,
                      )}
                    >
                      <PaneDragGrip />
                      <span class="pane-winbar-project">
                        {sessions[pane().id].project}
                      </span>
                      <span class="pane-winbar-separator" aria-hidden="true">
                        /
                      </span>
                      <span class="pane-winbar-title">
                        {sessions[pane().id].title}
                      </span>
                    </header>
                    <div class="pane-content">
                      <section class="pane-preview-history">
                        <div class="transcript">
                          <div class="message user">
                            <MessageBubble>
                              {sessions[pane().id].prompt}
                            </MessageBubble>
                          </div>
                          <div class="message assistant">
                            <p>{sessions[pane().id].response}</p>
                          </div>
                        </div>
                      </section>
                      <div class="pane-preview-composer">
                        <div class="composer">
                          <ChatTextArea
                            aria-label={`Pane ${pane().id}へのメッセージ（プレビュー）`}
                            placeholder="メッセージを入力…"
                          />
                          <div class="composer-toolbar">
                            <span class="muted pane-preview-model">
                              GPT-6.1 Sol <small>High</small>
                              <ChevronDown size={12} />
                            </span>
                            <button
                              type="button"
                              class="send-button"
                              aria-label="送信（プレビューでは無効）"
                              disabled
                            >
                              <ArrowUp size={18} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div class="pane-actions">
                      <button
                        type="button"
                        class="pane-action"
                        aria-label={`New chat: Pane ${pane().id}`}
                      >
                        <SquarePen size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        class="pane-action"
                        aria-label={`Close: Pane ${pane().id}`}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </section>
                );
              }}
            </For>
            <Show when={!paneDrag.dragging}>
              <For
                each={geometry().dividers}
                keyed={(divider) =>
                  `${divider.path.join(".")}:${divider.index}`
                }
              >
                {(divider) => (
                  <ResizeDivider
                    divider={divider()}
                    tree={tree()}
                    onChange={(nextTree) => setTree(nextTree)}
                  />
                )}
              </For>
            </Show>
            <Show when={paneDrag.dragging}>
              {(dragging) => (
                <PaneDropOverlay
                  tree={tree()}
                  drag={dragging()}
                  label={(id) => sessions[id]}
                />
              )}
            </Show>
          </div>
        </div>
      </main>
    </div>
  );
}
