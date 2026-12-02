# SolidJS版ライブラリ調査

調査日：2026-11-30（UTC）。

## 追記：無改造公開版での実ブラウザー確認

最新の合意は**新規fork・patchなし**。Markdown更新時のSelection/Range保持は一旦対象外とし、
それ以外のUXは推測ではなく公開版で確認した。Solid 1版を移植する案と、今回追加した2本のpatchは撤去した。
従来からのLucide／Storybook／SDK patchは変更していない。

| 対象 | 実測結果 |
|---|---|
| Rigel `3.0.0-rc.0`の静的リンク | **合格**。リンク内code・強調内codeは元の外部URLへ1回だけ。単独のパスはExplorerへ1回だけ。HTMLは元のproject付きで開き、危険URLはRPCなし |
| リンク内codeの判定 | 公開rehype APIでHASTへ祖先リンク情報を付け、アプリ固有の自動ファイルリンク判定が参照。vendor改変・新rendererは不要 |
| virtua `0.56.0`の単純prepend | **合格、読書位置のずれ0px** |
| virtuaのprepend＋末尾240px成長 | **不合格**。prepend分に加えて240pxスクロールし、読書中の行が画面外へ出てunmount |
| virtuaの中間1行挿入 | **不合格、読書位置が32pxずれた** |
| virtuaのprepend直後のtrusted wheel＋上方resize | **今回の条件では合格、resize後の余分なずれ0px**。以前の懸念を確認済みの不具合とは扱わない |
| solid-floating-ui `2.0.0`の非同期競合 | **不合格**。制御した非同期middlewareで完了順を逆転させると、reference交代時は295→95、同referenceでは595→345へ巻き戻った。production/development両方で再現 |
| solid-floating-uiのclose後 | close後に進行中要求が座標を更新。再表示したとは確認しておらず、`isPositioned`はfalseのまま |

virtuaの結果はstock `Virtualizer`、公開`shift`、可変高実測を使った単独probe。
Floating UIの結果は完了順を意図的に逆転させたrace probeであり、すべての通常ホバーで発生するという意味ではない。
両候補はそのまま差し替えると既存保証を満たさず、今回は採用しない。
既存のTanStack core／公式`@floating-ui/dom`の利用と、既存の位置・競合保護を維持する。

**Markdown移行全体はまだ未完了**。上記の静的操作は通ったが、RigelのNode SSRには
rootのliteral HTML／文字参照が二重escapeになる不一致が残る。固定参照は変更していない。

実行ログ：`%TEMP%/pig-solid-public-{links,virtua,floating}-probe.log`。
リンク操作は`mainview/native-libraries-ui.test.ts`にも回帰検査を追加した。

## 追加調査：仮想化・位置決めの別候補

元の49候補とは別に、公開registryと配布実装を追加確認した。
**別候補は存在する。virtua／solid-floating-uiの検証だけで代替全体を否定してはいけない。**

| 公開版 | 確認結果 |
|---|---|
| `solid-popper@1.0.0`＋`@popperjs/core@2.11.8` | **別のSolid 2 binding**。公開コードは新2引数effectとcleanup return。実ブラウザーでdevelopment／production両方を確認し、参照交替・同一参照の更新併合・close後の旧update・flip・画面端のshiftが通過 |
| `@solid-primitives/virtual@1.1.0` | 別のSolid 2仮想化。可変高実測はあるが、公開APIには安定key指定・prepend自動anchor・非連続の選択行pinがない。従来の読書位置／選択保持をそのまま委譲できるわけではない |
| `@zag-js/virtualizer@2.0.0-next.4` | **FW非依存の別エンジン、next版**。`indexToKey`／`keyToIndex`、`preserveScrollAnchor`、`rangeExtractor`、size変更補正の公開APIがあり、読書位置と選択行保持の要件に近い。ただしSolid完成adapterではなく、既存TanStack coreと同様にlifetime／購読連携は要る。ブラウザー同等性は未確認 |
| `@kobalte/core@2.0.0`の`/popper` | 正式Solid 2版だが、配布コードには旧非同期結果を棄却するguardがない。strategyはabsolute、座標適用はtransform方式。既存fixed／left-top glideの薄い置換ではない。今回は静的調査 |
| `@corvu-next/utils@0.1.4`／`0.1.5`の`/create/floating` | 座標primitiveは公開されているが、古い結果の棄却guardなし。referenceの公開型はHTMLElement限定。beta peerのため不適合と決めつけず、実装は新effectを確認したが2.0.4実行は未確認 |
| `@zag-js/popper@2.0.0-next.4` | VirtualElement／fixed／middleware結果を扱うFW非依存APIあり。ただし配布コードのcleanupは進行中計算の結果を無効化しない。今回は静的調査 |
| `@ark-ui/solid@6.0.0-next.0` | Virtualizer自体は公開されているが、JSX入口にも旧`createComputed`／`onMount`／`solid-js/web`が残る。nextという名前だけでSolid 2候補に数えない |
| `@virtual-content/solid@0.1.0` | keyed anchorを持つ別エンジンのSolid adapterだが、公開入口は旧`solid-js/h`／`createComputed`をimport |
| `@itskhaled/solid-virtual-container@0.2.4`、`@rocicorp/zero-virtual@0.7.0/solid` | 追加のSolid adapter候補。Solid 1公開実装の確認対象であり、完成Solid 2版としては数えない |
| `@solid-primitives/floating` | ドキュメントはあるが、今回のnpm registry照会は404。公開済み・導入可能なpackageとして推薦しない |

