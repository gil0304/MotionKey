import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { findActiveChallenge, markApproved } from "@/lib/challenge";
import { verifySignature } from "@/lib/signature";
import { publish } from "@/lib/websocket";
import type {
  ApproveRequest,
  ApproveResponse,
  SignedPayload,
} from "@/types/challenge";

const MIN_ROTATION = 60;
const MIN_DURATION_MS = 300;
const MAX_DURATION_MS = 2000;
const MAX_TIMESTAMP_SKEW_MS = 60_000;

export async function POST(req: Request) {
  let body: ApproveRequest;
  try {
    body = (await req.json()) as ApproveRequest;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  if (
    !body.challengeId ||
    !body.accountId ||
    !body.signature ||
    !body.motionResult ||
    !Number.isFinite(body.timestamp)
  ) {
    return NextResponse.json({ error: "missing fields" }, { status: 400 });
  }

  const now = Date.now();
  const skew = Math.abs(now - body.timestamp);
  if (skew > MAX_TIMESTAMP_SKEW_MS) {
    return NextResponse.json({ error: "timestamp skew too large" }, { status: 401 });
  }

  const m = body.motionResult;
  if (
    m.pattern !== "turn-right" ||
    !m.success ||
    m.rotationAmount < MIN_ROTATION ||
    m.durationMs < MIN_DURATION_MS ||
    m.durationMs > MAX_DURATION_MS
  ) {
    return NextResponse.json({ error: "motion rejected" }, { status: 400 });
  }

  const challenge = await findActiveChallenge(body.challengeId);
  if (!challenge) {
    return NextResponse.json({ error: "challenge not active" }, { status: 410 });
  }

  const account = await prisma.motionKeyAccount.findUnique({
    where: { id: body.accountId },
  });
  if (!account || account.userId !== challenge.userId || account.revokedAt) {
    return NextResponse.json({ error: "account not allowed" }, { status: 403 });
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
  if (!ok) {
    return NextResponse.json({ error: "signature invalid" }, { status: 401 });
  }

  await markApproved(challenge.id, account.id);
  await prisma.motionKeyAccount.update({
    where: { id: account.id },
    data: { lastUsedAt: new Date() },
  });

  await publish({ type: "login:approved", challengeId: challenge.id });

  const res: ApproveResponse = { status: "approved" };
  return NextResponse.json(res);
}
