// APNs implementation of PushProvider via the `apn` package using token auth.

import * as apn from "apn";
import type { PushProvider, PushApprovalPayload } from "./push";

export type APNsConfig = {
  /** Apple Developer "Key ID" (10 chars). */
  keyId: string;
  /** Apple Developer "Team ID" (10 chars). */
  teamId: string;
  /** App's Bundle ID (e.g. com.gil.MotionKeyApp). */
  bundleId: string;
  /** Filesystem path to the AuthKey_XXXXXXXXXX.p8 file. */
  keyPath: string;
  /** true for App Store / TestFlight builds; false (default) for Xcode dev builds. */
  production?: boolean;
};

export class APNsPushProvider implements PushProvider {
  private provider: apn.Provider;
  constructor(private readonly cfg: APNsConfig) {
    this.provider = new apn.Provider({
      token: { key: cfg.keyPath, keyId: cfg.keyId, teamId: cfg.teamId },
      production: cfg.production ?? false,
    });
  }

  async send(payload: PushApprovalPayload): Promise<{ delivered: boolean }> {
    const note = new apn.Notification();
    note.alert = {
      title: "ログイン承認",
      body: `${payload.serviceName} へのログインを承認してください`,
    };
    note.topic = this.cfg.bundleId;
    note.sound = "default";
    note.payload = {
      accountId: payload.accountId,
      challengeId: payload.challengeId,
      serviceName: payload.serviceName,
      browser: payload.browser,
      os: payload.os,
    };
    // The @types/apn typings miss pushType; the runtime accepts it.
    (note as unknown as { pushType: string }).pushType = "alert";

    const tokenPreview =
      payload.pushToken.slice(0, 8) + "…" + payload.pushToken.slice(-8);
    try {
      const result = await this.provider.send(note, payload.pushToken);
      if (result.failed.length > 0) {
        const failures = result.failed.map((f) => ({
          device: tokenPreview,
          status: f.status,
          reason: (f.response as { reason?: string } | undefined)?.reason ?? null,
          error: f.error ? String(f.error) : null,
        }));
        console.warn(
          `[apns] send failed (bundle=${this.cfg.bundleId}, prod=${this.cfg.production ?? false}):`,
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
  }
}

/**
 * Convenience: build an APNs provider from env vars. Returns null when any
 * required env is missing — caller should fall back to ConsolePushProvider.
 */
export const apnsProviderFromEnv = (
  env: NodeJS.ProcessEnv = process.env,
): APNsPushProvider | null => {
  const keyId = env.APNS_KEY_ID;
  const teamId = env.APNS_TEAM_ID;
  const bundleId = env.APNS_BUNDLE_ID;
  const keyPath = env.APNS_KEY_PATH;
  if (!keyId || !teamId || !bundleId || !keyPath) return null;
  return new APNsPushProvider({
    keyId,
    teamId,
    bundleId,
    keyPath,
    production: String(env.APNS_PRODUCTION ?? "false") === "true",
  });
};
