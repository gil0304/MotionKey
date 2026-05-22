import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/auth";
import { setSessionCookie } from "@/lib/session";
import { motionKey } from "@/lib/motion-key-instance";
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

  const user = await prisma.user.findUnique({ where: { email: body.email } });
  if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
    return NextResponse.json({ error: "invalid credentials" }, { status: 401 });
  }

  // ── Library SDK does the 2FA heavy lifting ───────────────────────────
  const enrolled = await motionKey.sdk.isUserEnrolled(user.id);

  if (!enrolled) {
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

  const ipAddress = req.headers.get("x-forwarded-for") ?? undefined;
  const userAgent = req.headers.get("user-agent") ?? undefined;
  const { challengeId, expiresAt } = await motionKey.sdk.createChallenge({
    userId: user.id,
    ipAddress,
    userAgent,
  });
  await motionKey.sdk.sendChallengePush(challengeId, {
    browser: parseBrowser(userAgent),
    os: parseOS(userAgent),
    host: req.headers.get("host") ?? undefined,
  });
  // The library publishes its own WS events for approve/reject. We post the
  // initial "pending" here so the PC waiting screen knows it's been queued.
  const { publish } = await import("@/lib/websocket");
  await publish({ type: "login:pending", challengeId });

  const resBody: LoginResponse = {
    mode: "2fa_required",
    challengeId,
    expiresAt: expiresAt.toISOString(),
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