### solid-popperの確認範囲と制約

- stock版を一時projectへ隔離インストールした。アプリ依存・vendor patchは追加していない。
- 参照交替後のxは**295のまま**、同一参照への同一tick更新はPromiseが併合され**最新595**。
  close後にinstanceや配置styleが復活せず、flipはtop、左端shiftはpadding **8px**となった。
- これはPopperの**同期配置＋更新併合／instance破棄**の検証。Floating UIに挿入した非同期middlewareを同じまま移植した試験ではない。
- **公開bindingのtarget型はHTMLElement限定**。Popper本体はVirtualElementを扱えるが、
  `solid-popper`の公開型からはRange／point／SVGをそのまま渡せない。
  通常HTML要素のTooltip候補にはなるが、Annotation／Donutの完全置換まで合格とはしていない。
- ログ：`%TEMP%/pig-solid-other-ui-popper-probe-2.log`。
  追加tarball・metadata：`%TEMP%/pig-solid-more-ui-alternatives/manifest.json`。

### 追加実測：Zag仮想化と、solid-popperの注釈・円グラフ

**Zag `@zag-js/virtualizer@2.0.0-next.4`（無改造）**：virtuaと同じ条件で、読書位置のずれは全条件0px。

| 条件 | 結果 |
|---|---|
| 単純prepend 50行 | 0px |
| prepend＋末尾240px成長 | 0px。virtuaで発生した画面外への移動なし |
| 途中への1行挿入 | 0px。virtuaは32px |
| ホイール直後に上の行が伸びる | 0px。ホイールの慣性移動が終わった位置と一致 |
| ホイールが落ち着いてから上の行が伸びる | 0px |

ただし、Solidとの接続側で次の4点が必要だった。

1. `getVirtualItems()`が同じ配列を返すため、更新ごとに複製してSolidへ渡す。
2. `prependItems`／`updateOptions`は、Solidが新しい全高を描画する前にscrollを戻す。ブラウザーに上限で切られるため、描画後に`restoreScrollAnchor`を再実行する。
3. 既定の補正対象は描画範囲の先頭以前だけで、画面上端より上のoverscan行は補正しない。
   `shouldAdjustScrollOnSizeChange`で開始位置を基準に判定する。
4. 公開`measureElement`は、新しい高さをcacheへ書いてから差分を計算するため、差分0で補正されない。
   index変更時だけ呼び、高さ変化はライブラリのResizeObserver経路に任せる。

**採用しない。** アプリの読書位置保持は、既にTanStack coreの公開機能（`anchorTo`、`followOnAppend`、
`rangeExtractor`）が担っている。Zagへ替えても自前責務は減らず、先行版への置換と上記の接続が増える。

**solid-popper：実行時は注釈・円グラフにも使える。** development／production両方で確認した。

- 選択Range：選択語の中央、10px上に配置。誤差0.34px。囲むscroll領域の移動にも追従
- 尾：画面端での移動量を`state.modifiersData.preventOverflow.x`から取得可能
- 円グラフの点A→B：中央、10px上へ正確に移動。参照解除でinstanceを破棄

ただし、そのまま採用すると次の制約がある。

- 公開型が`HTMLElement`限定。Range／pointのVirtualElementは`as unknown as HTMLElement`の型偽装が必要
- Popper v2はFloating UIの前世代。ResizeObserverによる自動追従がないため、
  注釈の入力欄展開など内容サイズの変化時は手動で`update()`が必要
- 既存のleft／top glideには`gpuAcceleration:false`が必要

ログ：`%TEMP%/pig-solid-zag-reader-probe-12.log`、`%TEMP%/pig-solid-popper-virtual-probe.log`。

---

旧React版の自作コードと現実装の差分ではなく、**公開されているSolidJS版・代替ライブラリそのもの**の調査。

