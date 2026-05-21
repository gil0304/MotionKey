# Apple Developer / 実機 + APNs セットアップ手順

実機の iPhone で push 通知まで動かすために必要な、Apple Developer 周りの設定をまとめます。これらは私（Claude）が代行できないので、ユーザー側でやってもらう必要があります。

## 前提

- Apple Developer Program 契約済み（$99/年、個人 or 法人）
- Mac に Xcode インストール済み
- Apple ID で Xcode にサインイン済み

---

## 1. App ID (Bundle ID) を登録

1. [Apple Developer の Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/identifiers/list) を開く
2. **Identifiers** → **+** ボタン → **App IDs** → **App** → Continue
3. 入力：
   - Description: `MotionKey Authenticator`
   - Bundle ID: **Explicit** で `com.gil.MotionKeyApp`（または自分のドメインで `com.<yourdomain>.MotionKeyApp`）
     - ⚠️ `com.example.*` は Apple がサンプル用に予約しているため登録できません。実ドメインの逆DNS or `dev.<name>.*` / `io.github.<name>.*` のような確実にユニークなものを使ってください
4. **Capabilities** で以下にチェック：
   - ✅ Push Notifications
   - ✅ Associated Domains（universal link を使う場合 — 今回は optional）
5. Register

> ⚠️ 自分のドメインを使う場合は `project.yml` と `Info.plist` の `PRODUCT_BUNDLE_IDENTIFIER` も合わせて変更してください。

---

## 2. APNs Authentication Key (.p8) を作る

トークンベース認証用の鍵。**一度ダウンロードしたら再ダウンロード不可** なので、安全に保管してください。

1. **Keys** タブ → **+** ボタン
2. Key Name: `MotionKey APNs Key`
3. ✅ **Apple Push Notifications service (APNs)** にチェック → Continue → Register
4. **Download** ボタンで `AuthKey_XXXXXXXXXX.p8` をダウンロード
   - ファイル名の `XXXXXXXXXX` 部分が **Key ID** （10文字）。これが `APNS_KEY_ID` 環境変数の値。
5. リポジトリのルートでも `.gitignore` に `*.p8` が入っているか確認（既に入ってます）

ダウンロードした `.p8` をリポジトリ外の安全な場所（例: `~/.secrets/motionkey/AuthKey_XXXXXXXXXX.p8`）に置いて、絶対パスを `APNS_KEY_PATH` に指定する想定です。

---

## 3. Team ID を確認

[Membership](https://developer.apple.com/account#MembershipDetailsCard) ページの **Team ID** （10文字）。これが `APNS_TEAM_ID`。

---

## 4. `.env` を更新

```env
APNS_KEY_ID="ABC1234567"
APNS_TEAM_ID="DEF8901234"
APNS_BUNDLE_ID="com.gil.MotionKeyApp"
APNS_KEY_PATH="/Users/you/.secrets/motionkey/AuthKey_ABC1234567.p8"
APNS_PRODUCTION=false        # Xcode 経由 (dev) なら false、TestFlight/App Store なら true
```

`motion-key-web/lib/apns.ts` は 4 つすべて埋まったときだけ実 APNs に投げます。1 つでも欠けるとコンソールスタブにフォールバックします。

---

## 5. Xcode で実機ビルド

1. `project.yml` の `DEVELOPMENT_TEAM` に Team ID を入れる：
   ```yaml
   settings:
     base:
       ...
       DEVELOPMENT_TEAM: "DEF8901234"
   ```
2. `xcodegen generate` で `.xcodeproj` を再生成
3. iPhone を USB / 無線で Mac に繋ぐ
4. Xcode で MotionKeyApp.xcodeproj を開く → 上部の宛先を実機にする → ▶︎ で実行
5. 初回は iPhone の **設定 → 一般 → VPN とデバイス管理** で開発者を信頼する必要あり

---

## 6. Push 通知の動作確認

1. iPhone で Motion Key アプリを起動
2. 通知許可ダイアログで「許可」
3. 設定アプリで **Motion Key → 通知 → サウンド/バナー** が ON になっているか確認
4. アプリで「設定」（Settings）を開いてみると、`push token` が表示されるはず
5. Web 側 (`http://your-machine:3000` または ngrok URL) で 2FA を登録 → PC ブラウザでログインを叩く → iPhone に通知が来れば成功

実 push が来ない場合：

- next dev のログに `[apns] send error ...` が出ていないか
- `APNS_PRODUCTION` が dev ビルドで `false` か（実機 Xcode ビルドは sandbox なので `false`）
- iPhone 設定 → 通知 → Motion Key で「許可」されているか
- iPhone がインターネットに出れるか

---

## 7. Universal Link (任意、QR/メールの体験向上)

motionkey:// スキームの代わりに `https://your-domain.com/2fa/enroll?token=...` を使うと、未インストール時に Web フォールバックを出せます。

1. App ID の Capabilities で **Associated Domains** を ON
2. Web 側で `https://your-domain.com/.well-known/apple-app-site-association` を返す（JSON、Content-Type は `application/json`）
   ```json
   {
     "applinks": {
       "apps": [],
       "details": [
         {
           "appID": "DEF8901234.com.gil.MotionKeyApp",
           "paths": ["/2fa/enroll*"]
         }
       ]
     }
   }
   ```
3. `MotionKeyApp.entitlements` に追加：
   ```xml
   <key>com.apple.developer.associated-domains</key>
   <array>
     <string>applinks:your-domain.com</string>
   </array>
   ```
4. Web 側で `/2fa/enroll?token=...` ページを作って、入っていれば motionkey:// に転送、なければ App Store リンクを表示

これは今回は実装していません（custom URL scheme で十分動く）。後日やる時の参考に。
