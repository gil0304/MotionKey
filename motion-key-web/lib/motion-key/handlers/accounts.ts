// Account list / delete handlers (authed via getCurrentUser).

import type { MotionKeyContext } from "../types";
import type { AccountsListResponse } from "@/types/enrollment";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });

export async function accountsList(req: Request, ctx: MotionKeyContext): Promise<Response> {
  const user = await ctx.config.getCurrentUser(req);
  if (!user) return json({ error: "unauthorized" }, 401);
  const rows = await ctx.config.prisma.motionKeyAccount.findMany({
    where: { userId: user.id, revokedAt: null },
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
  return json(res);
}

export async function accountDelete(
  req: Request,
  ctx: MotionKeyContext,
  id: string,
): Promise<Response> {
  const user = await ctx.config.getCurrentUser(req);
  if (!user) return json({ error: "unauthorized" }, 401);
  const account = await ctx.config.prisma.motionKeyAccount.findUnique({ where: { id } });
  if (!account || account.userId !== user.id) {
    return json({ error: "not found" }, 404);
  }
  await ctx.config.prisma.motionKeyAccount.update({
    where: { id },
    data: { revokedAt: new Date() },
  });
  return json({ ok: true });
}
