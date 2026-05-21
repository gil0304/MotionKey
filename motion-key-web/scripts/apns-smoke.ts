// Smoke check that the APNs config loads + the .p8 key parses successfully.
// Does NOT actually send a push (that requires a real device token).
//
// Usage: `npx tsx scripts/apns-smoke.ts`

import "dotenv/config";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import * as apn from "apn";

const required = ["APNS_KEY_ID", "APNS_TEAM_ID", "APNS_BUNDLE_ID", "APNS_KEY_PATH"];
const missing = required.filter((k) => !process.env[k]);
if (missing.length > 0) {
  console.error(`✗ missing env: ${missing.join(", ")}`);
  console.error("  (fill in motion-key-web/.env — see docs/apple-setup.md)");
  process.exit(1);
}

const keyPath = resolve(process.cwd(), process.env.APNS_KEY_PATH!);
if (!existsSync(keyPath)) {
  console.error(`✗ APNS_KEY_PATH does not exist: ${keyPath}`);
  console.error("  (path is resolved relative to where you run this script)");
  process.exit(1);
}
console.log(`✓ key file exists: ${keyPath}`);

try {
  const provider = new apn.Provider({
    token: {
      key: keyPath,
      keyId: process.env.APNS_KEY_ID!,
      teamId: process.env.APNS_TEAM_ID!,
    },
    production: String(process.env.APNS_PRODUCTION ?? "false") === "true",
  });
  console.log(`✓ apn.Provider created for bundle ${process.env.APNS_BUNDLE_ID}`);
  console.log(`  endpoint: ${process.env.APNS_PRODUCTION === "true" ? "production" : "sandbox"}`);
  provider.shutdown();
} catch (e) {
  console.error("✗ failed to create apn.Provider:", e);
  process.exit(1);
}

console.log("\n✅ APNs config OK. Real send still needs a device token from the iOS app.");
