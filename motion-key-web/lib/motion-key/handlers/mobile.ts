// iPhone-facing handlers. Authed via x-account-id (see spec for future
// per-request signature plan). Approve also verifies an Ed25519 signature.

import { findActiveChallenge, markApproved, markRejected } from "@/lib/challenge";
import { verifySignature } from "@/lib/signature";
import { getServiceName } from "@/lib/service-info";
import type { MotionKeyContext } from "../types";
import type {
  ApproveRequest,
  ApproveResponse,
  PendingChallengesResponse,
  RejectRequest,
  RejectResponse,
  SignedPayload,
} from "@/types/challenge";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });

const MIN_ROTATION = 60;
const MIN_DURATION_MS = 300;
const MAX_DURATION_MS = 2000;
const MAX_TIMESTAMP_SKEW_MS = 60_000;

const parseBrowser = (ua?: string) => {
  if (!ua) return "Unknown";
  if (ua.includes("Chrome")) return "Chrome";
  if (ua.includes("Safari")) return "Safari";
  if (ua.includes("Firefox")) return "Firefox";
  return "Unknown";
};

const parseOS = (ua?: string) => {
  if (!ua) return "Unknown";
  if (ua.includes("Mac")) return "macOS";
  if (ua.includes("Windows")) return "Windows";
  if (ua.includes("Linux")) return "Linux";
  return "Unknown";
};

export async function pushTokenUpdate(req: Request, ctx: MotionKeyContext): Promise<Response> {
  const accountId = req.headers.get("x-account-id");
  if (!accountId) return json({ error: "x-account-id required" }, 401);

  let body: { pushToken?: string };
  try {
    body = (await req.json()) as { pushToken?: string };
  } catch {
    return json({ error: "invalid json" }, 400);
  }
  const pushToken = String(body.pushToken ?? "").trim();
  if (!pushToken || pushToken.length < 32 || pushToken.length > 256) {
    return json({ error: "invalid pushToken" }, 400);
  }
  const account = await ctx.config.prisma.motionKeyAccount.findUnique({
    where: { id: accountId },
    select: { id: true, revokedAt: true },
  });
  if (!account || account.revokedAt) return json({ error: "account not found" }, 404);
  await ctx.config.prisma.motionKeyAccount.update({
    where: { id: account.id },
    data: { pushToken },
  });
  return json({ ok: true });
}

export async function pending(req: Request, ctx: MotionKeyContext): Promise<Response> {
  const accountId = req.headers.get("x-account-id");
  if (!accountId) return json({ error: "x-account-id header required" }, 401);
  const account = await ctx.config.prisma.motionKeyAccount.findUnique({
    where: { id: accountId },
    select: { userId: true, revokedAt: true },
  });
  if (!account || account.revokedAt) return json({ error: "account not found" }, 404);

  const now = new Date();
  const challenges = await ctx.config.prisma.loginChallenge.findMany({
    where: {
      userId: account.userId,
      status: { in: ["pending", "opened"] },
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });

  const serviceName = await getServiceName(
    ctx.config.baseURL,
    req.headers.get("host") ?? undefined,
  );
  const res: PendingChallengesResponse = {
    challenges: challenges.map((c) => ({
      challengeId: c.id,
      nonce: c.nonce,
      serviceName,
      browser: parseBrowser(c.userAgent ?? undefined),
      os: parseOS(c.userAgent ?? undefined),
      createdAt: c.createdAt.toISOString(),
      expiresAt: c.expiresAt.toISOString(),
    })),
  };
  return json(res);
}

export async function approve(req: Request, ctx: MotionKeyContext): Promise<Response> {
  let body: ApproveRequest;
  try {
    body = (await req.json()) as ApproveRequest;
  } catch {
    return json({ error: "invalid json" }, 400);
  }
  if (
    !body.challengeId ||
    !body.accountId ||
    !body.signature ||
    !body.motionResult ||
    !Number.isFinite(body.timestamp)
  ) {
    return json({ error: "missing fields" }, 400);
  }

  const now = Date.now();
  const skew = Math.abs(now - body.timestamp);
  if (skew > MAX_TIMESTAMP_SKEW_MS) return json({ error: "timestamp skew too large" }, 401);

  const m = body.motionResult;
  if (
    m.pattern !== "turn-right" ||
    !m.success ||
    m.rotationAmount < MIN_ROTATION ||
    m.durationMs < MIN_DURATION_MS ||
    m.durationMs > MAX_DURATION_MS
  ) {
    return json({ error: "motion rejected" }, 400);
  }

  const challenge = await findActiveChallenge(body.challengeId);
  if (!challenge) return json({ error: "challenge not active" }, 410);

  const account = await ctx.config.prisma.motionKeyAccount.findUnique({
    where: { id: body.accountId },
  });
  if (!account || account.userId !== challenge.userId || account.revokedAt) {
    return json({ error: "account not allowed" }, 403);
  }

  const payload: SignedPayload = {
    accountId: account.id,
    challengeId: challenge.id,
    motionPattern: m.pattern,
    nonce: challenge.nonce,
    timestamp: body.timestamp,
    userId: challenge.userId,
  };
  const ok = verifySignature(payload, body.signature, account.publicKey);
  if (!ok) return json({ error: "signature invalid" }, 401);

  await markApproved(challenge.id, account.id);
  await ctx.config.prisma.motionKeyAccount.update({
    where: { id: account.id },
    data: { lastUsedAt: new Date() },
  });
  if (ctx.config.publish) {
    await ctx.config.publish({ type: "login:approved", challengeId: challenge.id });
  }
  const res: ApproveResponse = { status: "approved" };
  return json(res);
}

export async function reject(req: Request, ctx: MotionKeyContext): Promise<Response> {
  let body: RejectRequest;
  try {
    body = (await req.json()) as RejectRequest;
  } catch {
    return json({ error: "invalid json" }, 400);
  }
  if (!body.challengeId || !body.accountId) {
    return json({ error: "missing fields" }, 400);
  }
  const challenge = await findActiveChallenge(body.challengeId);
  if (!challenge) return json({ error: "challenge not active" }, 410);
  const account = await ctx.config.prisma.motionKeyAccount.findUnique({
    where: { id: body.accountId },
  });
  if (!account || account.userId !== challenge.userId) {
    return json({ error: "account not allowed" }, 403);
  }
  await markRejected(challenge.id);
  if (ctx.config.publish) {
    await ctx.config.publish({ type: "login:rejected", challengeId: challenge.id });
  }
  const res: RejectResponse = { status: "rejected" };
  return json(res);
}

export async function status(req: Request, ctx: MotionKeyContext): Promise<Response> {
  const url = new URL(req.url);
  const challengeId = url.searchParams.get("challengeId");
  if (!challengeId) return json({ error: "challengeId is required" }, 400);
  const challenge = await ctx.config.prisma.loginChallenge.findUnique({
    where: { id: challengeId },
    select: { status: true, expiresAt: true },
  });
  if (!challenge) return json({ error: "not found" }, 404);
  const s =
    challenge.status === "pending" && challenge.expiresAt.getTime() < Date.now()
      ? "expired"
      : challenge.status;
  return json({ status: s });
}
