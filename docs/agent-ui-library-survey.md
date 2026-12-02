# エージェントUIのどこを外部に任せられるか

対象は `apps/desktop`（Solid 2.0.4、Pi SDK 1.6.1、Shiki 4.6.0）。目的は製品の仕様変更ではなく、同じ挙動を維持したまま、パーサー・プロトコル等の保守を減らすこと。以前の[公開配布物・ブラウザーでの移行調査](solid-library-alternatives.md)を補う。

## 調査の範囲と証拠

- npm registryの検索語 `streamdown`、`solid streaming markdown`、`streaming markdown parser llm`、`incremental markdown blocks parser`、`agent chat web components tool renderer`（各上位60件）に、公式文書・既存調査・フレームワーク別製品のcore/subpathを加えた。テーマ・言語別プラグイン・同じ実装の再配布を独立エンジンとして数えていない。npm全体の網羅や全候補の動作保証ではない。
- バージョン・peer・exportsは調査時の[公開registry](https://registry.npmjs.org/)の値。`/latest` とリポジトリの開発版は区別した。Solid 1をpeerに持つパッケージでも、UIをimportしない公開coreは別に評価した。
- **実行**は一時ディレクトリ・Bunによる公開パッケージのimport、下記の入力試験まで。**静的評価**は型・配布物・一次文書・pig側の呼び出し箇所の照合。リポジトリの依存・ロックファイルは変えていない。

## Markdown：置換する層を分ける

`MessageContent.tsx` の回答表示では、滑らかなテキスト配信は `smooth-stream-text`、未完記法の補正は `remend`、字句分解は `marked`、構文解析と数式は unified／remark／rehype／KaTeX に**既に委譲済み**。残る主な保守対象は `answer-blocks.ts`（旧Streamdown由来のブロック境界）、`answer-markdown-engine.ts`・`answer-presentation.ts`（pigの表示契約）、`NativeMarkdownTree.tsx`（更新中のTextノード保持）、Worker制御。通常Markdownのキャッシュ `markdown-processing.ts` と回答ブロックの経路は同じではない。

| 候補／公開入口 | 任せられること | 判断 |
|---|---|---|
| [Vercel Streamdown](https://github.com/vercel/streamdown) `2.8.1`、[remend](https://www.npmjs.com/package/remend) `1.5.1` | 元と同じブロック分割、未完記法の修復 | 最も互換性を取りやすい上流。本体の公開入口はrootとCSS、rootはReact依存。`@streamdown/core` はregistryで404。**上流がReact不要のsplitterを公開すれば、今のコピーを消す第一候補**。private distを直importして保守を移したことにはしない。remendは導入済み。 |
| [Incremark core](https://www.npmjs.com/package/@incremark/core) `1.0.2` | メッセージ単位の増分解析、MDAST、ブロックID・原文位置、GFM・数式 | **現時点の比較第一候補**。DOMを置換せず分割だけ試せる。`@incremark/solid@1.0.2` はSolid `^1.9.0` だがcoreは不要。原文位置から旧ブロック列を再現するだけでは113件差（下記）。 |
| [StreamMD](https://github.com/jvoltci/stream-md) `stream-md@0.2.0/core` | 累積本文を `push`、確定ブロックの再利用、途中訂正のリセット | rootのReact peerだけ見て除外すべきでない。**coreを実行**できた。末尾の未完行を別に受ける独自AST。原文・remark拡張・IDを保つ変換コストをIncremarkと比較する第二候補。 |
| [Fluxdown core](https://www.npmjs.com/package/@fluxdown/core) `0.13.1` | `TextChunker`、`BlockCompiler`、remark/rehype、HASTまで分業可能 | root import成功。`TextChunker` の入力は生のstringではなく `stative` のclosureで、coreはRxJSにも依存。Worker内で使って現行処理をまとめて消せる場合に比較。分割だけなら別の状態管理層を抱える。 |
| [Markstream](https://markstream.simonhe.me/frameworks/solid) | `stream-markdown-parser@1.2.32` が構文木、`markstream-core@2.0.33` が平滑化等 | 両rootをimport確認。`markstream-core` 自体を増分Markdownパーサーと数えない。parserは `getMarkdown`＋`parseMarkdownToStructure`、独自nodeからHAST等への変換が必要。`markstream-solid@2.0.33` はSolid `^1.9.0`。 |
| [brookmd](https://github.com/siinghd/brookmd) `0.30.2` | Rust/WASM、Worker、DOM・custom element・worker-coreの別入口 | `brookmd/worker-core` のexportを実import。Solid用UIとは別に候補になる。TauriのWASM/Worker配布、独自部品と選択を維持してWorkerキューまで消せるかは未検証。 |
| [streaming-markdown](https://github.com/thetarnav/streaming-markdown) `0.2.15`、[NLUX Markdown](https://www.npmjs.com/package/@nlux/markdown) `2.17.1` | チャンク→イベント／専用コンテナのDOM。Solidに依存しない | 「静的なHTML文字列で毎回置換するしかない」わけではない。一方、標準DOM rendererに渡した子をSolidにも所有させられない。独自リンク・コード・図・注釈を別rendererでもう一度作るなら、削減額を上回る。NLUXのライセンスはMPL-2.0。 |
| [Lezer Markdown](https://github.com/lezer-parser/markdown) `1.8.3`、[micromark](https://github.com/micromark/micromark) | Lezerは編集前後の木を部分再利用可。micromarkはCommonMarkの構文基盤 | Lezerはエディタ的な途中訂正に強いがMDAST/HASTや数式UIを返さない。micromarkのstream APIは「確定した表示ブロックと生きたDOM」を提供しない。既存unifiedを捨てる理由にはならない。 |
| [Rigel Solid Markdown](https://www.npmjs.com/package/@rigelbuild/solid-markdown) `3.0.0-rc.0` | Solid 2でHAST node＋custom components＋remark/rehype | **通常Markdownの**候補。回答の増分分割を代替しない。旧調査でreconcile後のclone・再描画を確認済み。SSRでHTMLが合うだけではRange保持の証明にならない。 |
| Solidポート群 | Solid UIまで委譲 | 前回の13候補にある `solid-streamdown`、`streamdown-solid`、`@blankeos/solid-streamdown`、`@conciv/solid-streamdown`、`@fluxdown/solid` に加え、別名の [`streamdown-solidjs@2.1.0`](https://www.npmjs.com/package/streamdown-solidjs) と [`solid-streaming-markdown@0.0.1`](https://www.npmjs.com/package/solid-streaming-markdown) も確認。後二者のpeerも `^1.9.12`／`^1.6.0`。単に名前がSolid、またはパッケージが2.xというだけでは現行runtimeで使えない。 |
| その他のUIと部品 | `solid-marked`、`solid-markdown-wasm`、`hast-util-to-jsx-runtime`＋`@solidjs/h`、StreamdownのVue/Svelte移植、`gen-streamdown`、`@uicast/streamdown`、`@octanejs/streamdown`、`@llm-ui/markdown` | 前3系統は[旧調査](solid-library-alternatives.md)でbuiltins・HTML置換・DOM再利用の制約を区別。後半は別runtimeまたはReact UI。`streamdown-svelte/utils` も実importしたが、公開されたのはURL等のutilityでsplitterではなかった。 |

### 挙動の実測：増分解析できるかと、旧挙動を維持できるかは別

1. **Incremark**：`mainview/fixtures/answer-blocks-reference.json` の `blocks` 全487入力。入力ごとに `{gfm:true, math:true}` の新規parserを作り、CRLF/CRをLFに正規化して1文字ずつ `append`。`getCompletedBlocks()`＋最後の `pending` の開始位置から次のブロック開始まで（末尾は本文末）を切り出し、旧版で保存した文字列配列と比較。**374一致／113不一致、例外0**。例：`"# Heading\n\n- "` の末尾は素朴な切り出しで `"- "`、旧版の期待値は `"-\n"`。これはこの薄い変換の互換性試験で、113件の描画バグ、性能比較、あるいはIncremarkで再現不可能という意味ではない。
2. **StreamMD**：同じparserに `"# Old\n\nA"`、`"# Old\n\nAnswer\n"`、`"# New\n\nEdited\n"` を順に `push`。1→2で見出しIDを保持し、初回の未完行 `A` は `getIncompleteLine()` に出た。全文訂正後に `New` と `Edited` へ更新。これは入力形式と再利用の確認のみで、487件の同等性は未測定。
3. **Shiki Stream**：`@shikijs/stream@4.6.0` のrootを現行ShikiのTypeScript/Nordと組み合わせ、`const text = "日`、`本語";\r`、`\n\n`、`// end` を順に `enqueue`。`recall` 個を取り消してstable/unstableを適用すると日本語と途中の着色訂正を保持したが、トークン本文を連結するとCRLFがLFになった。**原文をコピー元にすること、UTF-16位置と改行を対応させることは残る**。`/solid` を使う必要はない。

Incremarkの113差のうち、**109入力はブロック数が異なり、4入力は同数で内容が異なる**。例えば途中の数式 `$$\nx^2\n\n+` は旧期待値で1ブロック、試験したcoreは `$$\nx^2\n\n` と `+` の2ブロック。487は独立した会話数ではなく途中入力を含むケース数である。

再現用の比較本体（プロジェクト外で `@incremark/core@1.0.2` を導入し、`PIG_REF` に上記fixtureの絶対パスを指定してBunで実行）：

```js
import { createIncremarkParser } from "@incremark/core";
const { blocks } = await Bun.file(process.env.PIG_REF).json();
const counts = { same: 0, differentCount: 0, differentText: 0 };
for (const [source, expected] of Object.entries(blocks)) {
  const parser = createIncremarkParser({ gfm: true, math: true });
  const text = source.replace(/\r\n?/g, "\n");
  let last;
  for (const ch of text) last = parser.append(ch);
  const rows = [...parser.getCompletedBlocks(), ...(last?.pending ?? [])];
  const actual = rows.map((b, i) =>
    text.slice(b.startOffset, rows[i + 1]?.startOffset ?? text.length));
  if (actual.length !== expected.length) counts.differentCount++;
  else if (JSON.stringify(actual) !== JSON.stringify(expected)) counts.differentText++;
  else counts.same++;
}
console.log(counts);
```

## Markdown以外：自前コードと移譲先の対応

| 優先 | 現在所有している部分 | 移譲先と削減できる責務 | 残すもの／止める条件 |
|---|---|---|---|
| 1 | `mainview/syntax-engine.ts` の完結行・文法状態のcheckpoint | [Shiki Stream](https://shiki.style/packages/stream)。既に使うShikiと同じ4.6.0の公式コアで、追記時の文法状態・末尾トークンの取り消しを委譲できる | 全文訂正、複数回答の交互更新、CRLF、Range、保存済みTSのネイティブ経路、サイズ制限はpig側。変換が現行checkpointより大きければ不採用。 |
| 2 | `mainview/InteractiveWidgetFrame.tsx` の `ui/initialize`、入力／結果通知 | [MCP Apps公式AppBridge](https://github.com/modelcontextprotocol/ext-apps) `@modelcontextprotocol/ext-apps@2.0.4`。プロトコル更新追従を公式側に戻す候補 | `<iframe>` を丸ごと委譲しない。送信元・origin照合、タイムアウト、`_meta` 非転送、権限を増やさないこと、履歴では保存済み静的プレビューだけを出すことを確認。公式採用でツール再実行が可能になるなら不可。 |
| 3 | `mainview/ToolBlock.tsx`、`HighlightedCode.tsx` のdiff表示 | Pi SDK 1.6.1の `EditToolDetails.patch` は標準unified diff。[jsdiff `parsePatch`](https://github.com/kpdecker/jsdiff) にhunk・行範囲の解釈を任せる候補。[Pierre Diffs](https://diffs.com/docs) はdiffビュー全体が必要な場合の別案 | `details.diff` は番号付き表示用、`shared/apply-patch.ts` は `*** Move to`・未完入力を含む別文法。標準parserを3形式に共用しない。保存／転送後も `patch` が届く割合と旧履歴fallbackを調べ、行数を数えるだけなら追加依存不要。 |
| 4 | `shared/grep-output.ts`、`shared/tool-view.ts` の文字列からの逆算 | 生成元SDKにgrepのファイル・行・文脈とshell終了コードを構造化して返してもらう。**npmを追加するより、上流データ契約に移すほうが消せる処理** | 通常の `GrepToolDetails` は行配列を提供しない。プログラム用のbash戻り値と通常ツールのdetailsは別。旧履歴と未知の拡張結果のfallbackは必要。 |
| 5 | `bun/terminal-ui.ts` の既定キー複製 | Piの既定キー／factoryの上流公開があれば複製を削除。TUI専用拡張はSDKのTUI rendererを候補にできる | 対話端末は既にxterm＋Pi TUI。チャット内出力は選択できる本文でありPTYではない。ライブラリの私有パスを追う移行は保守減にならない。 |
| 保留 | `mainview/render-worker-queue.ts` のWorker仲介 | [Comlink](https://github.com/GoogleChromeLabs/comlink)は呼び出し／転送の形式、[workerpool](https://github.com/josdejong/workerpool)は実行プールを委譲できる | pigの優先ジョブ・キャンセル後の結果棄却・転送後の巨大入力解放・クラッシュ復旧は別。RPCラッパー追加だけなら削減なし。PiscinaはNode向けでWebView Workerの候補ではない。 |
| 保留 | `shared/fuzzy.ts` と `bun/search-index.ts` | 候補のスコア計算ならmatch-sorter系。全文検索の基盤はすでにSQLite | スコアとUTF-16の強調位置、複数語の一致、SQLiteのJSONL増分索引・再開位置は別責務。検索ライブラリを入れるだけで後者は消えない。 |

### 「エージェントUI一式」を使う案

- [Pi Web UI](https://www.npmjs.com/package/@earendil-works/pi-web-ui) `0.75.3`：最も近いドメイン。ツール別rendererの参照実装として有力。Lit／mini-litとpigのPi 1.6.1＋Solid拡張rendererの互換性は保証されない。丸ごと入れると添付・文書プレビュー等の依存も抱える。
- [TanStack AI Solid](https://tanstack.com/ai/latest) `1.3.0` と [`@ai-sdk/solid`](https://www.npmjs.com/package/@ai-sdk/solid) `1.2.13` はチャット状態・配信を任せる製品だがpeerはSolid 1。`useChat` のメッセージ配列は、Piの分岐・履歴revision・部分読み出し・受領照合付き送信・複数Paneを自動では表さない。
- [assistant-ui](https://www.assistant-ui.com/docs/tools/tool-ui)、[AI Elements](https://elements.ai-sdk.dev/)、[`@json-render/solid`](https://www.npmjs.com/package/@json-render/solid)：ツールカード／宣言的UI向け。前二者はReact、後者の `0.23.2` はSolid `^1.9.0`。既存の未知ツール・ユーザー定義rendererを全て変換するなら、委譲ではなく二重実装。
- [kitn UI](https://github.com/kitn-ai/ui) `0.37.0`：Web Components入口があり、React/Solidのpeerだけで除外しない候補。ただしShadow DOM境界をまたぐテキスト選択・注釈、テーマ、Pane切替を実証するまでは本文rendererの代替とはしない。
- [AG-UI](https://docs.ag-ui.com/) と [ACP](https://agentclientprotocol.com/) は外部エージェントとの通信規約。Pi以外を接続するなら価値があるが、UIの分割・キャッシュ・DOM所有を代替するものではない。PiのRPCモードも拡張ターミナルやエディタの能力が同一ではない。

## 採用判断

**導入状況（調査後）**：上表の① Shiki Streamのコアと② MCP AppsのAppBridgeを導入。
`syntax-engine.ts` は確定行を公式tokenizerへ渡し、未確定行の修正で既読行の配列を作り直さない。
CRLF・文字位置・ANSIは原文基準のまま。`InteractiveWidgetFrame.tsx` はMCPウィジェットを開いた時のみ
`widget-app-bridge.ts` を読み込む。受信元window・originの検証と許可メソッドの制限はpig側に残した。
Markdownパーサーと③以降は導入していない。

1. **Markdownの次の比較はIncremarkとStreamMDのcoreを同一Worker・同一DOM rendererに挿し、分割器だけを比較する。** 上記113差を未完行の表記差と、脚注／参照定義等の再分割が必要な差に切り分ける。完全一致しない中間表現でも、最終DOM・編集中DOM・操作が同じなら採用余地あり。
2. Markdown以外はShiki StreamとAppBridgeを**独立に**比較。旧版と同じ入力で、不要になる実装・新規adapter・残るfallbackを差し引く。新しい状態管理／ランタイムを導入して維持箇所が増えるなら見送る。
3. 合格条件：長文の小刻み追記・全文訂正・同時2ペイン・仮想化からの再訪で、本文／コピー、選択中Rangeと引用元、スクロール、数式・Mermaid・コード・UNCリンクが維持されること。Workerの重複要求数、転送量、最大長タスク、ピークメモリを現行と比較する。失敗時・旧履歴・オフラインを除外しない。これらのWebView実測と本番バンドルサイズ比較は今回未実施。
