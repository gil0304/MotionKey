import Link from "next/link";
import { LoginForm } from "@/components/LoginForm";

export default function LoginPage() {
  return (
    <div className="shell">
      <div className="card">
        <h1>Motion Key Login</h1>
        <LoginForm />
        <p className="muted" style={{ marginTop: 16, textAlign: "center" }}>
          アカウント未作成？{" "}
          <Link href="/signup">登録</Link>
        </p>
      </div>
    </div>
  );
}
