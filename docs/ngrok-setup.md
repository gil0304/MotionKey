# 実機からローカル開発サーバーに繋ぐ（ngrok）

実機の iPhone は `http://localhost:3000` には届きません。dev 用に Web を外向きに公開する手順です。

## 1. ngrok インストール

```sh
brew install ngrok
```

[ngrok.com](https://ngrok.com) で無料アカウントを作って、auth token を設定：

```sh
ngrok config add-authtoken <YOUR_TOKEN>
```

## 2. dev サーバーをトンネル

別ターミナルで Web 側を起動した状態で：

```sh
# Next.js (必須)
ngrok http 3000
```

出力例：

```
Forwarding   https://ab12-34-56-78-90.ngrok-free.app -> http://localhost:3000
```

### WS トンネルは省略可

ngrok 無料プランは同時 1 トンネルなので、WS (port 4001) は通常公開しません。
代わりに `WaitingApproval` は WebSocket に繋がらない場合、自動で
`/api/auth/login/status` の **polling フォールバック** に切り替わります（1.5秒間隔）。

リアルタイム性が欲しい場合は ngrok 有料プランか別の方法で 4001 もトンネルし、
`.env` の `NEXT_PUBLIC_WS_URL` を `wss://...` で指定してください。

## 3. `.env` を更新

`motion-key-web/.env`:

```env
APP_BASE_URL="https://ab12-34-56-78-90.ngrok-free.app"

# WS トンネルを使う場合のみ。空ならポーリング fallback で動く。
# NEXT_PUBLIC_WS_URL="wss://ef34-12-34-56-78.ngrok-free.app"
```

`APP_BASE_URL` を変えると、QR / メール内の `motionkey://enroll?base=...` の `base` も自動でこの URL になります。次回起動から有効。

dev サーバを再起動（dev.sh は自動で既存プロセスを kill します）：

```sh
./dev.sh
```

## 4. iPhone でアクセス

iPhone の Safari で `https://ab12-34-56-78-90.ngrok-free.app/signup` を開いて新規登録 → /settings/2fa で QR を表示。

iPhone の Camera アプリで QR をスキャンすると Motion Key アプリが立ち上がります（事前にアプリインストールしておくこと）。

## 5. ATS 注意

Info.plist の `NSAllowsArbitraryLoads = true` を入れているので http でも繋がりますが、ngrok は https なので本来不要。本番では Info.plist の ATS 設定を厳しめに戻してください。

## トラブルシューティング

- **iPhone Camera で QR スキャンしても何も起きない** → アプリ未インストール or URL スキーム未登録。`Info.plist` の `CFBundleURLTypes` に `motionkey` が入っているか確認
- **アプリは開くけど "URL の形式が違います"** → `base=` パラメータが URL エンコードされていない可能性。`lib/qr.ts` の `buildEnrollmentURL` は `URLSearchParams` で安全にエンコードしているはず
- **enroll/info が 410** → token の有効期限切れ。Web 側で QR を再生成
- **`Failed to construct 'WebSocket': An insecure WebSocket connection may not be initiated from a page loaded over HTTPS`** → ngrok https から `ws://` に繋ごうとして browser がブロック。`WaitingApproval` は自動で `/api/auth/login/status` polling に切り替わるので画面右下に `(polling)` が出る。`NEXT_PUBLIC_WS_URL` を `wss://...` に変えるか、空にして polling に任せる
