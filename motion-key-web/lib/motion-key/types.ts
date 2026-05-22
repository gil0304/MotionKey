import type { PrismaClient } from "@prisma/client";
import type { PushProvider } from "./providers/push";
import type { EmailProvider } from "./providers/email";
import type { ChallengeEvent } from "../websocket";

/**
 * Minimum shape of "who is making this request" the library needs to know.
 * Host's auth is opaque — it can be cookie + JWT, Bearer, session table,
 * Auth.js, whatever — as long as the resolver returns one of these.
 */
export type MotionKeyUser = {
  id: string;
  email: string;
};

/**
 * Everything the library needs from the host application.
 *
 * The host owns: prisma, user authentication, the User model.
 * The library owns: motion_key_accounts, enrollment_tokens, challenges,
 *                   QR + email enrollment delivery, APNs push, signature
 *                   verification, and the iOS-facing HTTP routes.
 */
export type MotionKeyConfig = {
  /** Host's PrismaClient. Must include the motion-key.prisma fragment. */
  prisma: PrismaClient;
  /** Public base URL the iPhone uses to reach this RP (e.g. https://example.com). */
  baseURL: string;
  /**
   * What the iPhone should call this RP. Falls back to fetching
   * <meta name="application-name"> / <title> from baseURL, then to the
   * `host` header.
   */
  serviceName?: string;
  /** Login challenge lifetime. Default 120s. */
  challengeTTLSeconds?: number;
  /** Enrollment token lifetime. Default 600s. */
  enrollmentTTLSeconds?: number;
  /** Required: where to send push notifications. Use ConsolePushProvider for dev. */
  push: PushProvider;
  /** Optional: enrollment can be emailed in addition to QR. */
  email?: EmailProvider;
  /** How to identify the host user behind a request. Required for /enroll/* and /accounts/* . */
  getCurrentUser: (req: Request) => Promise<MotionKeyUser | null>;
  /** Optional WS publish hook. If omitted, in-process pub/sub still works. */
  publish?: (event: ChallengeEvent) => Promise<void>;
};

/** Internal context passed to every handler. */
export type MotionKeyContext = {
  config: MotionKeyConfig;
};
