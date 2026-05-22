import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServiceName } from "@/lib/service-info";
import type { PendingChallengesResponse } from "@/types/challenge";

// TODO: replace the x-account-id header with a per-request signature so a
// stolen account id alone can't list pending challenges or reject them.
export async function GET(req: Request) {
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

  const now = new Date();
  const challenges = await prisma.loginChallenge.findMany({
    where: {
      userId: account.userId,
      status: { in: ["pending", "opened"] },
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });

  // One name resolution per request — cached in lib/service-info for 5min.
  const serviceName = await getServiceName(
    undefined,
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
