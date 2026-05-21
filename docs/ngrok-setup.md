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
# Next.js
ngrok http 3000

# 別ウィンドウ：WS は別ポート
ngrok http 4001
```

出力例：

```
Forwarding   https://ab12-34-56-78-90.ngrok-free.app -> http://localhost:3000
```

## 3. `.env` を更新

`motion-key-web/.env`:

```env
APP_BASE_URL="https://ab12-34-56-78-90.ngrok-free.app"
NEXT_PUBLIC_WS_URL="wss://ef34-12-34-56-78.ngrok-free.app"
```

`APP_BASE_URL` を変えると、QR / メール内の `motionkey://enroll?base=...` の `base` も自動でこの URL になります。次回起動から有効。

next dev を再起動：

```sh
# 既に動いていれば
lsof -ti:3000 | xargs kill
npm run dev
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
