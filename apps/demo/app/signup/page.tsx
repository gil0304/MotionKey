import Link from "next/link";
import { SignupForm } from "@/components/SignupForm";

export default function SignupPage() {
  return (
    <div className="shell">
      <div className="card">
        <h1>アカウント作成</h1>
        <SignupForm />
        <p className="muted" style={{ marginTop: 16, textAlign: "center" }}>
          既にアカウントをお持ちですか？{" "}
          <Link href="/login">ログイン</Link>
        </p>
      </div>
    </div>
  );
}
