// End-to-end smoke test for the whole flow without a real iPhone.
// Run with: `npx tsx scripts/e2e.ts`
//
// Requires:
//   - Postgres up (`docker compose up -d` from repo root)
//   - `npm run dev` running on http://localhost:3000
//   - `npm run ws`  running on ws://localhost:4001
//   - A seeded user (user@example.com / password) — see prisma/seed.ts
//
// What it does:
//   1. POST /api/auth/login                     → JWT
//   2. Generate Ed25519 keypair
//   3. POST /api/devices/register               → deviceId
//   4. POST /api/auth/login/start               → challengeId
//   5. open WebSocket on /?cid=<challengeId>
//   6. GET  /api/mobile/challenges/pending      → nonce
//   7. Sign canonical payload with private key
//   8. POST /api/mobile/challenges/approve      → "approved"
//   9. wait for "login:approved" on the WebSocket
//  10. GET  /api/auth/login/status              → "approved"

import { generateKeyPairSync, sign as cryptoSign } from "node:crypto";
import WebSocket from "ws";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const WS_BASE = process.env.E2E_WS_URL ?? "ws://localhost:4001";
const EMAIL = process.env.E2E_EMAIL ?? "user@example.com";
const PASSWORD = process.env.E2E_PASSWORD ?? "password";

const json = async (res: Response) => {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const must = async (res: Response, label: string) => {
  const body = await json(res);
  if (!res.ok) {
    throw new Error(`${label}: HTTP ${res.status} — ${JSON.stringify(body)}`);
  }
  return body;
};

const step = (n: number, label: string) =>
  console.log(`\n[${n}] ${label}`);

const main = async () => {
  // ---- 1. Login ----
  step(1, "POST /api/auth/login");
  const login = await must(
    await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    }),
    "login",
  );
  console.log(`  userId: ${login.userId}`);
  console.log(`  token:  ${login.token.slice(0, 24)}...`);
  const token: string = login.token;
  const userId: string = login.userId;

  // ---- 2. Generate Ed25519 keypair ----
  step(2, "generate Ed25519 keypair");
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const pubDer = publicKey.export({ format: "der", type: "spki" }) as Buffer;
  // Last 32 bytes of SPKI DER are the raw Ed25519 public key.
  const rawPublic = pubDer.subarray(-32);
  const publicKeyB64 = rawPublic.toString("base64");
  console.log(`  publicKey (raw, base64): ${publicKeyB64}`);

  // ---- 3. Register device ----
  step(3, "POST /api/devices/register");
  const reg = await must(
    await fetch(`${BASE}/api/devices/register`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        deviceName: "E2E test iPhone",
        deviceType: "ios",
        publicKey: publicKeyB64,
      }),
    }),
    "register",
  );
  const deviceId: string = reg.deviceId;
  console.log(`  deviceId: ${deviceId}`);

  // ---- 4. Start challenge ----
  step(4, "POST /api/auth/login/start");
  const start = await must(
    await fetch(`${BASE}/api/auth/login/start`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
    }),
    "login/start",
  );
  const challengeId: string = start.challengeId;
  console.log(`  challengeId: ${challengeId}`);

  // ---- 5. Open WebSocket ----
  step(5, `open WebSocket ${WS_BASE}/?cid=${challengeId}`);
  const ws = new WebSocket(`${WS_BASE}/?cid=${encodeURIComponent(challengeId)}`);
  const received: { type: string }[] = [];
  // Register the message listener BEFORE any event can arrive, otherwise
  // EventEmitter drops messages that land before a listener is attached.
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
          reject(
            new Error(
              `WS timeout waiting for ${type}; received=${JSON.stringify(received)}`,
            ),
          ),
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

  // ---- 6. Fetch pending (mobile) ----
  step(6, "GET /api/mobile/challenges/pending");
  const pending = await must(
    await fetch(`${BASE}/api/mobile/challenges/pending`, {
      headers: { "x-device-id": deviceId },
    }),
    "pending",
  );
  const found = pending.challenges.find(
    (c: { challengeId: string }) => c.challengeId === challengeId,
  );
  if (!found) throw new Error(`pending: challenge ${challengeId} not in list`);
  console.log(`  nonce: ${found.nonce}`);

  // ---- 7. Sign canonical payload ----
  step(7, "sign canonical payload");
  const timestamp = Date.now();
  // Keys MUST be alphabetical to match lib/signature.ts#canonicalize.
  const canonical = JSON.stringify({
    challengeId,
    deviceId,
    motionPattern: "turn-right",
    nonce: found.nonce,
    timestamp,
    userId,
  });
  const signature = cryptoSign(null, Buffer.from(canonical, "utf8"), privateKey)
    .toString("base64");
  console.log(`  signature: ${signature.slice(0, 24)}...`);

  // ---- 8. Approve ----
  step(8, "POST /api/mobile/challenges/approve");
  const approve = await must(
    await fetch(`${BASE}/api/mobile/challenges/approve`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-device-id": deviceId,
      },
      body: JSON.stringify({
        challengeId,
        deviceId,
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

  // ---- 9. WS event ----
  step(9, "wait for login:approved on WebSocket");
  await waitFor("login:approved");
  console.log("  received login:approved");
  ws.close();

  // ---- 10. Status check ----
  step(10, "GET /api/auth/login/status");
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
