// Wire types shared between server, react components, and the iOS app.
// Anything that crosses a network boundary or persistence boundary
// belongs here so all three corners agree on shape.

// ─── Challenge ──────────────────────────────────────────────────────────

export type ChallengeStatus =
  | "pending"
  | "opened"
  | "approved"
  | "rejected"
  | "expired";

export type MotionPattern = "turn-right";

export type MotionResult = {
  pattern: MotionPattern;
  success: boolean;
  startAngle?: number;
  endAngle?: number;
  rotationAmount: number;
  durationMs: number;
};

export type PendingChallengeDTO = {
  challengeId: string;
  /** one-time, signed by the iPhone alongside the other fields */
  nonce: string;
  serviceName: string;
  browser: string;
  os: string;
  createdAt: string;
  expiresAt: string;
};

export type PendingChallengesResponse = {
  challenges: PendingChallengeDTO[];
};

export type ApproveRequest = {
  challengeId: string;
  accountId: string;
  /** ms epoch, the same value the iPhone signed with */
  timestamp: number;
  motionResult: MotionResult;
  /** base64-encoded raw Ed25519 signature */
  signature: string;
};

export type ApproveResponse = { status: "approved" };

export type RejectRequest = {
  challengeId: string;
  accountId: string;
};

export type RejectResponse = { status: "rejected" };

/**
 * The payload the iPhone canonicalizes (JSON with sorted keys) and signs
 * with its per-account Ed25519 private key. The server reconstructs the
 * same payload and verifies against the account's public key.
 */
export type SignedPayload = {
  accountId: string;
  challengeId: string;
  motionPattern: MotionPattern;
  nonce: string;
  timestamp: number;
  userId: string;
};

// ─── Enrollment ─────────────────────────────────────────────────────────

export type EnrollmentStatus = "pending" | "completed" | "expired" | "cancelled";

export type EnrollStartRequest = {
  /** If true, also email the enrollment link to the user. */
  sendEmail?: boolean;
};

export type EnrollStartResponse = {
  token: string;
  /** motionkey://enroll?token=...&base=... */
  enrollmentURL: string;
  /** PNG data: URL for inline <img> */
  qrDataURL: string;
  expiresAt: string;
  emailed: boolean;
};

export type EnrollInfoResponse = {
  serviceName: string;
  userEmail: string;
  expiresAt: string;
};

export type EnrollCompleteRequest = {
  token: string;
  label: string;
  /** base64 raw Ed25519 public key (32 bytes) */
  publicKey: string;
  /** Optional APNs device token (hex) */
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

// ─── Status (used by waiting screens / polling) ─────────────────────────

export type LoginStatusResponse = { status: ChallengeStatus };
