import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import type { LoginStatusResponse } from "@/types/auth";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const challengeId = url.searchParams.get("challengeId");
  if (!challengeId) {
    return NextResponse.json({ error: "challengeId is required" }, { status: 400 });
  }
  const challenge = await prisma.loginChallenge.findUnique({
    where: { id: challengeId },
    select: { status: true, expiresAt: true },
  });
  if (!challenge) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const status =
    challenge.status === "pending" && challenge.expiresAt.getTime() < Date.now()
      ? "expired"
      : challenge.status;
  const res: LoginStatusResponse = { status };
  return NextResponse.json(res);
}
