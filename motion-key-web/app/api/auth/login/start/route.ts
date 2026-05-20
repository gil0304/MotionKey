import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/auth";
import { createChallenge } from "@/lib/challenge";
import { sendApprovalPush } from "@/lib/apns";
import { publish } from "@/lib/websocket";
import type { LoginStartRequest, LoginStartResponse } from "@/types/auth";

export async function POST(req: Request) {
  let body: LoginStartRequest;
  try {
    body = (await req.json()) as LoginStartRequest;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  if (!body.email || !body.password) {
    return NextResponse.json({ error: "email and password are required" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { email: body.email } });
  if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
    // Same error for unknown email and wrong password.
    return NextResponse.json({ error: "invalid credentials" }, { status: 401 });
  }

  const ipAddress = req.headers.get("x-forwarded-for") ?? undefined;
  const userAgent = req.headers.get("user-agent") ?? undefined;

  const challenge = await createChallenge({ userId: user.id, ipAddress, userAgent });

  // Fire push notifications to all active iOS devices for this user.
  const devices = await prisma.trustedDevice.findMany({
    where: { userId: user.id, isActive: true, deviceType: "ios", revokedAt: null },
  });
  await Promise.all(
    devices
      .filter((d) => d.pushToken)
      .map((d) =>
        sendApprovalPush({
          pushToken: d.pushToken!,
          challengeId: challenge.id,
          serviceName: req.headers.get("host") ?? "motion-key",
          browser: parseBrowser(userAgent),
          os: parseOS(userAgent),
        }),
      ),
  );

  await publish({ type: "login:pending", challengeId: challenge.id });

  const res: LoginStartResponse = {
    challengeId: challenge.id,
    status: "pending",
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
