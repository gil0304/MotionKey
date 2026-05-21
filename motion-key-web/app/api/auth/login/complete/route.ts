// PC waiting page calls this after WS notifies it the challenge was approved.
// We re-verify the challenge is still approved and set the session cookie.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { setSessionCookie } from "@/lib/session";
import type { LoginCompleteRequest, LoginCompleteResponse } from "@/types/auth";

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export async function POST(req: Request) {
  let body: LoginCompleteRequest;
  try {
    body = (await req.json()) as LoginCompleteRequest;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (!body.challengeId) {
    return NextResponse.json({ error: "challengeId required" }, { status: 400 });
  }

  const challenge = await prisma.loginChallenge.findUnique({
    where: { id: body.challengeId },
    include: { user: { select: { id: true, email: true } } },
  });

  if (!challenge) {
    return NextResponse.json({ error: "challenge not found" }, { status: 404 });
  }
  if (challenge.status !== "approved") {
    return NextResponse.json(
      { error: `challenge not approved (status=${challenge.status})` },
      { status: 409 },
    );
  }

  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  const resBody: LoginCompleteResponse = {
    userId: challenge.user.id,
    email: challenge.user.email,
    expiresAt,
  };
  const res = NextResponse.json(resBody);
  await setSessionCookie(res, challenge.user.id, challenge.user.email);
  return res;
}
