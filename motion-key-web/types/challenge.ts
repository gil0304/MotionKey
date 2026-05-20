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
  deviceId: string;
  timestamp: number; // ms epoch, the same value the iPhone signed with
  motionResult: MotionResult;
  signature: string; // base64
};

export type ApproveResponse = {
  status: "approved";
};

export type RejectRequest = {
  challengeId: string;
  deviceId: string;
};

export type RejectResponse = {
  status: "rejected";
};

export type SignedPayload = {
  challengeId: string;
  nonce: string;
  userId: string;
  deviceId: string;
  timestamp: number;
  motionPattern: MotionPattern;
};
