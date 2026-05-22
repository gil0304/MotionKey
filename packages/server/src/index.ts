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
  challengeById,
  pending,
  pushTokenUpdate,
  reject,
  status as challengeStatus,
} from "./handlers/mobile";
import { createSDK } from "./sdk";
import type { MotionKeyConfig, MotionKeyContext } from "./types";

// Public re-exports
export type {
  ChallengeEvent,
  MotionKeyConfig,
  MotionKeyContext,
  MotionKeyUser,
} from "./types";
export type { PushApprovalPayload, PushProvider } from "./providers/push";
export { ConsolePushProvider } from "./providers/push";
export type { APNsConfig } from "./providers/push-apn";
export { APNsPushProvider, apnsProviderFromEnv } from "./providers/push-apn";
export type { EmailMessage, EmailProvider } from "./providers/email";
export { ConsoleEmailProvider } from "./providers/email";
export { ResendEmailProvider, emailProviderFromEnv } from "./providers/email-resend";
export type { CreatedChallenge, ApprovedChallenge, MotionKeySDK } from "./sdk";
// Re-export wire types from @motion-key/core so hosts only need one import
// if they want.
export type {
  AccountDTO,
  AccountsListResponse,
  ApproveRequest,
  ApproveResponse,
  ChallengeStatus,
  EnrollCompleteRequest,
  EnrollCompleteResponse,
  EnrollInfoResponse,
  EnrollStartRequest,
  EnrollStartResponse,
  LoginStatusResponse,
  MotionPattern,
  MotionResult,
  PendingChallengeDTO,
  PendingChallengesResponse,
  RejectRequest,
  RejectResponse,
  SignedPayload,
} from "@motion-key/core";
export { canonicalize, verifySignature } from "@motion-key/core";

const notFound = () =>
  new Response(JSON.stringify({ error: "not found" }), {
    status: 404,
    headers: { "content-type": "application/json" },
  });

function dispatch(
  req: Request,
  method: string,
  segments: string[],
  ctx: MotionKeyContext,
): Promise<Response> {
  const path = segments.join("/");
  switch (`${method} ${path}`) {
    case "POST enroll/start":              return enrollStart(req, ctx);
    case "GET enroll/info":                return enrollInfo(req, ctx);
    case "POST enroll/complete":           return enrollComplete(req, ctx);
    case "GET accounts":                   return accountsList(req, ctx);
    case "POST mobile/push-token":         return pushTokenUpdate(req, ctx);
    case "GET mobile/challenges/pending":  return pending(req, ctx);
    case "POST mobile/challenges/approve": return approve(req, ctx);
    case "POST mobile/challenges/reject":  return reject(req, ctx);
    case "GET challenges/status":          return challengeStatus(req, ctx);
  }
  if (method === "DELETE" && segments[0] === "accounts" && segments.length === 2) {
    return accountDelete(req, ctx, segments[1]);
  }
  // GET mobile/challenges/:id  (used by iOS push-tap flow)
  if (
    method === "GET" &&
    segments[0] === "mobile" &&
    segments[1] === "challenges" &&
    segments.length === 3 &&
    segments[2] !== "pending"
  ) {
    return challengeById(req, ctx, segments[2]);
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
  const routes = {
    enrollStart:     (req: Request) => enrollStart(req, ctx),
    enrollInfo:      (req: Request) => enrollInfo(req, ctx),
    enrollComplete:  (req: Request) => enrollComplete(req, ctx),
    accountsList:    (req: Request) => accountsList(req, ctx),
    accountDelete:   (req: Request, id: string) => accountDelete(req, ctx, id),
    pushTokenUpdate: (req: Request) => pushTokenUpdate(req, ctx),
    challengeById:   (req: Request, id: string) => challengeById(req, ctx, id),
    pending:         (req: Request) => pending(req, ctx),
    approve:         (req: Request) => approve(req, ctx),
    reject:          (req: Request) => reject(req, ctx),
    challengeStatus: (req: Request) => challengeStatus(req, ctx),
  };
  return {
    handlers: {
      GET:    makeHandler("GET", ctx),
      POST:   makeHandler("POST", ctx),
      DELETE: makeHandler("DELETE", ctx),
    },
    routes,
    sdk: createSDK(ctx),
  };
}

export type MotionKey = ReturnType<typeof createMotionKey>;
