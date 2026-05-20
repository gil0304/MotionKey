import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { issueSession, verifyPassword } from "@/lib/auth";
import type { LoginRequest, LoginResponse } from "@/types/auth";

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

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

  const token = await issueSession(user.id, user.email, SESSION_TTL_SECONDS);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

  const res: LoginResponse = {
    userId: user.id,
    email: user.email,
    token,
    expiresAt,
  };
  return NextResponse.json(res);
}
