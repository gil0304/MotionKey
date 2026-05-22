import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/auth";
import { setSessionCookie } from "@/lib/session";
import { createChallenge } from "@/lib/challenge";
import { sendApprovalPush } from "@/lib/apns";
import { getServiceName } from "@/lib/service-info";
import { publish } from "@/lib/websocket";
import type { LoginRequest, LoginResponse } from "@/types/auth";

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export async function POST(req: Request) {
  let body: LoginRequest;
  try {
    body = (await req.json()) as LoginRequest;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (!body.email || !body.password) {
    return NextResponse.json({ error: "email and password are required" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { email: body.email },
    include: {
      motionKeyAccounts: {
        where: { revokedAt: null },
        select: { id: true, pushToken: true },
      },
    },
  });
  if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
    return NextResponse.json({ error: "invalid credentials" }, { status: 401 });
  }

  // Branch: no 2FA enrolled → log in immediately.
  if (user.motionKeyAccounts.length === 0) {
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
    const body: LoginResponse = {
      mode: "logged_in",
      userId: user.id,
      email: user.email,
      expiresAt,
    };
    const res = NextResponse.json(body);
    await setSessionCookie(res, user.id, user.email);
    return res;
  }

  // Branch: 2FA enrolled → create challenge and push to enrolled devices.
  const ipAddress = req.headers.get("x-forwarded-for") ?? undefined;
  const userAgent = req.headers.get("user-agent") ?? undefined;
  const challenge = await createChallenge({ userId: user.id, ipAddress, userAgent });

  const accountsWithToken = user.motionKeyAccounts.filter((a) => a.pushToken);
  if (accountsWithToken.length === 0) {
    console.warn(
      `[login] no enrolled devices have a push token (user=${user.email}). ` +
        `Phone will only see this challenge via /api/mobile/challenges/pending polling.`,
    );
  }
  const serviceName = await getServiceName(
    undefined,
    req.headers.get("host") ?? undefined,
  );
  await Promise.all(
    accountsWithToken.map((a) =>
      sendApprovalPush({
        pushToken: a.pushToken!,
        accountId: a.id,
        challengeId: challenge.id,
        serviceName,
        browser: parseBrowser(userAgent),
        os: parseOS(userAgent),
      }),
    ),
  );
  await publish({ type: "login:pending", challengeId: challenge.id });

  const resBody: LoginResponse = {
    mode: "2fa_required",
    challengeId: challenge.id,
    expiresAt: challenge.expiresAt.toISOString(),
  };
  return NextResponse.json(resBody);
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
