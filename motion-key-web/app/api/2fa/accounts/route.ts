import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession, unauthorizedResponse } from "@/lib/session";
import type { AccountsListResponse } from "@/types/enrollment";

export async function GET() {
  const session = await getSession();
  if (!session) return unauthorizedResponse();

  const rows = await prisma.motionKeyAccount.findMany({
    where: { userId: session.userId, revokedAt: null },
    orderBy: { createdAt: "desc" },
  });

  const res: AccountsListResponse = {
    accounts: rows.map((r) => ({
      id: r.id,
      label: r.label,
      createdAt: r.createdAt.toISOString(),
      lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
      hasPushToken: !!r.pushToken,
    })),
  };
  return NextResponse.json(res);
}
