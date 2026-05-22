// End-to-end smoke test for the Authenticator-style flow without a real iPhone.
// Run with: `npx tsx scripts/e2e.ts`
//
// Requires:
//   - Postgres up (`docker compose up -d` from repo root)
//   - `npm run dev` running on http://localhost:3000
//   - `npm run ws`  running on ws://localhost:4001
//   - A seeded user (user@example.com / password) — see prisma/seed.ts
//
// What it does:
//   1. POST /api/auth/signup         → fresh user + Set-Cookie session
//   2. POST /api/2fa/enroll/start    → enrollment token + QR URL
//   3. Generate Ed25519 keypair
//   4. POST /api/2fa/enroll/complete → accountId (consumes the token)
//   5. POST /api/auth/login          → now mode=2fa_required + challengeId
//   6. Open WebSocket on /?cid=<challengeId>
//   7. GET  /api/mobile/challenges/pending → nonce
//   8. Sign canonical payload
//   9. POST /api/mobile/challenges/approve → "approved"
//  10. Wait for login:approved on the WebSocket
//  11. POST /api/auth/login/complete → claims session cookie
//  12. GET  /api/auth/login/status   → "approved"

import { generateKeyPairSync, sign as cryptoSign } from "node:crypto";
import WebSocket from "ws";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const WS_BASE = process.env.E2E_WS_URL ?? "ws://localhost:4001";
// Fresh user each run so the test is hermetic and re-runnable without DB reset.
const EMAIL = process.env.E2E_EMAIL ?? `e2e+${Date.now()}@example.com`;
const PASSWORD = process.env.E2E_PASSWORD ?? "password-e2e";

// Tiny cookie jar so the test can hold a session across requests.
const cookies = new Map<string, string>();
const cookieHeader = () =>
  Array.from(cookies.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
const captureSetCookies = (res: Response) => {
  for (const raw of res.headers.getSetCookie?.() ?? []) {
    const [pair] = raw.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) cookies.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
};

const json = async (res: Response) => {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const must = async (res: Response, label: string) => {
  captureSetCookies(res);
  const body = await json(res);
  if (!res.ok) {
    throw new Error(`${label}: HTTP ${res.status} — ${JSON.stringify(body)}`);
  }
  return body;
};

const authedFetch = (path: string, init: RequestInit = {}) =>
  fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      cookie: cookieHeader(),
    },
  });

const step = (n: number, label: string) =>
  console.log(`\n[${n}] ${label}`);

