import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { findActiveChallenge, markRejected } from "@/lib/challenge";
import { publish } from "@/lib/websocket";
import type { RejectRequest, RejectResponse } from "@/types/challenge";

export async function POST(req: Request) {
  let body: RejectRequest;
  try {
    body = (await req.json()) as RejectRequest;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (!body.challengeId || !body.deviceId) {
    return NextResponse.json({ error: "missing fields" }, { status: 400 });
  }

  const challenge = await findActiveChallenge(body.challengeId);
  if (!challenge) {
    return NextResponse.json({ error: "challenge not active" }, { status: 410 });
  }
  const device = await prisma.trustedDevice.findUnique({
    where: { id: body.deviceId },
  });
  if (!device || device.userId !== challenge.userId) {
    return NextResponse.json({ error: "device not allowed" }, { status: 403 });
  }

  await markRejected(challenge.id);
  await publish({ type: "login:rejected", challengeId: challenge.id });

  const res: RejectResponse = { status: "rejected" };
  return NextResponse.json(res);
}
