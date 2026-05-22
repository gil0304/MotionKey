// PC waiting page calls this after WS notifies it the challenge was approved.
// Library tells us "yes, this challenge resolves to user X" — we set the
// host's session cookie ourselves (the library doesn't touch the cookie).

import { NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/session";
import { motionKey } from "@/lib/motion-key-instance";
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

  const approved = await motionKey.sdk.claimApprovedChallenge(body.challengeId);
  if (!approved) {
    return NextResponse.json(
      { error: "challenge not approved" },
      { status: 409 },
    );
  }

  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  const resBody: LoginCompleteResponse = {
    userId: approved.user.id,
    email: approved.user.email,
    expiresAt,
  };
  const res = NextResponse.json(resBody);
  await setSessionCookie(res, approved.user.id, approved.user.email);
  return res;
}
