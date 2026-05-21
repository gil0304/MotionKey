// Cookie-based web session helpers. The iOS app does NOT use this — it has
// no app-level account, only per-MotionKeyAccount Ed25519 keys.

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { issueSession, readSession } from "./auth";
import type { SessionPayload } from "@/types/auth";

const COOKIE_NAME = "motionkey_session";
const COOKIE_TTL_SECONDS = 60 * 60 * 24 * 7;

/** Set the session cookie on a NextResponse. */
export const setSessionCookie = async (
  res: NextResponse,
  userId: string,
  email: string,
): Promise<string> => {
  const token = await issueSession(userId, email, COOKIE_TTL_SECONDS);
  res.cookies.set({
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_TTL_SECONDS,
  });
  return token;
};

/** Clear the session cookie on a NextResponse. */
export const clearSessionCookie = (res: NextResponse) => {
  res.cookies.set({
    name: COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
};

/** Read session from cookie. Works in server components and route handlers. */
export const getSession = async (): Promise<SessionPayload | null> => {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return readSession(token);
};

/** Throw if no session — convenience for protected routes. */
export const requireSession = async (): Promise<SessionPayload> => {
  const session = await getSession();
  if (!session) throw new SessionRequiredError();
  return session;
};

export class SessionRequiredError extends Error {
  constructor() {
    super("session required");
    this.name = "SessionRequiredError";
  }
}

/** Standard 401 response for protected routes. */
export const unauthorizedResponse = () =>
  NextResponse.json({ error: "unauthorized" }, { status: 401 });
