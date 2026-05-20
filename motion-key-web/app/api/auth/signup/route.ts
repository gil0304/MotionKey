import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { hashPassword, issueSession } from "@/lib/auth";
import type { SignupRequest, SignupResponse } from "@/types/auth";

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const MIN_PASSWORD_LENGTH = 8;
// Intentionally permissive — basic shape check, not a deliverability check.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  let body: SignupRequest;
  try {
    body = (await req.json()) as SignupRequest;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "invalid email" }, { status: 400 });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `password must be at least ${MIN_PASSWORD_LENGTH} characters` },
      { status: 400 },
    );
  }

  const passwordHash = await hashPassword(password);

  let user;
  try {
    user = await prisma.user.create({ data: { email, passwordHash } });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      // Unique constraint on email.
      return NextResponse.json(
        { error: "email already registered" },
        { status: 409 },
      );
    }
    throw e;
  }

  const token = await issueSession(user.id, user.email, SESSION_TTL_SECONDS);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

  const res: SignupResponse = {
    userId: user.id,
    email: user.email,
    token,
    expiresAt,
  };
  return NextResponse.json(res, { status: 201 });
}