const main = async () => {
  // ---- 1. Signup (fresh user) ----
  step(1, `POST /api/auth/signup (${EMAIL})`);
  const signup = await must(
    await fetch(`${BASE}/api/auth/signup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    }),
    "signup",
  );
  const userId: string = signup.userId;
  console.log(`  userId: ${userId}`);
  console.log(`  session cookie captured: ${cookies.has("motionkey_session")}`);

  // ---- 2. Start enrollment ----
  step(2, "POST /api/2fa/enroll/start");
  const enroll = await must(
    await authedFetch("/api/2fa/enroll/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sendEmail: false }),
    }),
    "enroll/start",
  );
  console.log(`  token: ${enroll.token.slice(0, 12)}...`);
  console.log(`  url:   ${enroll.enrollmentURL}`);

  // ---- 3. Generate Ed25519 keypair ----
  step(3, "generate Ed25519 keypair");
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const pubDer = publicKey.export({ format: "der", type: "spki" }) as Buffer;
  const rawPublic = pubDer.subarray(-32);
  const publicKeyB64 = rawPublic.toString("base64");
  console.log(`  publicKey (raw, base64): ${publicKeyB64}`);

  // ---- 4. Complete enrollment ----
  step(4, "POST /api/2fa/enroll/complete");
  const complete = await must(
    await fetch(`${BASE}/api/2fa/enroll/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        token: enroll.token,
        label: "E2E test iPhone",
        publicKey: publicKeyB64,
      }),
    }),
    "enroll/complete",
  );
  const accountId: string = complete.accountId;
  console.log(`  accountId: ${accountId}`);

  // ---- 5. Login again (now 2FA required) ----
  // Clear cookies first so the second login doesn't piggyback on the existing session.
  cookies.clear();
  step(5, "POST /api/auth/login (expect mode=2fa_required now)");
  const login2 = await must(
    await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    }),
    "login (after enroll)",
  );
  if (login2.mode !== "2fa_required") {
    throw new Error(`Expected mode=2fa_required but got mode=${login2.mode}`);
  }
  const challengeId: string = login2.challengeId;
  console.log(`  challengeId: ${challengeId}`);
  console.log(
    `  session cookie present?: ${cookies.has("motionkey_session")} (should be false until login/complete)`,
  );

  // ---- 6. Open WebSocket ----
  step(6, `open WebSocket ${WS_BASE}/?cid=${challengeId}`);
  const ws = new WebSocket(`${WS_BASE}/?cid=${encodeURIComponent(challengeId)}`);
  const received: { type: string }[] = [];
  ws.on("message", (data) => {
    try {
      received.push(JSON.parse(data.toString()));
    } catch {
      /* ignore non-JSON */
    }
  });
  const waitFor = (type: string, ms = 5000) =>
    new Promise<void>((resolve, reject) => {
      const seen = () => received.some((e) => e.type === type);
      if (seen()) return resolve();
      const t = setTimeout(
        () =>
          reject(new Error(`WS timeout waiting for ${type}; received=${JSON.stringify(received)}`)),
        ms,
      );
      const onMsg = () => {
        if (seen()) {
          clearTimeout(t);
          ws.off("message", onMsg);
          resolve();
        }
      };
      ws.on("message", onMsg);
    });
  await new Promise<void>((resolve, reject) => {
    ws.once("open", () => resolve());
    ws.once("error", (e) =>
      reject(new Error(`WS connect failed (is \`npm run ws\` running?): ${e.message}`)),
    );
  });
  console.log("  WS connected");

  // ---- 7. Fetch pending (mobile) ----
  step(7, "GET /api/mobile/challenges/pending");
  const pending = await must(
    await fetch(`${BASE}/api/mobile/challenges/pending`, {
      headers: { "x-account-id": accountId },
    }),
    "pending",
  );
  const found = pending.challenges.find(
    (c: { challengeId: string }) => c.challengeId === challengeId,
  );
  if (!found) throw new Error(`pending: challenge ${challengeId} not in list`);
  console.log(`  nonce: ${found.nonce}`);

  // ---- 8. Sign canonical payload ----
  step(8, "sign canonical payload");
  const timestamp = Date.now();
  // Keys MUST be alphabetical to match lib/signature.ts#canonicalize.
  const canonical = JSON.stringify({
    accountId,
    challengeId,
    motionPattern: "turn-right",
    nonce: found.nonce,
    timestamp,
    userId,
  });
  const signature = cryptoSign(null, Buffer.from(canonical, "utf8"), privateKey).toString("base64");
  console.log(`  signature: ${signature.slice(0, 24)}...`);

  // ---- 9. Approve ----
  step(9, "POST /api/mobile/challenges/approve");
  const approve = await must(
    await fetch(`${BASE}/api/mobile/challenges/approve`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-account-id": accountId,
      },
      body: JSON.stringify({
        challengeId,
        accountId,
        timestamp,
        motionResult: {
          pattern: "turn-right",
          success: true,
          rotationAmount: 72,
          durationMs: 1200,
        },
        signature,
      }),
    }),
    "approve",
  );
  console.log(`  status: ${approve.status}`);

  // ---- 10. WS event ----
  step(10, "wait for login:approved on WebSocket");
  await waitFor("login:approved");
  console.log("  received login:approved");
  ws.close();

  // ---- 11. Claim session cookie ----
  step(11, "POST /api/auth/login/complete (claim session cookie)");
  const claimed = await must(
    await fetch(`${BASE}/api/auth/login/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ challengeId }),
    }),
    "login/complete",
  );
  console.log(`  session for: ${claimed.email}`);
  if (!cookies.has("motionkey_session")) {
    throw new Error("login/complete did not set the session cookie");
  }

  // ---- 12. Status check ----
  step(12, "GET /api/auth/login/status");
  const status = await must(
    await fetch(`${BASE}/api/auth/login/status?challengeId=${challengeId}`),
    "status",
  );
  console.log(`  status: ${status.status}`);
  if (status.status !== "approved") {
    throw new Error(`expected approved, got ${status.status}`);
  }

  console.log("\n✅ E2E PASSED");
};

main().catch((e) => {
  console.error("\n❌ E2E FAILED");
  console.error(e);
  process.exit(1);
});
