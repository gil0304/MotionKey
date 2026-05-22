import type { PrismaClient } from "@prisma/client";
import type { PushProvider } from "./providers/push";
import type { EmailProvider } from "./providers/email";

export type MotionKeyUser = {
  id: string;
  email: string;
};

export type ChallengeEvent =
  | { type: "login:pending"; challengeId: string }
  | { type: "login:phone_opened"; challengeId: string }
  | { type: "login:motion_started"; challengeId: string }
  | { type: "login:motion_progress"; challengeId: string; progress: number }
  | { type: "login:approved"; challengeId: string }
  | { type: "login:rejected"; challengeId: string }
  | { type: "login:expired"; challengeId: string };

export type MotionKeyConfig = {
  /** Host's PrismaClient. Must include the motion-key.prisma fragment. */
  prisma: PrismaClient;
  /** Public base URL the iPhone uses to reach this RP. */
  baseURL: string;
  /** What the iPhone calls this RP. Defaults to fetching <title> / host. */
  serviceName?: string;
  /** Login challenge lifetime. Default 120s. */
  challengeTTLSeconds?: number;
  /** Enrollment token lifetime. Default 600s. */
  enrollmentTTLSeconds?: number;
  push: PushProvider;
  email?: EmailProvider;
  /** Resolve "who is making this request". Required for /enroll/* + /accounts/*. */
  getCurrentUser: (req: Request) => Promise<MotionKeyUser | null>;
  /** Optional WS publish hook (host can in-process / Redis / HTTP bridge). */
  publish?: (event: ChallengeEvent) => Promise<void>;
};

export type MotionKeyContext = { config: MotionKeyConfig };
