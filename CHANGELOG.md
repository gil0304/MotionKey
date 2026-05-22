# Changelog

All notable changes to the Motion Key packages are documented here.
Each package (`@motion-key/core`, `@motion-key/server`, `@motion-key/react`)
follows [Semantic Versioning](https://semver.org/) and starts at `0.1.0`.

## [0.1.0] - Unreleased

### @motion-key/core

- Initial release.
- Wire types for challenges, enrollment, accounts, and the signed payload.
- `canonicalize(payload)` for byte-stable signing.
- `verifySignature(payload, signature, publicKey)` Ed25519 verification.

### @motion-key/server

- Initial release.
- `createMotionKey(config)` factory returning `{ handlers, routes, sdk }`.
- Catch-all dispatcher mountable as a single Next.js route file.
- `getCurrentUser`-based auth boundary so the library never touches the
  host's session cookie / JWT.
- Push providers: `ConsolePushProvider`, `APNsPushProvider`,
  `apnsProviderFromEnv()`.
- Email providers: `ConsoleEmailProvider`, `ResendEmailProvider`,
  `emailProviderFromEnv()`.
- `serviceName` resolution from `APP_NAME` env → `<meta name="application-name">`
  → `<title>` → host header (5-minute cache).
- Prisma schema fragment shipped at `prisma/motion-key.prisma`.

### @motion-key/react

- Initial release.
- `<EnrollmentPanel>` drop-in 2FA enrollment UI (QR + email option).
- `<WaitingApproval>` waiting screen with WebSocket + polling fallback.
- `<KeyholeAnimation>` standalone keyhole/key SVG.
