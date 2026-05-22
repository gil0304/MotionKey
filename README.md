# Motion Key Login

iPhone を物理鍵にする 2段階認証システム。Authenticator アプリ型。

PC ブラウザでログインすると、登録済みの iPhone に通知が飛び、Face ID で本人確認 → スマホを **鍵のように右へ回す** ことで承認します。スマホの回転自体は認証の本体ではなく、操作の意思を強く体験させる UI レイヤー。認証の本体は **登録済み iPhone の Ed25519 秘密鍵による署名 + Face ID** です。

## アーキテクチャ

```
PC (Web = Relying Party)            iPhone (Motion Key Authenticator)
─────────────────────                ────────────────────────────────
 /signup        email + password      起動: Face ID / パスコードのみ
 /login         email + password      Accounts 一覧 (RP × user 単位)
   ├ 2FA未登録 → 直接 cookie 発行       motionkey://enroll?token=...&base=...
   └ 2FA登録済 → challenge 発行        ├ Camera QR スキャン
                                       └ または URL ペースト/メール link 経由
 /settings/2fa  QR / メールで         確認 → Face ID → Ed25519 鍵生成
                登録ボタン押下           → POST /api/2fa/enroll/complete
 /waiting       WS で進捗表示          → 端末ローカル(Keychain)に per-account 保存
                  ↓                  Push 受信 / Account を開く
                login:approved        → 承認画面 (確認 → Face ID → 回転)
                  ↓                  → 署名 → POST /api/mobile/.../approve
 POST /api/auth/login/complete
   → cookie 発行 → /dashboard
```

DB ([motion-key-web/prisma/schema.prisma](motion-key-web/prisma/schema.prisma)):

```
users ──┬─< motion_key_accounts (= 1 enrollment / iPhone)
        ├─< enrollment_tokens   (one-shot, ~10min)
        ├─< login_challenges
        └─< login_events
```

## クイックスタート（シミュレータまで）

