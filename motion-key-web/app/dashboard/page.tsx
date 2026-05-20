export default function DashboardPage() {
  return (
    <div className="shell">
      <div className="card">
        <h1>ログイン完了</h1>
        <p className="muted">
          Motion Key でログインしました。ここは保護された画面のプレースホルダーです。
        </p>
        <p className="muted" style={{ marginTop: 16 }}>
          <a href="/devices">登録済み端末を管理</a>
        </p>
      </div>
    </div>
  );
}
