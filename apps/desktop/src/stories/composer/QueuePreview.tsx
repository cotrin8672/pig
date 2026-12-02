import { createMemo, createSignal } from "solid-js";
import type { SessionUIState } from "../../../../../packages/config/src";
import { ChatTextArea } from "../../mainview/ChatTextArea";
import {
  ComposerTrayScope,
  ComposerTraySlot,
} from "../../mainview/ComposerTray";
import ArrowUp from "@lucide/solid/icons/arrow-up";
import { MessageQueue } from "../../mainview/MessageQueue";
import { SessionPanel } from "../../mainview/SessionPanel";
import { unfoldPastes } from "../../shared/paste";
import type { DraftContent } from "../../shared/runtime-contract";
import "../../mainview/composer.css";
import "./queue.css";
import { Spinner } from "../../mainview/primitives/Spinner";

type Item = { id: string; content: DraftContent };
export type QueueArgs = {
  count: number;
  steering: number;
  sending: boolean;
};
const content = (
  text: string,
  extra: Partial<DraftContent> = {},
): DraftContent => ({ text, pastes: [], images: [], ...extra });
const stackTrace = [
  "TypeError: Cannot read properties of undefined (reading 'farewell')",
  "    at farewell (src/i18n/greeting.ts:18:44)",
  "    at Header (src/components/Header.tsx:9:20)",
  ...Array.from(
    { length: 9 },
    (_, i) => `    at renderWithHooks (react-dom.js:${1200 + i}:18)`,
  ),
].join("\n");
const fixtures: Item[] = [
  {
    id: "q1",
    content: content(
      "あと README の使用例も新しいシグネチャに合わせて直しておいて",
    ),
  },
  {
    id: "q2",
    content: content(
      "ブラウザでこのエラーが出た。fr を選んだ時だけ起きる\n[paste #1 +12 lines]",
      {
        pastes: [
          { id: "p1", marker: "[paste #1 +12 lines]", text: stackTrace },
        ],
        images: [
          {
            id: "i1",
            image: {
              type: "image",
              data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
              mimeType: "image/png",
            },
          },
        ],
      },
    ),
  },
  {
    id: "q3",
    content: content("複数形はとりあえず messages で。", {
      annotations: [
        {
          id: "a1",
          quote: "複数形のキー plural.other の訳がまだありません。",
          comment: "messages で",
        },
      ],
    }),
  },
  { id: "q4", content: content("終わったらコミットもお願い") },
  {
    id: "q5",
    content: content("この仕様書に沿ってるかも確認して", {
      files: [{ id: "f1", name: "i18n-spec.md", path: "/docs/i18n-spec.md" }],
    }),
  },
  { id: "q6", content: content("ありがとう！") },
];

/** Working composer around the shipped queue, not a separate queue implementation. */
const steerFixtures: Item[] = [
  {
    id: "s1",
    content: content(
      "どんだけ時間かけてるの。テストは greeting だけに絞って先に結果を見せて",
    ),
  },
  { id: "s2", content: content("fr のケースも一緒に見て") },
];
/** Session activity whose counters open in the same tray, under the queue. */
const source = {
  label: "preview",
  scope: { kind: "session" as const, id: "preview" },
  freshness: "live" as const,
};
const sessionUI: SessionUIState = {
  generation: "preview",
  commands: [],
  keymaps: [],
  diagnostics: [],
  views: [
    {
      adapterId: "preview",
      revision: 1,
      view: {
        kind: "todo",
        id: "todo",
        title: "Todo",
        source,
        items: [
          {
            id: "t1",
            identity: "native",
            title: "greeting のテストを直す",
            state: "completed",
          },
          {
            id: "t2",
            identity: "native",
            title: "fr の複数形を確認する",
            state: "active",
          },
          {
            id: "t3",
            identity: "native",
            title: "README を更新する",
            state: "pending",
          },
        ],
      },
    },
    {
      adapterId: "pig:native-subagents",
      revision: 1,
      view: {
        kind: "agents",
        id: "subagents",
        title: "Subagents",
        source,
        runs: [
          {
            id: "r1",
            title: "i18n キーの棚卸し",
            state: { phase: "running" },
            startedAt: new Date().toISOString(),
          },
          {
            id: "r2",
            title: "README の使用例を確認",
            state: { phase: "finished", outcome: "success" },
            output: { text: "使用例は新しいシグネチャと一致しています。" },
          },
        ],
      },
    },
  ],
};
const initial = (count: number, steering: number) => ({
  key: `${count}/${steering}`,
  items: fixtures.slice(0, count),
  steering: steerFixtures.slice(0, steering),
});

export function QueuePreview(props: QueueArgs) {
  const defaults = createMemo(() => initial(props.count, props.steering), {
    equals: (previous, next) => previous.key === next.key,
  });
  const [state, setState] = createSignal(() => defaults());
  const [draft, setDraft] = createSignal("");
  let serial = 0;
  const items = createMemo(() => state().items);
  const setItems = (next: Item[], steered?: Item) =>
    setState((current) => ({
      ...current,
      items: next,
      steering: steered ? [...current.steering, steered] : current.steering,
    }));
  const take = (id: string, steer = false) => {
    const current = items();
    if (props.sending && current[0]?.id === id) return;
    const item = current.find((item) => item.id === id);
    setItems(
      current.filter((item) => item.id !== id),
      steer ? item : undefined,
    );
    return item;
  };
  const send = () => {
    const text = draft().trim();
    if (!text) return;
    serial += 1;
    setItems([...items(), { id: `new${serial}`, content: content(text) }]);
    setDraft("");
  };
  return (
    <div class="queue-preview">
      <div class="queue-preview-response">
        <Spinner size={12} />
        テストを実行しています…
        <button
          type="button"
          onClick={() => setState(initial(props.count, props.steering))}
        >
          元に戻す
        </button>
      </div>
      <ComposerTrayScope>
        <MessageQueue
          steering={state().steering}
          items={items().map((item, index) => ({
            ...item,
            locked: props.sending && index === 0,
          }))}
          onEdit={(id) => {
            const item = take(id);
            if (item)
              setDraft(unfoldPastes(item.content.text, item.content.pastes));
          }}
          onDelete={(id) => void take(id)}
          onMove={(ids) => {
            const current = items();
            setItems(
              ids.flatMap((id) => current.filter((item) => item.id === id)),
            );
          }}
          onSteer={(id) => void take(id, true)}
        />
        <ComposerTraySlot />
        <div class="composer">
          <ChatTextArea
            aria-label="メッセージ"
            value={draft()}
            placeholder="次のメッセージ（送ると応答後に届きます）"
            onInput={(event) => setDraft(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey) return;
              if (event.isComposing || event.keyCode === 229) return;
              event.preventDefault();
              send();
            }}
          />
          <div class="composer-toolbar">
            <div class="composer-session">
              <SessionPanel
                state={sessionUI}
                onAction={async () => {}}
                onReload={async () => {}}
              />
            </div>
            <div class="send-controls">
              <button
                type="button"
                class="send-button"
                aria-label="キューに追加"
                disabled={!draft().trim()}
                onClick={send}
              >
                <ArrowUp size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </ComposerTrayScope>
    </div>
  );
}
