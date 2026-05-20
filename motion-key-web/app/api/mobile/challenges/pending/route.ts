import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import type { PendingChallengesResponse } from "@/types/challenge";

// TODO: replace the x-device-id header with a signed mobile session.
export async function GET(req: Request) {
  const deviceId = req.headers.get("x-device-id");
  if (!deviceId) {
    return NextResponse.json({ error: "x-device-id header required" }, { status: 401 });
  }
  const device = await prisma.trustedDevice.findUnique({
    where: { id: deviceId },
    select: { userId: true, isActive: true, revokedAt: true },
  });
  if (!device || !device.isActive || device.revokedAt) {
    return NextResponse.json({ error: "device not found" }, { status: 404 });
  }

  const now = new Date();
  const challenges = await prisma.loginChallenge.findMany({
    where: {
      userId: device.userId,
      status: { in: ["pending", "opened"] },
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });

  const res: PendingChallengesResponse = {
    challenges: challenges.map((c) => ({
      challengeId: c.id,
      nonce: c.nonce,
      serviceName: "motion-key",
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