- 対象：`1abdfd5`のrootを含む全4 manifestsにある依存を重複排除した**49項目**。外部47、workspace内部2。
- 代替候補：**49パッケージの公開tarball**を取得。peerだけでなく、公開入口・主要実装・型を確認した。
- 判定基準：本アプリの`solid-js@2.0.4`／`@solidjs/web@2.0.4`。パッケージの「2.x」とSolidJS 2対応は別。
- 「Solid 2向け」＝公開実装で新API／runtimeを確認。全機能の実行・アプリとの同等性を保証する意味ではない。
- 「本家」＝各ライブラリの開発元。SolidJS本体の公式保証やStorybook first-partyを意味しない。
- 調査対象は旧直接依存と対応候補。全推移的依存・全npmパッケージの網羅や、未公開PRの採用可能性は含めない。

## 結論

**Solid 2対応Markdownライブラリは存在する。前の調査では見落としていた。**

- `react-markdown`に近い候補：**`@rigelbuild/solid-markdown@3.0.0-rc.0`**。HAST、custom components、remark/rehype pluginsに対応。ただし**RC**。
- 別APIのSolid 2版：**`solid-marked@1.0.0`**、**`solid-markdown-wasm@2.2.0`**。前者はmath/plugins非対応、後者はHTML文字列型で任意Solid component mapがない。
- 仮想化：**`virtua@0.56.0`の`virtua/solid`**、**`@solid-primitives/virtual@1.1.0`**。
- Floating UI binding：**`solid-floating-ui@2.0.0`**。headless UI：**`@kobalte/core@2.0.0`**。
- Lucide：**`@lucide/solid@1.84.0`**。`lucide-solid@1.84.0`とは別物。
- 調査したstreaming専用Markdown群・TanStack Solid Virtual・solid-zustandは、対象公開版ではSolid 1実装。

**対応ライブラリの存在と、旧アプリの全機能をそのまま置換できることは別。** 特にstreaming中のText/Range保持、prepend、選択行の保持は別途検証が必要。

## 1. 旧依存49項目の対応一覧

### UI・binding・buildに関係する19項目

版は旧manifestの宣言値。

| # | 旧ライブラリ | SolidJS版・代替 | 判定 |
|---|---|---|---|
| 1 | `react` `^19.0.0` | `solid-js@2.0.4` | Solid公式。コンポーネント・reactivity・Context等の基盤。React API互換ではない |
| 2 | `react-dom` `^19.0.0` | `@solidjs/web@2.0.4` | Solid公式のDOM／SSR runtime |
| 3 | `@types/react` `^19.0.0` | `solid-js`／`@solidjs/web`同梱型 | 別`@types`不要。Solid 2のDOM JSX型は`@solidjs/web` |
| 4 | `@types/react-dom` `^19.0.0` | `@solidjs/web`同梱型 | 別`@types`不要 |
| 5 | `react-markdown` `^10.0.0` | Rigel fork、solid-marked、WASM版 | **Solid 2候補あり**。詳細は§2 |
| 6 | `streamdown` `2.8.1` | solid-streamdown、Blankeos、Conciv、Markstream、Fluxdown等 | 調査公開版はSolid 1。Solid 2のMarkdown候補はあるが、Streamdown完全互換ではない |
| 7 | `@streamdown/math` `1.0.4` | `remark-math`＋`rehype-katex`＋KaTeX CSS | **Solid専用版は不要**。元の実装もこのFW非依存pluginのwrapper。React peer宣言はあるが、実行コードにReact importなし |
| 8 | `lucide-react` `^0.468.0` | `@lucide/solid@1.84.0` | Lucide本家のSolid 2版。図柄の版は別途固定が必要 |
| 9 | `@lobehub/icons` `6.15.0` | `@lobehub/icons-static-svg@1.107.0` | LobeHub本家のFW非依存SVG。確認範囲に本家Solid component版なし |
| 10 | `@tanstack/react-virtual` `^3.14.28` | `@tanstack/solid-virtual@3.13.58`、virtua、Primitives virtual | 本家Solid adapterはSolid 1。**別ライブラリにはSolid 2版あり**。§3 |
| 11 | `zustand` `^5.0.0` | 本家`zustand/vanilla`＋購読連携。`solid-zustand@2.0.0`も調査 | vanillaは継続可能。調査した完成済みSolid bindingはSolid 1 |
| 12 | `@floating-ui/dom` `1.8.0` | そのまま利用／`solid-floating-ui@2.0.0` | 本体はFW非依存。**Solid 2 bindingあり**。bindingはコミュニティ製 |
| 13 | `@xterm/xterm` `5.5.0` | そのまま利用／`solid-xterm@0.2.0`も調査 | 本体はDOM APIなので置換不要。調査wrapperはSolid 1 |
| 14 | `smooth-stream-text` `0.2.2` | 同じパッケージのheadless core | Solid専用版不要。rootはFW非依存、React bindingは別`/react`入口 |
| 15 | `@storybook/react-vite` `^9.1.21` | `storybook-solidjs-vite@10.7.4` | Solid 1/2別rendererあり。**コミュニティadapter**。Storybook 10が必要 |
| 16 | `storybook` `^9.1.21` | Storybook 10系＋上記adapter | 本体に「Solid版」があるわけではない。現アプリは`10.6.9` |
| 17 | `@vitejs/plugin-react` `^4.3.0` | `@solidjs/vite-plugin@3.0.1` | Solid公式のSolid 2 plugin。旧名`vite-plugin-solid@2.11.17`はSolid 1 |
| 18 | `vite` `^6.0.0` | Vite 8系＋上記plugin | Vite自体は共通。新pluginはVite 8/9、上記Storybook adapterとの共通宣言範囲はVite 8 |
| 19 | `babel-plugin-react-compiler` `1.0.0` | `@solidjs/babel-plugin@2.0.3`／`@solidjs/compiler@2.0.3`＋Solid reactivity | **同じ最適化器のSolid移植ではない**。Reactの自動memo化とSolidの依存追跡・DOM生成は異なる方式 |

