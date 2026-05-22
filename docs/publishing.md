# npm publish 手順

`@motion-key/{core,server,react}` の 3 パッケージを npm に公開する手順。

## 一度だけやる

1. **npm の Organization を取る**
   - https://www.npmjs.com/org/create で `motion-key` という org を作る（無料）
   - もし `motion-key` が既に取られていたら、`@<your-org>/{core,server,react}` のように rename する：
     ```sh
     # rename all package.json + cross-references
     find packages apps -name package.json -exec \
       sed -i '' 's|"@motion-key/|"@your-org/|g' {} \;
     find packages apps -name '*.ts' -o -name '*.tsx' -exec \
       sed -i '' 's|@motion-key/|@your-org/|g' {} \;
     ```

2. **npm にログイン**
   ```sh
   npm login
   ```

3. **2FA を有効化**（org の設定で「Require 2FA for publishing」推奨）

## 毎回の release

```sh
# 1. CHANGELOG.md を更新
# 2. version を bump (例: 0.1.0 → 0.1.1)
pnpm -r --filter './packages/*' exec npm version patch --no-git-tag-version

# 3. ビルド + tarball ドライラン
pnpm clean && pnpm build && pnpm pack:dry
#   → /tmp/mk-packs/ に 3 つの .tgz が並ぶので中身を確認
ls -la /tmp/mk-packs/
tar -tzf /tmp/mk-packs/motion-key-server-*.tgz

# 4. 公開
pnpm release
#   = pnpm -r --filter './packages/*' publish --access public --no-git-checks
#   prepublishOnly で各 package が自動 build → dist/ → publishConfig が
#   main/types を dist にスワップして公開される
```

公開順序は依存順 (`core` → `server` / `react`)、pnpm が解決してくれる。

## ハマりどころ

- **`workspace:*` がそのまま published される心配**: pnpm publish は workspace 依存を自動で `^0.1.0` のような実バージョンに書き換える。tarball 内の package.json を `tar -xzOf .tgz package/package.json` で確認できる。
- **`apn` が peer dep optional**: 入れない consumer でも server が動く（ConsolePushProvider にフォールバック）。
- **Prisma 6 のスキーマフラグメント**: consumer は `prisma/schema/` 配下にコピーするだけ。`previewFeatures` は不要（GA）。
