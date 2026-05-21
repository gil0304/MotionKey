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
  nonce: string; // one-time, signed by the iPhone alongside the other fields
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
  timestamp: number; // ms epoch, the same value the iPhone signed with
  motionResult: MotionResult;
  signature: string; // base64
};

export type ApproveResponse = {
  status: "approved";
};

export type RejectRequest = {
  challengeId: string;
  accountId: string;
};

export type RejectResponse = {
  status: "rejected";
};

/**
 * The payload the iPhone canonicalizes (JSON with sorted keys) and signs with
 * its per-account Ed25519 private key. The server reconstructs the same
 * payload and verifies against the account's public key.
 */
export type SignedPayload = {
  accountId: string;
  challengeId: string;
  motionPattern: MotionPattern;
  nonce: string;
  timestamp: number;
  userId: string;
};