### その他の30項目

ヘッドレスライブラリや汎用ツールには、原則「Solid版」を探して置換する必要がない。DOM・購読のlifetime連携は別途必要。

| # | 旧ライブラリ | 役割／SolidJSでの扱い |
|---|---|---|
| 20 | `@biomejs/biome` `2.4.8` | lint／format。FW非依存 |
| 21 | `postcss` `8.5.32` | CSS解析・変換。FW非依存 |
| 22 | `postcss-selector-parser` `7.2.1` | CSS selector解析。FW非依存 |
| 23 | `@babel/parser` `7.29.13` | JS/TS/JSX解析。FW非依存。Solid用compilerとは別の役割 |
| 24 | `@earendil-works/pi-ai` `1.6.1` | AI SDK。UI frameworkの置換対象ではない |
| 25 | `@earendil-works/pi-coding-agent` `1.6.1` | agent SDK。UI frameworkの置換対象ではない |
| 26 | `@earendil-works/pi-tui` `1.6.1` | terminal UI／SDK側。ブラウザーのSolid版への置換対象ではない |
| 27 | `@material/material-color-utilities` `0.4.0` | 色計算。FW非依存 |
| 28 | `@silvia-odwyer/photon` `0.3.3` | WASM画像処理。FW非依存 |
| 29 | `@tauri-apps/api` `2.12.5` | Tauri host API。FW非依存 |
| 30 | `@xterm/addon-fit` `0.10.0` | xtermの寸法調整。Solid版不要 |
| 31 | `ansi-regex` `6.6.0` | ANSI escape判定。FW非依存 |
| 32 | `beautiful-mermaid` `1.1.3` | diagram生成。FW非依存 |
| 33 | `decode-named-character-reference` `1.3.0` | HTML文字参照decode。FW非依存 |
| 34 | `hast-util-from-html-isomorphic` `2.0.0` | HTML→HAST。FW非依存 |
| 35 | `hast-util-sanitize` `5.0.2` | HAST sanitize。FW非依存。renderer置換後も安全性の責務は消えない |
| 36 | `hast-util-to-html` `9.0.6` | HAST→HTML。FW非依存 |
| 37 | `katex` `^0.16.47` | math renderer／CSS。FW非依存 |
| 38 | `mermaid` `12.3.0` | diagram生成。FW非依存。調査した`solid-mermaid`名はnpm 404 |
| 39 | `rehype-katex` `^7.0.1` | math HAST→KaTeX。FW非依存 |
| 40 | `remark-gfm` `^4.0.0` | GFM parser plugin。FW非依存 |
| 41 | `remark-math` `^6.0.0` | math parser plugin。FW非依存。調査した`solid-katex`名はnpm 404 |
| 42 | `shiki` `4.6.0` | syntax highlighting。FW非依存。調査した`solid-shiki`、`@shikijs/solid`、`shiki-solid`名はnpm 404 |
| 43 | `@tailwindcss/vite` `^4.0.0` | CSS build plugin。FW非依存 |
| 44 | `tailwindcss` `^4.0.0` | CSS生成。FW非依存 |
| 45 | `@types/bun` `^1.3.0` | Bun型。Solid型とは別 |
| 46 | `@types/hast` `3.0.5` | HAST型。FW非依存 |
| 47 | `typescript` `^5.7.0` | 型検査。Solid 2のJSX型設定が必要だが別コンパイラーへの置換ではない |
| 48 | `@pig/config` `workspace:*` | 自作workspace package。外部のSolid版候補ではない |
| 49 | `@pig/chat-renderers` `workspace:*` | 自作renderer API。現在はSolid 2 peer／JSX型へ移行済み。外部代替の調査とは区別する |

