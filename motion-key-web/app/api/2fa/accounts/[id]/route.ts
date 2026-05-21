import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession, unauthorizedResponse } from "@/lib/session";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;
  const account = await prisma.motionKeyAccount.findUnique({ where: { id } });
  if (!account || account.userId !== session.userId) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  await prisma.motionKeyAccount.update({
    where: { id },
    data: { revokedAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}
