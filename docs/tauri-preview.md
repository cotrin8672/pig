# Windows Tauri 版

Tauri 2 / WebView2 でネイティブ Solid 2 画面を開き、別プロセスの Bun で既存の Pi SDK を動かす。
会話、下書き、モデル、認証、拡張は従来の Bun ホストを使う。ウィンドウ、メニュー、
ダイアログ等は Tauri 側が担当する。ホバー式タイトルバーと背景設定は共通 UI のまま。

## 起動・ポータブルビルド

開発やビルドには Windows WebView2、Rust の MSVC ツールチェーン、Visual Studio C++ Build
Tools、Windows SDK と、開発用の Bun・Node・pnpm が必要。

```powershell
mise exec -- pnpm install --frozen-lockfile
mise run dev
mise exec -- pnpm build
```

ポータブル版は `apps/desktop/build/tauri-portable/pig.exe`。`host/` に Bun と Pi SDK が
同梱されるため、フォルダーごと配置すれば WebView2 のある端末で起動できる。外部の `node` を
直接呼ぶ拡張では、従来どおりその拡張用の Node が必要（mise で見つかる場合は補う）。
新しい Tauri プロファイルの既定シェルは Windows 標準の PowerShell。

デスクトップ設定は既定で `~/.config/pig` を使う。旧版から移行するときは、
`%LOCALAPPDATA%\dev.pig.desktop` の既知の設定ファイルを、移行先にないものだけコピーする。
通常起動では Pi CLI と同じ認証・設定・セッション保存先を使う。
開発・ビルド・stable/nightly の配布はいずれも Tauri。
Electrobun の Scoop Nightly から初めて切り替えるときは、終了後に
`scoop update pig-nightly --force --no-cache` を実行する。`pig-setup.exe` 版は設定の
「nightly ビルドも更新対象に含める」で更新対象を選べる（初期値はオフ）。
オフに戻してもダウングレードせず、現在より新しい stable を待つ。
Scoop・開発・単体 ZIP 版はインストーラーによるアプリ内更新を行わない。

## Windows 通知

pig が非アクティブなとき、エージェントの作業完了を Windows に通知する。
バナーや Windows の通知センターで通知をクリックすると、pig を最小化から復元して前面に表示する。
バナーが出ない場合は、Windows の「設定 → システム → 通知」で `pig`（開発版は `pig (dev)`）
の通知・バナーと「応答不可」の設定を確認する。

## 検証

```powershell
mise exec -- pnpm --filter @pig/desktop tauri:smoke
mise exec -- pnpm --filter @pig/desktop tauri:smoke:package
```

実際の WebView2 と Solid 2 画面を起動し、隔離したテストプロファイルとローカルの模擬モデルで、
Pi への送信、返答のストリーム、保存・再表示、最大化／復元、通知クリック時の復元処理、正常終了を検査する。
150件のテスト用保存履歴を実際の会話画面で遡り、古い2ページの取得と、最古の長文の上下端が表示域に届くことも検査する。
ポータブル版の検査では一式を作業ツリー外に移し、Node や Bun の開発 PATH を外す。
正規のプロバイダーへのログイン、Snap Layouts・混在 DPI・タスクバー自動非表示・IME、
透過の画素は別途実機で確認する。

## IPC と iframe

Rust が Bun を起動し、親子プロセス間のパイプで通信する。WebView2 に Bun の待ち受けポート、
または Tauri の shell・filesystem 権限は公開しない。WebView2 の接続はウィンドウと
ページ世代に紐づき、再読込前のフレームの応答は新しいページに届かない。

IPCは1物理フレーム64 MiBまで。ローカルホストからページへのRPC応答・通知は
UTF-8で192 MiBまで受け付け、1 MiBを超えると分割し、ページ側のworkerで復元する。
論理上限を超えるRPC応答は待ち時間切れではなくエラーを返す。
Rustの入力は件数と合計バイト数で受付を制限し、制御通知と終了通知には別に余裕を残す。
Bunからの出力には全窓共通の件数・バイト上限を設ける。ウィンドウ内の配送順序を保ち、
分割パケットは同じページの受領確認を待つ。別の窓や終了通知はその確認を待たない。
配送期限を越えた送信は自動再実行しない。
ウィンドウのリサイズは未送信の最新値にまとめ、
閉じる・終了の通知は画面からのIPCが混雑していても捨てない。

VisualizeとMCP AppsのインラインJavaScriptは、親画面のスクリプト制限を緩めず、専用オリジンの
`sandbox="allow-scripts"` フレームで動作する。CSPで外部スクリプト、fetch、フォーム、
子フレームを許可せず、WebView2側でフレームの外部遷移も止める。
MCP Appsは初期化・元のツール入力と結果の通知のみ対応する。アプリからのツール呼び出し、
外部リンク、リソース操作、チャットへの送信や追加権限は許可しない。
外部ファイルや未対応機能が必要なMCP Appsは動作しない場合がある。
