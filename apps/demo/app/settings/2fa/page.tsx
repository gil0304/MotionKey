import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/db";
import { EnrollmentPanel } from "@motion-key/react";
import type { AccountDTO } from "@motion-key/core";

export const dynamic = "force-dynamic";

export default async function TwoFactorSettingsPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const rows = await prisma.motionKeyAccount.findMany({
    where: { userId: session.userId, revokedAt: null },
    orderBy: { createdAt: "desc" },
  });

  const accounts: AccountDTO[] = rows.map((r) => ({
    id: r.id,
    label: r.label,
    createdAt: r.createdAt.toISOString(),
    lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
    hasPushToken: !!r.pushToken,
  }));

  return (
    <div className="shell">
      <div className="card" style={{ maxWidth: 560 }}>
        <h1>2段階認証</h1>
        <p className="muted">
          {session.email} の Motion Key 設定
        </p>
        <EnrollmentPanel apiPath="/api/motion-key" initialAccounts={accounts} />
        <p className="muted" style={{ marginTop: 24, textAlign: "center" }}>
          <Link href="/dashboard">← ダッシュボード</Link>
        </p>
      </div>
    </div>
  );
}
