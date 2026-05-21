// APNs push notifications via the `apn` package using token-based auth.
//
// Requirements to actually deliver pushes:
//   APNS_KEY_ID      — 10-char id of your APNs auth key in Apple Developer Portal
//   APNS_TEAM_ID     — 10-char Apple team id
//   APNS_BUNDLE_ID   — bundle id of the iOS app (e.g. com.gil.MotionKeyApp)
//   APNS_KEY_PATH    — path to the AuthKey_<KEY_ID>.p8 file
//   APNS_PRODUCTION  — "true" to use Apple's prod endpoint (App Store builds);
//                       leave "false" for Xcode/dev builds.
//
// See docs/apple-setup.md for step-by-step.
//
// When any of those env vars are missing, we fall back to logging the payload
// to console — so the rest of the flow keeps working without an Apple Dev account.

import * as apn from "apn";

export type PushApprovalPayload = {
  pushToken: string;
  /** The MotionKeyAccount we're pushing to. iOS uses this to route the tap
   * to the right enrolled account when there are multiple. */
  accountId: string;
  challengeId: string;
  serviceName: string;
  browser: string;
  os: string;
};

type Config = {
  keyId: string;
  teamId: string;
  bundleId: string;
  keyPath: string;
  production: boolean;
};

const loadConfig = (): Config | null => {
  const keyId = process.env.APNS_KEY_ID;
  const teamId = process.env.APNS_TEAM_ID;
  const bundleId = process.env.APNS_BUNDLE_ID;
  const keyPath = process.env.APNS_KEY_PATH;
  if (!keyId || !teamId || !bundleId || !keyPath) return null;
  return {
    keyId,
    teamId,
    bundleId,
    keyPath,
    production: String(process.env.APNS_PRODUCTION ?? "false") === "true",
  };
};

let provider: apn.Provider | null = null;
const getProvider = (cfg: Config) => {
  if (provider) return provider;
  provider = new apn.Provider({
    token: {
      key: cfg.keyPath,
      keyId: cfg.keyId,
      teamId: cfg.teamId,
    },
    production: cfg.production,
  });
  return provider;
};

export const sendApprovalPush = async (
  payload: PushApprovalPayload,
): Promise<{ delivered: boolean }> => {
  const cfg = loadConfig();
  if (!cfg) {
    console.log("[apns:stub] would push", payload);
    return { delivered: true };
  }

  const note = new apn.Notification();
  note.alert = {
    title: "ログイン承認",
    body: `${payload.serviceName} へのログインを承認してください`,
  };
  note.topic = cfg.bundleId;
  note.sound = "default";
  // The iOS app reads this dict on receipt to route to the right challenge.
  note.payload = {
    accountId: payload.accountId,
    challengeId: payload.challengeId,
    serviceName: payload.serviceName,
    browser: payload.browser,
    os: payload.os,
  };
  // The @types/apn types are missing pushType; the runtime accepts it.
  // Use a typed cast so we set the apns-push-type header for iOS 13+.
  (note as unknown as { pushType: string }).pushType = "alert";

  try {
    const provider = getProvider(cfg);
    const result = await provider.send(note, payload.pushToken);
    const tokenPreview = payload.pushToken.slice(0, 8) + "…" + payload.pushToken.slice(-8);
    if (result.failed.length > 0) {
      const failures = result.failed.map((f) => ({
        device: tokenPreview,
        status: f.status,
        // node-apn surfaces Apple's reason string here when present
        reason: (f.response as { reason?: string } | undefined)?.reason ?? null,
        error: f.error ? String(f.error) : null,
      }));
      console.warn(
        `[apns] send failed (bundle=${cfg.bundleId}, prod=${cfg.production}):`,
        JSON.stringify(failures),
      );
      return { delivered: false };
    }
    console.log(
      `[apns] sent OK (challenge=${payload.challengeId}, device=${tokenPreview})`,
    );
    return { delivered: true };
  } catch (e) {
    console.error("[apns] send error:", e);
    return { delivered: false };
  }
};