## 2. Markdown／Streamdown：公開13パッケージ

| 公開パッケージ | 世代判定 | 公開実装・機能・制約 |
|---|---|---|
| `@rigelbuild/solid-markdown@3.0.0-rc.0` | **Solid 2、RC** | `@solidjs/web`、`merge`、新store／2引数effect。`components[tag]`＋HAST `node`、remark/rehype plugins、sync/async/resource、`memo`／`reconcile`を公開。`react-markdown`に最も近い候補 |
| `solid-marked@1.0.0` | **Solid 2** | rootはProvider、`/compiler`はMDX/Markdown compiler、**`/component`はruntime Markdown renderer**。CommonMark/GFM。24種類の`builtins`はoptionalだが、未指定の構文は描画されない。math／remark・rehype plugins非対応 |
| `solid-markdown-wasm@2.2.0` | **Solid 2、browser向け** | WASM→HTML、math、syntax highlight、Mermaid。新web runtime／`onSettled`／2引数effect。任意Solid component map／HAST hooksなし。本文はHTML変更時に`innerHTML`で交換。WASM asset・非同期初期化が必要 |
| `@solidjs/h@2.0.3` | **Solid 2の構成部品** | Solid公式のDOM hyperscript／JSX runtime。Markdown parserや差分rendererではない。DOM前提で、この組み合わせのNode SSRは不可 |
| `hast-util-to-jsx-runtime@2.3.7` | **FW非依存の構成部品** | 上記runtimeを渡せばHAST→Solid DOMを構成可能。`components`、`passNode`、属性case指定あり。parser・URL policy・sanitize・streaming差分は別 |
| `solid-markdown@2.1.1` | **Solid 1** | `solid-js/web`、`solid-js/store`、`mergeProps`、旧effectを使用。名前の2.xはSolid 2ではない |
| `solid-streamdown@1.0.1` | **Solid 1** | 旧web／旧h runtime。`write/end/reset`、未完構文補完、block cacheあり。custom componentへHAST `node`を渡す`passNode`設定なし |
| `streamdown-solid@0.0.3` | **Solid 1** | 旧solid-markdown／lucide-solid依存。**公開`Block`は受け取ったcomponents/plugins/許可URLを内側へ転送していない**。依存宣言だけで機能対応と評価できない |
| `@blankeos/solid-streamdown@1.1.1` | **Solid 1** | 旧web、`mergeProps`、`onMount`、旧effect。remend、block分割、animation、HAST node、plugins、`/math`、raw→sanitize→harden。独自rehypePluginsは標準列を置換し得る |
| `@conciv/solid-streamdown@0.0.25` | **Solid 1** | 旧web/store、`onMount`、旧effect。remend、block reconcile、word animation。一般的components/plugins APIなし。mathなし、rawはopt-in sanitize |
| `markstream-solid@2.0.33` | **Solid 1.9** | README／実装ともSolid 1。独自parser node、stream controller、smooth／typewriter／virtualization。HAST component mapとは異なる |
| `@fluxdown/solid@0.2.3` | **Solid 1** | 旧web、`mergeProps`、`splitProps`。render plugins、子reconciler、repair/smooth/effects。math／raw安全処理の主要部は外部core/pluginへ委譲し、その全閉包は未調査 |
| `solidjs-markdown@0.2.0` | **Solid 1 runtime同梱** | JS／JSX両方に**Solid 1.6.10 runtimeをbundle**。peer未宣言・JSX公開をSolid 2対応と解釈できない。旧runtimeを再コンパイルだけで除去できない |

### Markdown候補の安全性・同等性

- **Rigel**：`defaultUrlTransform`あり。raw HTMLは既定で文字列化／`skipHtml`で除去。`rehype-raw`を追加して要素化する場合、完全なsanitizeは別途必要。
- **Rigelの`reconcile`はRange保持保証ではない**：公開実装はreconcile後にJSON cloneして`toJsxRuntime`を再実行する。独自JSX runtimeも第三引数keyを使用しない。SSR成功から更新中DOMの保持は結論できない。
- **solid-marked**：raw HTMLは`HTML` builtinへ文字列で渡す。URL policyは利用側builtinsの責任。MDX compileは未信頼入力用sanitizerではない。runtimeは入力変更で新MDASTを再描画し、streaming差分保持はない。
- **WASM版**：READMEはammoniaによるsanitizeを説明するが、Rust実装はこのJS公開物から再検証できない。iframe cacheやsource-line scroll syncは本文Text／Selection保持とは別。
- **h＋HAST utility**：公式DOM生成基盤はあるが、完成済みStreamdown互換品ではない。converter自体に差分DOM機構はない。
- **`@streamdown/math`**：元実装は`remark-math`／`rehype-katex`を組み合わせるだけ。既定`singleDollarTextMath:false`、`errorColor:"var(--color-muted-foreground)"`、CSSは`katex/dist/katex.min.css`。直接pluginsにする場合も設定を合わせる必要がある。