前提: Node 22+ / pnpm / Docker Desktop / Xcode 16+ / [xcodegen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen pnpm`)

```sh
# 1. 環境変数 (Resend と APNs は空のまま console fallback で動く)
cp apps/demo/.env.example apps/demo/.env
# JWT_SECRET だけ強いものに変えておく:
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 2. DB + Web dev サーバー + WS bridge を1コマンドで
./dev.sh
#   docker compose up -d (postgres on 5433)
#   pnpm install / prisma generate (初回のみ)
#   pnpm run dev  (http://localhost:3000)
#   pnpm run ws   (ws://localhost:4001)

# 3. 別ターミナルで E2E (repo root から)
pnpm run db:migrate   # 初回のみ
pnpm run db:seed      # 任意 (Web 手動テスト用ユーザー)
pnpm run e2e

# 4. iOS をシミュレータで
xcodegen generate
open MotionKeyApp.xcodeproj
# ▶︎ で iPhone 17 シミュレータに実行
```

E2E が緑なら全 12 ステップ（signup → enroll → 2FA login → motion 署名 → 承認 → cookie 確立）が通っているサインです。

シミュレータではカメラが無いので、Web の `/settings/2fa` で QR を生成 → その下に表示される `motionkey://...` URL をコピー → iOS アプリの「アカウント追加」で **ペースト** してください。

## ユーザー動線（実機含む完全版）

1. **Web で新規登録** — `/signup` で email + password
2. **2FA 登録** — 自動で `/settings/2fa` に遷移、QR 表示
3. **iPhone で Motion Key アプリ起動** — Face ID で開く
4. **QR をスキャン**（あるいはメールの登録リンクをタップ） → 確認画面 → Face ID
5. iPhone 内で Ed25519 鍵生成、サーバーに公開鍵を登録
6. **PC でログイン** — `/login` でいつもの email + password 入力
7. PC: 「iPhone で承認してください」画面、iPhone: 承認待ち通知
8. **iPhone で承認画面開く** → 内容確認 → Face ID → **スマホを右に回す**
9. カチッ → PC 側自動で `/dashboard` に遷移

## プロジェクト構成（pnpm workspaces モノレポ）

```
.
├── README.md
├── CHANGELOG.md
├── LICENSE                       # MIT
├── package.json                  # workspace root
├── pnpm-workspace.yaml
├── docker-compose.yml            # Postgres (host 5433)
├── dev.sh                        # 全 dev サービスを 1 コマンドで
├── project.yml                   # xcodegen 入力
├── docs/
│   ├── apple-setup.md            # Apple Dev Program / APNs / 実機ビルド
│   ├── ngrok-setup.md            # 実機からローカル Web に繋ぐ
│   └── publishing.md             # npm publish 手順
├── packages/
│   ├── core/                     # @motion-key/core  - types + canonicalize + verify
│   ├── server/                   # @motion-key/server - createMotionKey + handlers + SDK
│   │   └── prisma/motion-key.prisma   # ← consumer は schema/ にコピー
│   └── react/                    # @motion-key/react  - <EnrollmentPanel>/<WaitingApproval>/<KeyholeAnimation>
├── apps/
│   └── demo/                     # @motion-key/demo - リファレンス RP (Next.js 15 + Prisma)
│       ├── app/                  # login / signup / waiting / dashboard / settings/2fa /
│       │                         # api/motion-key/[...path] (catch-all) +
│       │                         # api/auth/{signup,login,login/complete,logout}
│       ├── components/           # 残るのは LoginForm / SignupForm / LogoutButton /
│       │                         # DemoWaitingApproval (host wrapper)
│       ├── lib/                  # db / auth / session / motion-key (15-line wiring) / websocket
│       ├── prisma/schema/{host.prisma, motion-key.prisma}/migrations/
│       ├── server/ws.ts          # 単独 WebSocket サーバ (publish ブリッジ)
│       └── scripts/e2e.ts        # 全 12 step スモーク
└── MotionKeyApp/                 # SwiftUI iOS authenticator (別配布)
    ├── Info.plist                # custom URL scheme: motionkey://
    ├── Models/(Account|Enrollment|LoginChallenge|MotionResult).swift
    ├── Services/(AppLock|AccountStore|APIClient|Crypto|Keychain|Motion|PushNotification).swift
    ├── Views/(AppLock|AccountsList|AccountDetail|Enrollment|QRScan|ApprovalRequest|MotionKey|Settings).swift
    └── Utilities/Constants.swift
```

## ライブラリの使い方（他の RP からの統合）

```sh
pnpm add @motion-key/server @motion-key/react @motion-key/core @prisma/client
# 任意: APNs を使う場合のみ
pnpm add apn
```

詳しくは [packages/server/README.md](packages/server/README.md) と [packages/react/README.md](packages/react/README.md)。
公開手順は [docs/publishing.md](docs/publishing.md)。

## 設計メモ

| トピック | 採用したもの | なぜ |
|---|---|---|
| アプリ内アカウント | なし。Face ID/passcode で開く Authenticator 型 | 1台で複数 RP を扱える、サインアップ動線が要らない |
| 鍵 | アカウント単位の Ed25519 (CryptoKit Curve25519) | RP 間で完全分離、軽量、CryptoKit ネイティブ |
| 鍵保管 | iOS Keychain、tag = `signingKey.<accountId>` | サンドボックス + バイオメトリック保護 |
| エンロール URL | `motionkey://enroll?token=...&base=...` | URL scheme 1 つでカメラ/ペースト/メール link を統一 |
| エンロール トークン | 24 byte URL-safe random、TTL 10分、一回限り | QR/メール傍受されても短時間 |
| Web セッション | HTTP-only cookie + JWT (jose) | XSS 緩和 |
| signed payload | アルファベット順 JSON + Ed25519 detached signature | iPhone と Server で byte 一致 |
| challenge nonce | 32 byte random、`pending` API レスポンスで返却 | リプレイ不可 |
| WS | 別プロセスの ws + HTTP `/publish` ブリッジ | API ルートから cross-process で push |
| APNs | `apn` パッケージ token auth (.p8)、env なければ console | 開発が止まらない |
| メール | Resend HTTP API、API key なければ console | 同上 |

## 実機テストの導線

実機 iPhone で push まで通すには Apple Developer Program ($99/年) が必要です。

1. [docs/apple-setup.md](docs/apple-setup.md) — App ID 登録 / APNs .p8 取得 / Team ID / Xcode 実機ビルド
2. [docs/ngrok-setup.md](docs/ngrok-setup.md) — 実機からローカル dev サーバに到達できる URL の作り方

完了後の `motion-key-web/.env`:

```env
APNS_KEY_ID="ABC1234567"
APNS_TEAM_ID="DEF8901234"
APNS_BUNDLE_ID="com.gil.MotionKeyApp"
APNS_KEY_PATH="/Users/you/.secrets/motionkey/AuthKey_ABC1234567.p8"
APNS_PRODUCTION=false    # Xcode/sandbox は false、App Store/TestFlight は true
RESEND_API_KEY="re_..."  # 任意。空ならメールはコンソールに出る
APP_BASE_URL="https://abcd-1-2-3-4.ngrok-free.app"
```

これらがすべて埋まると `lib/apns.ts` が実 APNs に投げ、`lib/email.ts` が Resend で実送信します。

## dev コマンドチートシート

```sh
# 全 dev サービス
./dev.sh

# 個別
docker compose up -d / down / down -v
cd motion-key-web
  npm run dev / build / start
  npm run ws
  npm run db:migrate / db:seed / db:studio
  npm run e2e         # 全 12 step スモーク
  npm run apns:smoke  # .p8 + APNS_* env の検証 (push は送らない)

# iOS
xcodegen generate
xcodebuild -project MotionKeyApp.xcodeproj -scheme MotionKeyApp \
  -destination 'platform=iOS Simulator,name=iPhone 17,OS=26.0.1' \
  -configuration Debug build CODE_SIGNING_ALLOWED=NO

# DB を完全に作り直す (data 消える)
cd motion-key-web && PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION="yes" \
  npx prisma migrate reset --force
```

## ライブラリ化に向けた設計

最終的に他の Web サービスが `npm install` するだけで Motion Key を 2FA として組み込めるようにしたい。iOS アプリは Google Authenticator と同じく **1 つで複数 RP を扱える Authenticator** として独立配布する。

### ホスト Web 側に渡す責任分担

| 責任 | RP（ホストアプリ）| Motion Key ライブラリ |
|---|---|---|
| ユーザーモデル (id, email, password) | ✅ 持つ | ❌ 触らない |
| セッション / 認証 cookie | ✅ 持つ | ❌ 触らない |
| **2FA accounts / challenges / enrollment tokens** | ❌ | ✅ 自分の表で管理 |
| QR / メール / Push | ❌ | ✅ |
| iOS との API 契約 | ❌ | ✅ 全部 |

ホストは **ユーザーが誰か** を知らせるだけ。残りは全部ライブラリが面倒を見る。

### 公開する想定のパッケージ

```
@motion-key/core         types + canonicalize + Ed25519 verify (Node + Edge 動作)
@motion-key/server       Next.js / Express ルートファクトリ + Prisma schema fragment
                         + APNs ドライバ + Email ドライバ
@motion-key/react        <EnrollmentPanel> / <WaitingApproval> / useMotionKeyAuth()
```

iOS アプリ (`MotionKeyApp/`) は別配布。Authenticator は 1 つで全 RP を相手にする。

### 統合の見え方（目標）

```ts
// app/api/motion-key/[...path]/route.ts
import { createMotionKeyHandlers } from "@motion-key/server";
import { auth } from "@/lib/your-auth";        // ← ホスト側の既存セッション
import { prisma } from "@/lib/db";

const handlers = createMotionKeyHandlers({
  prisma,                                      // ← ホストの Prisma
  getCurrentUser: async (req) => auth(req),    // ← ホスト基準のユーザー解決
  serviceName: process.env.APP_NAME,           // ← なければ auto-fetch
  baseURL: process.env.APP_BASE_URL!,
  apns: { keyId, teamId, bundleId, keyPath },
  email: { provider: "resend", apiKey, from },
});

export const GET = handlers.GET;
export const POST = handlers.POST;
```

```tsx
// app/settings/2fa/page.tsx
import { EnrollmentPanel } from "@motion-key/react";
export default () => <EnrollmentPanel apiPath="/api/motion-key" />;
```

```tsx
// app/login/page.tsx の中の 2FA 待ち
import { WaitingApproval } from "@motion-key/react";
<WaitingApproval challengeId={cid} onApproved={...} />
```

### 今のコードがすでに守っていること（移行が痛くない理由）

- ✅ `lib/*` は Next.js への hard 依存ほぼなし（`next/server` の `NextResponse` を返すのは route 層だけ）
- ✅ ユーザーモデルとの結合点は `User { id, email, motionKeyAccounts[] }` の最小スキーマ
- ✅ サービス名は `getServiceName()` 1 箇所で解決済み → ホストの `APP_NAME` か `<title>` から自動取得（[lib/service-info.ts](motion-key-web/lib/service-info.ts)）
- ✅ APNs / Email は env-key の有無で console fallback → ライブラリ初期化時のオプションに置き換えやすい
- ✅ iOS 側は `Account.serviceBaseURL` を保持しているので、enrollment 完了時にホストごとの URL が刻まれる（multi-RP は完全動作する設計）

### 残っている移行作業（順序付き）

1. **Prisma スキーマを切り出し** — `motion_key_*` テーブルだけを別ファイル `prisma/motion-key.prisma` に分けて `prisma:merge` できる形にする
2. **route ファクトリ化** — 今 `app/api/2fa/*` と `app/api/mobile/*` にある実装を `createMotionKeyHandlers(config)` に集約。`route.ts` は薄い委譲だけ
3. **session 抽象化** — 今 `lib/session.ts` が cookie に直接触ってるのを `getCurrentUser(req)` interface に
4. **APNs / Email をプラグイン化** — `interface PushProvider { send(...) }` / `interface EmailProvider { send(...) }` に
5. **packages/ レイアウトへ分離** — pnpm workspaces で `@motion-key/{core,server,react}` に分割
6. **デモアプリは `apps/demo/`** に移して example として残す
7. **npm publish** — 各 package に README + 型定義 + CHANGELOG

各ステップは独立で動かせる（ホストとの統合 API を変えずに進められる）。「やる」と決めたら 1→2→3 の順で 1 PR ずつ進めるのがおすすめ。

## 既知の未完成 / TODO

- **mobile API の per-request 署名** — 現状 `x-account-id` ヘッダのみ。盗まれると pending list 取得 + reject が可能（approve は署名必須なので OK）。チャレンジ式にする予定
- **Universal Link** — custom URL scheme のみ実装。未インストール時の Web フォールバックが欲しければ `apple-app-site-association` を配信する
- **複数 RP の検証** — 設計上は対応済みだが、デモ用 RP が 1 つしかない
- **失敗時 UX** — 通信エラー時のリトライ動線は最小限
- **テスト** — E2E は 1 本だけ。コア lib のユニットテストは未

## ライセンス

ToDo
