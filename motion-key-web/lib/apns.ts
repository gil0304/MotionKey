// APNs push notification stub.
// TODO: wire up `@parse/node-apn` or `apn` using APNS_KEY_ID / APNS_TEAM_ID /
//       APNS_BUNDLE_ID / APNS_KEY_PATH from env when going live.

export type PushApprovalPayload = {
  pushToken: string;
  challengeId: string;
  serviceName: string;
  browser: string;
  os: string;
};

export const sendApprovalPush = async (
  payload: PushApprovalPayload,
): Promise<{ delivered: boolean }> => {
  if (process.env.NODE_ENV !== "production") {
    console.log("[apns:stub] would push", payload);
    return { delivered: true };
  }
  // Real implementation goes here. Until then, treat as not delivered in prod
  // so the WS fallback path (challenges/pending) is the source of truth.
  return { delivered: false };
};
