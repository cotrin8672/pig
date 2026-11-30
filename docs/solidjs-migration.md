# Solid 2 UI

デスクトップ画面、共通部品、組み込みChatRenderer、ユーザーrendererのcompiler、
Storybookのpreview、サンプル、描画fixtureをSolid 2のネイティブJSXへ置き換えた。
React互換root・hook facade・VDOM bridgeは使わない。

## 既存ライブラリの利用

- Lucide描画は `@lucide/solid@1.84.0`、ブランドSVGは `@lobehub/icons-static-svg@1.106.0` を使う。
  Lucideの旧図形データを維持し、全アイコン・ブランドSVGの形状／色／サイズを検査する。
- Storybookは10系の `storybook-solidjs-vite@10.7.4`、Viteは公式Solid 2プラグインを使う。
  自前のStorybook renderer・型とVite変換pluginは持たない。Bunとユーザーrendererのコンパイルは
  同じネイティブcompilerを使う。公開ライブラリへの小さな修正は `patches/` に固定し、回帰テストを残す。
- `solid-markdown@2.1.1`、`markstream-solid@2.0.33`、`@fluxdown/solid@0.2.3`、
  `streamdown-solid@0.0.3` の公開版はSolid 1向け。対応していると見なして導入しない。
  Markdownは既存のunified／remark／rehypeを使い、Solidへの描画と選択保持だけを担う。
- `virtua@0.56.0` とSolid PrimitivesのSolid 2対応版も確認した。仮想化は既存TanStack coreの
  選択pin・履歴prepend・行計測の契約を維持し、異なるAPIへの置換で処理を増やさない。
  数行のDOM購読を隠すためだけの新しい依存は追加しない。

## 移行差分の冗長化

`f4507ad` 時点の本番差分は `1abdfd5` 比で7,741行増だった。同じBabel printerに
旧・新ソースを通すと差は3,480行で、4,261行分の差には展開・折り返しが寄与していた。
これは書式の影響を測る比較であり、4,261行の処理が不要だという意味ではない。

追加整理では本番TS/JSを1,518行、標準API・共通処理への統合でさらに353行削減し、
残差は5,870行増になった。同printerでの差は2,952行、元の行数との差は2,918行。残差を一括して
「Solidに必要な実装」とは扱わない。

- 元のレイアウトを復元した73ファイル・1,043行は、変更前後のASTとコメントの一致を検査した。
  実ロジックの削除とは別集計にし、行幅変更・機能削除・ファイル移動で数字を減らさない。
- identity用の一覧・オブジェクト、namespaceだけのmemo、単一依存配列、私有refオブジェクト、
  静的resourceのmemo/effect、状態を書き戻すeffectを除去する。
- 候補を仮想scrollごとに全件Map化する処理と、snapshot metadata変更での履歴再走査を止め、
  チャット行の正本を1個のMapにする。同期的な二重送信防止・非同期応答のowner検証は残す。
- HTML変換・木の走査・void要素一覧・仮想化の型は既存ライブラリへ委譲し、Text描画は共通化した。
  未使用のpreview購読・DefaultRendererのContext中継・identity key callback・不要index引数も撤去した。
- Streamdown 2.8.1の公開exportはrootとCSSのみで、rootはReactに依存する。
  純粋splitterの深い非公開importやSolid 1 wrapperで代替せず、必要な純粋処理とlicenseを保持する。

- 状態はZustandのvanilla APIを購読し、Solidのaccessorで読む。
- カスタムrendererもアプリと同じSolidのclient runtimeを使う。React renderer ABIはサポートしない。
- Markdownは既存のremark/rehype/KaTeX処理からHASTを受け取り、ネイティブDOMとして描画する。
- Reactのコード・依存は本番、テスト、Storybook、サンプルから撤去した。
  vanilla/headlessライブラリの不要なoptional React peerもworkspaceのoverrideで除外する。
- 旧版の比較用出力は `apps/desktop/src/mainview/fixtures/` に固定データとして保存した。
  元の実装はGitの `5954d5fe5594fc7c1d1d87c4537f29d1cf2fbcb0` から参照できる。

## 移行の受け入れ条件

見た目・配置・操作結果・アクセシビリティと、入力・IME・下書き・選択・読書位置を維持する。
属性順、同値なHTML表記、Reactの再描画回数、内部の更新順は一致条件にしない。
Nativeのpointerenter等はそのまま使い、テストでもReactのイベント変換を前提にしない。
開閉中の挙動と、開閉完了後の状態は分けて検査する。

型チェック、Lint、単体テスト、本番frontend build、実配置のrenderer runtime assets、
Storybook build/previewとブラウザUIを確認する。リモート更新の統合後にもUI全56ファイル・94件を一括実行した。
実ブラウザ入力のfixtureは、emulated viewportだけでなくprivate host windowの寸法も揃える。

## 性能

詳細な旧版・新版の性能比較と最適化は移行後の別作業とする。
Solidへの置き換えだけで高速化・同等性能が確認できたとは扱わない。
既存の調査文書にあるReact時代の数値は履歴であり、現行UIの測定値ではない。
