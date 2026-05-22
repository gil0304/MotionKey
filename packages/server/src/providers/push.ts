export type PushApprovalPayload = {
  pushToken: string;
  accountId: string;
  challengeId: string;
  serviceName: string;
  browser: string;
  os: string;
};

export interface PushProvider {
  send(payload: PushApprovalPayload): Promise<{ delivered: boolean }>;
}

/** No-op fallback used during local development. Logs to stdout. */
export class ConsolePushProvider implements PushProvider {
  async send(payload: PushApprovalPayload): Promise<{ delivered: boolean }> {
    console.log("[push:console]", JSON.stringify(payload));
    return { delivered: true };
  }
}
