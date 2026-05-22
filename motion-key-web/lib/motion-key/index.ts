// The Motion Key 2FA library.
//
// Usage from a host Next.js app:
//
//   import { createMotionKey, APNsPushProvider, ConsoleEmailProvider } from "@/lib/motion-key";
//   import { prisma } from "@/lib/db";
//   import { getSession } from "@/lib/session";
//   import { publish } from "@/lib/websocket";
//
//   export const motionKey = createMotionKey({
//     prisma,
//     baseURL: process.env.APP_BASE_URL!,
//     push: apnsProviderFromEnv() ?? new ConsolePushProvider(),
//     email: emailProviderFromEnv(),
//     getCurrentUser: async () => {
//       const s = await getSession();
//       return s ? { id: s.userId, email: s.email } : null;
//     },
//     publish,
//   });
//
//   // mount routes:
//   //   GET  /api/motion-key/...      → motionKey.handlers.GET
//   //   POST /api/motion-key/...      → motionKey.handlers.POST
//   //   DELETE /api/motion-key/...    → motionKey.handlers.DELETE
//   //
//   // in your login flow:
//   //   if (await motionKey.sdk.isUserEnrolled(user.id)) {
//   //     const { challengeId } = await motionKey.sdk.createChallenge({ userId });
//   //     await motionKey.sdk.sendChallengePush(challengeId, { browser, os });
//   //   }

import {
  accountDelete,
  accountsList,
} from "./handlers/accounts";
import {
  enrollComplete,
  enrollInfo,
  enrollStart,
} from "./handlers/enroll";
import {
  approve,
  pending,
  pushTokenUpdate,
  reject,
  status as challengeStatus,
} from "./handlers/mobile";
import { createSDK } from "./sdk";
import type { MotionKeyConfig, MotionKeyContext } from "./types";

export type { MotionKeyConfig, MotionKeyUser, MotionKeyContext } from "./types";
export type { PushProvider, PushApprovalPayload } from "./providers/push";
export { ConsolePushProvider } from "./providers/push";
export type { APNsConfig } from "./providers/push-apn";
export { APNsPushProvider, apnsProviderFromEnv } from "./providers/push-apn";
export type { EmailMessage, EmailProvider } from "./providers/email";
export {
  ConsoleEmailProvider,
  ResendEmailProvider,
  emailProviderFromEnv,
} from "./providers/email";
export type { MotionKeySDK, ApprovedChallenge, CreatedChallenge } from "./sdk";

const notFound = () =>
  new Response(JSON.stringify({ error: "not found" }), {
    status: 404,
    headers: { "content-type": "application/json" },
  });

/**
 * Catch-all dispatcher. Mount at `app/api/motion-key/[...path]/route.ts`.
 * Maps the path segments to a specific handler. Returns 404 for anything
 * the library doesn't own.
 *
 *   POST   /enroll/start
 *   GET    /enroll/info?token=...
 *   POST   /enroll/complete
 *   GET    /accounts
 *   DELETE /accounts/:id
 *   POST   /mobile/push-token         (x-account-id)
 *   GET    /mobile/challenges/pending (x-account-id)
 *   POST   /mobile/challenges/approve (x-account-id)
 *   POST   /mobile/challenges/reject  (x-account-id)
 *   GET    /challenges/status?challengeId=...
 */
function dispatch(
  req: Request,
  method: string,
  segments: string[],
  ctx: MotionKeyContext,
): Promise<Response> {
  const path = segments.join("/");
  switch (`${method} ${path}`) {
    case "POST enroll/start":
      return enrollStart(req, ctx);
    case "GET enroll/info":
      return enrollInfo(req, ctx);
    case "POST enroll/complete":
      return enrollComplete(req, ctx);
    case "GET accounts":
      return accountsList(req, ctx);
    case "POST mobile/push-token":
      return pushTokenUpdate(req, ctx);
    case "GET mobile/challenges/pending":
      return pending(req, ctx);
    case "POST mobile/challenges/approve":
      return approve(req, ctx);
    case "POST mobile/challenges/reject":
      return reject(req, ctx);
    case "GET challenges/status":
      return challengeStatus(req, ctx);
  }
  // accounts/:id (DELETE) — single dynamic segment.
  if (method === "DELETE" && segments[0] === "accounts" && segments.length === 2) {
    return accountDelete(req, ctx, segments[1]);
  }
  return Promise.resolve(notFound());
}

type NextCatchAllParams = { path: string[] };
type NextContext = { params: Promise<NextCatchAllParams> };

const makeHandler =
  (method: string, ctx: MotionKeyContext) =>
  async (req: Request, next: NextContext): Promise<Response> => {
    const { path } = await next.params;
    return dispatch(req, method, path ?? [], ctx);
  };

export function createMotionKey(config: MotionKeyConfig) {
  const ctx: MotionKeyContext = { config };
  /**
   * Individually-named handlers — for hosts that prefer one route file per
   * endpoint. Each takes a plain Web Request and returns a Web Response,
   * so it works in Next.js (Route Handlers), Hono, Bun, Cloudflare Workers,
   * etc. without modification.
   */
  const routes = {
    enrollStart: (req: Request) => enrollStart(req, ctx),
    enrollInfo: (req: Request) => enrollInfo(req, ctx),
    enrollComplete: (req: Request) => enrollComplete(req, ctx),
    accountsList: (req: Request) => accountsList(req, ctx),
    accountDelete: (req: Request, id: string) => accountDelete(req, ctx, id),
    pushTokenUpdate: (req: Request) => pushTokenUpdate(req, ctx),
    pending: (req: Request) => pending(req, ctx),
    approve: (req: Request) => approve(req, ctx),
    reject: (req: Request) => reject(req, ctx),
    challengeStatus: (req: Request) => challengeStatus(req, ctx),
  };
  return {
    /** Catch-all handlers for `app/api/motion-key/[...path]/route.ts`. */
    handlers: {
      GET: makeHandler("GET", ctx),
      POST: makeHandler("POST", ctx),
      DELETE: makeHandler("DELETE", ctx),
    },
    routes,
    sdk: createSDK(ctx),
  };
}

export type MotionKey = ReturnType<typeof createMotionKey>;
