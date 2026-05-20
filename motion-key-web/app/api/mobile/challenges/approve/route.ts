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

// Reject motions that look like a swing rather than a deliberate turn.
const MIN_ROTATION = 60;
const MIN_DURATION_MS = 300;
const MAX_DURATION_MS = 2000;
// Tolerate clock skew between iPhone and server.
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
    !body.deviceId ||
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

  // Motion gating.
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

  const device = await prisma.trustedDevice.findUnique({
    where: { id: body.deviceId },
  });
  if (!device || device.userId !== challenge.userId || !device.isActive || device.revokedAt) {
    return NextResponse.json({ error: "device not allowed" }, { status: 403 });
  }

  const payload: SignedPayload = {
    challengeId: challenge.id,
    nonce: challenge.nonce,
    userId: challenge.userId,
    deviceId: device.id,
    timestamp: body.timestamp,
    motionPattern: m.pattern,
  };

  const ok = verifySignature(payload, body.signature, device.publicKey);
  if (!ok) {
    return NextResponse.json({ error: "signature invalid" }, { status: 401 });
  }

  await markApproved(challenge.id, device.id);
  await prisma.trustedDevice.update({
    where: { id: device.id },
    data: { lastUsedAt: new Date() },
  });

  await publish({ type: "login:approved", challengeId: challenge.id });

  const res: ApproveResponse = { status: "approved" };
  return NextResponse.json(res);
}