## 3. 仮想化：公開5パッケージ

| 公開パッケージ | 世代判定 | API／制約 |
|---|---|---|
| `@tanstack/solid-virtual@3.13.58` | **Solid 1** | TanStack本家。実装が旧store、`mergeProps`、`onMount`、`createComputed`を使用。依存coreは`3.19.16`で、アプリの`3.19.13`とは区別 |
| `virtua@0.56.0`の`virtua/solid` | **Solid 2** | 本家adapter。新web／`omit`／`onSettled`／2引数effect。可変高自動計測、prepend用`shift`、`keepMounted:number[]`、index/offset scroll。任意rangeExtractorはない |
| `@solid-primitives/virtual@1.1.0` | **Solid 2** | 固定高だけでなく、既知可変高／推定高＋実測にも対応。`measureElement`／resetあり。連続slice＋overscanのみでpin/range overrideなし。prepend自動anchor補正なし、cacheはindex基準 |
| `@minht11/solid-virtual-container@0.2.1` | **Solid 1** | 旧web/store、`Index`、`createComputed`。広いpeer `>=1`でも2対応ではない。itemSize関数は全行共通サイズの算出で個別可変高ではない |
| `@doeixd/create-virtualized-list-solid@1.4.0` | **Solid 1** | 旧TanStack adapter、旧web、`mergeProps`／`splitProps`／`on`を使用。計測・range転送はあるがSolid 2でそのまま使用不可 |

- virtuaの`keepMounted`はpinに使えるが、prepend時のindex更新やdata identityは利用側の責務。
- virtuaの`WindowVirtualizer`には`keepMounted`や`scrollTo/scrollBy`がない。通常`Virtualizer`と同じAPIではない。
- いずれもブラウザーのSelection/Rangeを保存復元する専用ライブラリではない。
- registry全versionsを確認した範囲で、TanStack Solid Virtualの4.x公開版はなし。未公開PRを導入可能なRCとして数えない。

## 4. 状態・Floating UI・UI kit・terminal：公開7パッケージ

| 公開パッケージ | 世代判定 | API／制約 |
|---|---|---|
| `solid-zustand@2.0.0` | **Solid 1** | コミュニティbinding。通常入口の共有chunkが`solid-js/store`をimport。2.0.0という版はSolid 2対応ではない |
| `@tanstack/solid-store@0.11.3` | **Solid 1の正式入口** | 本家binding。Context実装が旧webと`.Provider`。selector単体が共通APIでもpackage全体の2対応とは言えない。Zustandとは別engine |
| `@nanostores/solid@1.1.1` | **Solid 1** | 本家binding。旧store import／path setter。Zustandとは別engine |
| `solid-floating-ui@2.0.0` | **Solid 2** | コミュニティbinding。`merge`／`omit`／新effect／新Portal。`useFloating`／`usePosition`／interactions。配布入口はJSXなのでSolid 2 compileが必要 |
| `@kobalte/core@2.0.0` | **Solid 2** | Kobalte本家。Popover／Popperが新API／新web。開発依存も2.0.4。`@kobalte/core/popover`等のサブパス。Floating UIのdrop-in関数bindingではなくUI kit |
| `@ark-ui/solid@5.40.1` | **Solid 1** | Ark本家。peerは広いが公開chunkに`splitProps`、旧webの`Dynamic`。peerだけでは判定不可 |
| `solid-xterm@0.2.0` | **Solid 1** | コミュニティwrapper。Solid 1を通常dependencyに持ち、旧effectを使用。旧`xterm`型／相対node_modules CSS参照もある。現`@xterm/xterm`の完全互換wrapperではない |

`zustand/vanilla`、`@floating-ui/dom`、`@xterm/xterm`自体はFW非依存で継続できる。別state engineへの移行、完成済みSolid binding、購読通知の小部品は区別する。

## 5. アイコン：公開6パッケージ

