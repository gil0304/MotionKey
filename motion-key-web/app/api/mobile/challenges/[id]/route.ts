// Fetch a single PendingChallenge by id. Used by iOS when the user taps a
// push notification — the payload contains the challengeId and the app needs
// the nonce (and metadata) to drive the approval screen.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import type { PendingChallengeDTO } from "@/types/challenge";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const accountId = req.headers.get("x-account-id");
  if (!accountId) {
    return NextResponse.json({ error: "x-account-id header required" }, { status: 401 });
  }
  const account = await prisma.motionKeyAccount.findUnique({
    where: { id: accountId },
    select: { userId: true, revokedAt: true },
  });
  if (!account || account.revokedAt) {
    return NextResponse.json({ error: "account not found" }, { status: 404 });
  }

  const { id } = await params;
  const challenge = await prisma.loginChallenge.findUnique({ where: { id } });
  if (
    !challenge ||
    challenge.userId !== account.userId ||
    challenge.expiresAt.getTime() < Date.now() ||
    (challenge.status !== "pending" && challenge.status !== "opened")
  ) {
    return NextResponse.json({ error: "challenge not active" }, { status: 410 });
  }

  const res: PendingChallengeDTO = {
    challengeId: challenge.id,
    nonce: challenge.nonce,
    serviceName: "motion-key",
    browser: parseBrowser(challenge.userAgent ?? undefined),
    os: parseOS(challenge.userAgent ?? undefined),
    createdAt: challenge.createdAt.toISOString(),
    expiresAt: challenge.expiresAt.toISOString(),
  };
  return NextResponse.json(res);
}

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
