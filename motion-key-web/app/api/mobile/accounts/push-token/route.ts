// iOS calls this whenever it receives an APNs device token (which may
// happen AFTER enrollment completed with no token). Per-account so each
// enrollment can hold its own token.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(req: Request) {
  const accountId = req.headers.get("x-account-id");
  if (!accountId) {
    return NextResponse.json({ error: "x-account-id required" }, { status: 401 });
  }

  let body: { pushToken?: string };
  try {
    body = (await req.json()) as { pushToken?: string };
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const pushToken = String(body.pushToken ?? "").trim();
  if (!pushToken || pushToken.length < 32 || pushToken.length > 256) {
    return NextResponse.json({ error: "invalid pushToken" }, { status: 400 });
  }

  const account = await prisma.motionKeyAccount.findUnique({
    where: { id: accountId },
    select: { id: true, revokedAt: true },
  });
  if (!account || account.revokedAt) {
    return NextResponse.json({ error: "account not found" }, { status: 404 });
  }

  await prisma.motionKeyAccount.update({
    where: { id: account.id },
    data: { pushToken },
  });

  return NextResponse.json({ ok: true });
}
