# Solid 2 UI

デスクトップ画面、共通部品、組み込みChatRenderer、ユーザーrendererのcompiler、
Storybookのpreview、サンプル、描画fixtureをSolid 2のネイティブJSXへ置き換えた。
React互換root・hook facade・VDOM bridgeは使わない。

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
