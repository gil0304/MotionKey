// Push notification provider abstraction. Library ships APNs + Console;
// hosts can implement their own (e.g. FCM for Android, OneSignal, etc.)
// against this interface.

export type PushApprovalPayload = {
  /** APNs device token (hex). */
  pushToken: string;
  /** MotionKeyAccount id — included so the iOS notification handler can route. */
  accountId: string;
  challengeId: string;
  serviceName: string;
  browser: string;
  os: string;
};

export interface PushProvider {
  /** Returns true if the push was accepted by the provider. */
  send(payload: PushApprovalPayload): Promise<{ delivered: boolean }>;
}

/** No-op fallback used during local development. Logs to stdout. */
export class ConsolePushProvider implements PushProvider {
  async send(payload: PushApprovalPayload): Promise<{ delivered: boolean }> {
    console.log("[push:console]", JSON.stringify(payload));
    return { delivered: true };
  }
}
