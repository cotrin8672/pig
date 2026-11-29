/** @jsxImportSource @solidjs/web */

import type { Meta } from "@pig/storybook-solid";
import { For } from "solid-js";
import { Composer } from "../../mainview/Composer";
import { drafts, emptyContent } from "../../mainview/draft-store";
import { attributeValue } from "../../mainview/element-attributes";
import { useStore } from "../../mainview/store";
import { TooltipLayer } from "../../mainview/Tooltip";
import { setQueuedPreview } from "../browser-rpc";
import { installPreview, previewDefaults } from "../current-ui/fixtures";
import { PreviewTheme } from "../current-ui/Previews";
import "../../mainview/panes.css";
const labels = [
  "空入力・送信不可",
  "入力済み・送信可能",
  "応答中",
  "キューあり",
  "非アクティブPane",
  "未送信の引用が多数",
  "ファイル添付",
];
const inactive = 4;
const quoted = 5;
const attached = 6;
const sessionId = (i: number) => `preview-composer-${i}`;
export default {
  id: "domain-composer-ui",
  title: "Design System/Domain/Composer",
  parameters: {
    gallery: true,
  },
  beforeEach: () => {
    const cleanup = installPreview(previewDefaults);
    const state = useStore.getState();
    const base = state.snapshots[state.active ?? ""];
    if (!base) {
      cleanup();
      throw new Error("Composer preview has no active chat.");
    }
    const snapshots = labels.map((_, i) => ({
      ...base,
      info: {
        ...base.info,
        id: sessionId(i),
      },
      address: {
        ...base.address,
        sessionId: sessionId(i),
      },
      transcript: {
        ...base.transcript,
        running: i >= 2 && i !== quoted && i !== attached,
      },
    }));
    useStore.setState({
      snapshots: Object.fromEntries(snapshots.map((s) => [s.info.id, s])),
      active: sessionId(0),
    });
    drafts.receive(
      {
        ...base.address,
        sessionId: sessionId(1),
      },
      {
        revision: 1,
        text: "この変更を確認して",
        images: [],
        pastes: [],
      },
    );
    drafts.receive(snapshots[quoted].address, {
      ...emptyContent(),
      revision: 1,
      text: "引用した箇所について説明して",
      annotations: Array.from(
        {
          length: 12,
        },
        (_, i) => ({
          id: `preview-quote-${i}`,
          quote: `${i + 1}. ${i % 2 ? "変更前と変更後で、この条件が同じになる理由を確認します。" : "テスト結果を確認"}`,
          comment: "この箇所をもう少し詳しく教えてください。",
        }),
      ),
    });
    drafts.receive(snapshots[attached].address, {
      ...emptyContent(),
      revision: 1,
      files: [
        "slides.pptx",
        "report.docx",
        "document.pdf",
        "budget.xlsx",
        "logs.zip",
        "voice.wav",
        "clip.mp4",
        "data.csv",
        "リリース手順と動作確認チェックリスト.md",
        "main.ts",
        "LICENSE",
      ].map((name, i) => ({
        id: `preview-file-${i}`,
        name,
        path: `C:/preview/${name}`,
      })),
    });
    setQueuedPreview({
      key: {
        ...base.address,
        sessionId: sessionId(3),
        requestId: "preview-followup",
      },
      version: 1,
      state: "sending",
      stage: "queued",
      delivery: "followUp",
      content: {
        ...emptyContent(),
        text: "次にテスト結果を確認して",
      },
    });
    return () => {
      setQueuedPreview();
      for (const s of snapshots) drafts.discard(s.address, true);
      cleanup();
    };
  },
} satisfies Meta;
export const Default = {
  name: "Composer",
  render: () => (
    <PreviewTheme args={previewDefaults}>
      <TooltipLayer>
        {
          <For each={labels} keyed={(label) => label}>
            {(_item, _index) => (
              <section
                class={`current-ui-composer-story-state${_index() === inactive ? " pane-view" : ""}`}
                data-active={attributeValue(
                  _index() === inactive ? false : undefined,
                )}
                aria-label={attributeValue(_item())}
              >
                <h3>{_item()}</h3>
                <Composer
                  snapshot={useStore.getState().snapshots[sessionId(_index())]}
                />
              </section>
            )}
          </For>
        }
      </TooltipLayer>
    </PreviewTheme>
  ),
};
