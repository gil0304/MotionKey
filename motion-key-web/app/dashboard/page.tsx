import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/db";
import { LogoutButton } from "@/components/LogoutButton";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const enrolledCount = await prisma.motionKeyAccount.count({
    where: { userId: session.userId, revokedAt: null },
  });

  return (
    <div className="shell">
      <div className="card" style={{ maxWidth: 480 }}>
        <h1>ようこそ</h1>
        <p className="muted">
          {session.email} としてログインしています。
        </p>

        <div style={{ marginTop: 24, padding: 16, border: "1px solid #25252e", borderRadius: 8 }}>
          <h2 style={{ fontSize: 14, margin: 0 }}>2段階認証</h2>
          {enrolledCount > 0 ? (
            <p className="muted" style={{ margin: "8px 0 0" }}>
              {enrolledCount} 台の iPhone が登録されています
            </p>
          ) : (
            <p className="muted" style={{ margin: "8px 0 0", color: "var(--accent)" }}>
              まだ登録されていません — ぜひ追加してください
            </p>
          )}
          <p style={{ margin: "12px 0 0" }}>
            <Link href="/settings/2fa">設定を開く →</Link>
          </p>
        </div>

        <div style={{ marginTop: 24 }}>
          <LogoutButton />
        </div>
      </div>
    </div>
  );
}