| 公開パッケージ | 世代判定 | 公開実装・注意点 |
|---|---|---|
| `@lucide/solid@1.84.0` | **Solid 2** | Lucide本家。`omit`、直接Context component、新web。rootから汎用`Icon`をexport。**未patch公開版に`/Icon` subpathはなく、caller childrenもSVG内に描画されない** |
| `lucide-solid@1.84.0` | **Solid 1** | Lucide本家。`splitProps`、Context.Provider、旧web／旧JSX runtime |
| `solid-icons@2.0.0` | **両対応を宣言、Solid 2型に問題** | runtimeは選択したcompilerへ渡す生JSX。ただし公開型はcoreの`solid-js`から`JSX`をimportし、2.0.4の型exportと不整合。完全対応とはしない。Lucide／Lobeと図柄が同じではない |
| `@iconify-icon/solid@3.0.6` | **Solid 1構文・型が残る** | Iconify本家のWeb Component wrapper。peerは広いが生JSXにSolid 2 compilerが拒否する`attr:`構文。型もcoreからJSXをimport。未修正で2対応とは扱えない |
| `solid-iconify@0.0.5` | **Solid 1** | コミュニティbinding。旧`solid-js/web`のhelperへコンパイル済み。再compile用solid入口なし |
| `@lobehub/icons-static-svg@1.107.0` | **FW非依存SVG** | LobeHub本家。JS runtime／component APIなし。1.107.0のtarballとSVG実物を取得確認。現アプリで固定参照検証済みなのは1.106.0で、混同しない |

`@lobehub/icons-solid`、`@lobehub/solid-icons`はregistry 404。これは確認した名前に公開物がないという意味で、全非公式packageの不存在証明ではない。

現アプリのLucideは`1.84.0`の描画部品と旧`0.468.0`の形状dataを組み合わせる。小patchを含む現実装の検証結果を、未patch公開版の仕様・品質と同一視しない。

## 6. Storybook・compiler・build：公開8パッケージ

| 公開パッケージ | 世代判定 | 公開実装・注意点 |
|---|---|---|
| `storybook-solidjs-vite@10.7.4` | **Solid 1/2** | solidjs-community製。installed majorでlegacy/next rendererを選択。Solid 2は新store、`flush`、`onSettled`、`Errored`、新web。Storybook first-partyではない |
| `@solidjs/vite-plugin@3.0.1` | **Solid 2** | Solid公式。Vite 8/9。native compiler標準、JSX部分はBabel選択可能。ただし他の変換でもnative compilerを読み込むので「Babel指定ならnative依存不要」ではない |
| `vite-plugin-solid@2.11.17` | **Solid 1** | 旧preset／solid-refreshを使用し、解決対象も旧web/store。新scoped版とは別 |
| `@solidjs/babel-plugin@2.0.3` | **Solid 2** | Babel plugin。新runtime helpersを生成し、旧`classList`／`use:`等を拒否。旧presetの単なる版更新ではない |
| `babel-preset-solid@1.9.19` | **Solid 1** | Babel preset。`solid-js/web`／旧built-insを対象にする |
| `@solidjs/compiler@2.0.3` | **Solid 2** | Solid公式Oxc native compiler。DOM／SSR等を生成。公開JS wrapper／型／READMEを確認、Rust実装全体はtarballに含まれない |
| `bun-plugin-solid@1.0.0` | **旧Solid preset前提** | 旧preset＋TS presetをBun onLoadで呼ぶ。Solid 2 backendの選択・検出なし。依存rangeが無上限でも2対応の証明にはならない |
| `vite-plugin-solid-markdown@0.0.7` | **Solid 2構成未確認・Vite範囲外** | Markdown/MDXをビルド時にJSXへ変換。生成物は`jsxImportSource:"solid-js"`／`solid-mdx`依存。後者の2適合は未調査。Vite peer 3～6で新Solid pluginの8/9と交わらない。動的chat rendererの代替ではない |

### Storybookの公開版と現patch

- adapter presetの自動追加は`import("vite-plugin-solid")`。Solid 2では新scoped pluginの明示登録、または適切なnpm aliasが必要。
- 未patch canvas cleanupはstory IDだけでdisposeし、owner世代を照合しない。現アプリのstale-cleanup／error-render修正は公開版とは別。
- 現アプリは`storybook-solidjs-vite@10.7.4`＋patch、`storybook@10.6.9`、Vite 8.4.0、新plugin 3.0.1を旧名aliasで使用。

## 7. 自前helperの代替になり得るSolid Primitives：公開10パッケージ

すべてコミュニティ提供。公開入口と主要実装は新API／新webに静的適合するが、今回これらの実行試験はしていない。

