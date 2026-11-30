import type {
  ChatRenderData,
  ChatRendererComponent,
  ChatRenderKind,
} from "@pig/chat-renderers";
import { Dynamic } from "@solidjs/web";
import { createMemo, Errored, For, useContext } from "solid-js";
import {
  isBuiltinChatRenderer,
  rendererSnapshot,
  reportRendererError,
  selectChatRenderer,
  subscribeRenderers,
} from "./chat-renderer-registry";
import { createExternal } from "./external-state";
import { SavedOutputContext } from "./HighlightedCode";
import { SyntaxRangesContext } from "./SyntaxText";

const NoDefault = () => null;

export function ChatContent<K extends ChatRenderKind>(props: {
  kind: K;
  data: ChatRenderData[K];
  builtin: ChatRendererComponent<K>;
  contentKey?: string;
}) {
  const snapshot = createExternal(subscribeRenderers, rendererSnapshot);
  const ranges = useContext(SyntaxRangesContext);
  const selection = createMemo(() => {
    const renderer = selectChatRenderer(props.kind, props.data, snapshot());
    return renderer
      ? [
          {
            renderer,
            key: `${snapshot().generation}:${renderer.id}:${props.contentKey ?? ""}`,
          },
        ]
      : [];
  });
  const Builtin = () => (
    <Dynamic
      component={props.builtin}
      data={props.data}
      DefaultRenderer={NoDefault}
    />
  );
  return (
    <For each={selection()} keyed={(entry) => entry.key} fallback={<Builtin />}>
      {(entry) => (
        <SyntaxRangesContext
          value={() => ranges() && isBuiltinChatRenderer(entry().renderer)}
        >
          <SavedOutputContext value={() => false}>
            <Errored
              fallback={(error) => {
                reportRendererError(
                  entry().renderer.id,
                  error(),
                  snapshot().generation,
                );
                return <Builtin />;
              }}
            >
              <Dynamic
                component={entry().renderer.component}
                data={props.data}
                DefaultRenderer={Builtin}
              />
            </Errored>
          </SavedOutputContext>
        </SyntaxRangesContext>
      )}
    </For>
  );
}
