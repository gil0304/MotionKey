// 2FA enrollment: iPhone scans a QR (or opens an email link) which contains a
// short-lived single-use token. iPhone fetches /enroll/info to confirm what
// it's about to enroll into, then POSTs /enroll/complete with a freshly
// generated Ed25519 public key and (optionally) a push token.

export type EnrollmentStatus = "pending" | "completed" | "expired" | "cancelled";

export type EnrollStartRequest = {
  /** If true, also email the enrollment link to the user. */
  sendEmail?: boolean;
};

export type EnrollStartResponse = {
  token: string;
  enrollmentURL: string; // motionkey://enroll?token=...&base=...
  qrDataURL: string; // PNG data: URL for inline <img>
  expiresAt: string; // ISO
  emailed: boolean;
};

export type EnrollInfoResponse = {
  // Used by the iPhone to show "Add account: email@example.com on motionkey.local"
  // before asking for Face ID confirmation.
  serviceName: string;
  userEmail: string;
  expiresAt: string;
};

export type EnrollCompleteRequest = {
  token: string;
  /** User-chosen label for this enrollment, e.g. "Ryogo's iPhone". */
  label: string;
  /** base64 raw Ed25519 public key (32 bytes). */
  publicKey: string;
  /** Optional APNs device token (hex). */
  pushToken?: string;
};

export type EnrollCompleteResponse = {
  accountId: string;
  userId: string;
  userEmail: string;
  serviceName: string;
  serviceBaseURL: string;
};

export type AccountDTO = {
  id: string;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
  hasPushToken: boolean;
};

export type AccountsListResponse = {
  accounts: AccountDTO[];
};