| 公開パッケージ | 確認したAPI／用途 |
|---|---|
| `@solid-primitives/memo@2.0.0` | writable/lazy/cache/latest/reducer等。新memo options・`ownedWrite` |
| `@solid-primitives/refs@3.0.0` | mergeRefs／resolveElements／Ref等。2引数effect |
| `@solid-primitives/event-listener@3.0.0` | create/makeEventListener等。compute/apply分離・返却cleanup |
| `@solid-primitives/resize-observer@4.1.0` | element/window size／ResizeObserver。2引数effect・`onSettled` |
| `@solid-primitives/intersection-observer@3.0.0` | intersection／visibility。新store・NotReadyError。未観測時pendingという契約に注意 |
| `@solid-primitives/mutation-observer@3.0.1` | MutationObserver／start/stop。開始時target解決で、任意target変更の自動追跡とは別 |
| `@solid-primitives/scheduled@2.1.0` | debounce/throttle/idle、派生値。pendingを含む新deferred契約 |
| `@solid-primitives/scroll@3.1.0` | scroll観測／lock。virtualizerのprepend anchor補正そのものではない |
| `@solid-primitives/media@4.0.0` | media query／breakpoints／prefers dark。新世代utils等を使用 |
| `@solid-primitives/trigger@3.0.0` | trigger/cache。購読通知を計算へ伝える部品で、完成済みZustand selector bindingではない |

## 8. 今回実行した互換性probe

リポジトリ外の独立temp projectに公開版をインストール。Node `22.23.4`、`solid-js@2.0.4`、`@solidjs/web@2.0.4`で実施した。アプリの依存・lockfile・実装は変更していない。

| probe | 結果 | 確認できた範囲 |
|---|---|---|
| Rigel `memo` optionのSSR | **pass** | heading／strong／link、custom p、既定のjavascript URL除去 |
| Rigel `reconcile` optionのSSR | **pass** | 上と同じ。**ブラウザーでの差分保持試験ではない** |
| Rigel＋remark-gfm／remark-math／rehype-katex | **pass** | SSRでtable／KaTeX／footnotesを生成 |
| solid-marked `/component`のSSR | **pass** | supplied builtinsによるheading／paragraph |
| h＋hast-util-to-jsx-runtimeのNode SSR | **不可を確認** | `ReferenceError: Node is not defined`。DOM向け構成部品であることと整合 |
| WASM版のNode bare import | **解決失敗を確認** | main／exportsなし。Viteはmodule fieldを利用できるので、Solid 2非対応とは別問題 |
| WASM版browser moduleのserver import | **不可を確認** | client-only API error。ブラウザー向け実装をNode SSR対応と扱わない |

**未実施**：候補のアプリ統合、browser streaming、Text/Range／選択保持、prepend／reading position、全dependency closureの互換性、配布物の手動検証。既存アプリの過去のbuild/test合格を、今回の未導入候補の合格として転用していない。

## 根拠・再確認先

NPM registryの版別metadata／tarball、各公開物の`package.json`・JS/JSX・d.ts・READMEを使用。

- [Rigel Solid Markdown](https://www.npmjs.com/package/@rigelbuild/solid-markdown) — `dist/index.jsx`、`dist/jsx-runtime.js`、`dist/types.d.ts`
- [solid-marked](https://www.npmjs.com/package/solid-marked) — README、`component/index.ts`／`renderer.ts`、`dist/component.d.ts`
- [solid-markdown-wasm](https://www.npmjs.com/package/solid-markdown-wasm) — package.json、`dist/solid-markdown-wasm.es.js`、component型
- [virtua](https://www.npmjs.com/package/virtua) — `lib/solid/index.jsx`、Virtualizer／WindowVirtualizer型
- [Solid Primitives virtual](https://www.npmjs.com/package/@solid-primitives/virtual) — `dist/index.js`／`index.d.ts`
- [solid-floating-ui](https://www.npmjs.com/package/solid-floating-ui) — `dist/index.jsx`
- [Kobalte](https://www.npmjs.com/package/@kobalte/core) — popover／popper公開chunks
- [Lucide Solid 2](https://www.npmjs.com/package/@lucide/solid) — `dist/source/Icon.jsx`、context、公開exports
- [LobeHub static SVG](https://www.npmjs.com/package/@lobehub/icons-static-svg) — package.json、`icons/*.svg`
- [community Storybook adapter](https://www.npmjs.com/package/storybook-solidjs-vite) — Solid major選択、framework preset、`dist/renderer/solid-next.js`
- [Solid Vite plugin](https://www.npmjs.com/package/@solidjs/vite-plugin) — `dist/esm/index.mjs`
- [Solid compiler](https://www.npmjs.com/package/@solidjs/compiler) — 公開JS wrapper／types

調査時のローカル証拠：

- `%TEMP%/pig-solid-library-research/manifest.json`：49公開packageのversion／tarball／展開先。
- `%TEMP%/pig-solid-library-research-old-manifests.json`：旧4 manifests。
- `%TEMP%/pig-solid-library-smoke/`：独立probe projectとscript。
- `%TEMP%/pig-solid-library-smoke-results.json`：今回の実行結果。
