"use client";

import { useEffect, useState } from "react";
import type {
  AccountDTO,
  EnrollStartResponse,
} from "@motion-key/core";

type Props = {
  /** Where the catch-all handler is mounted. Default /api/motion-key. */
  apiPath?: string;
  /** Initial accounts list (server-rendered). Component refreshes after enroll. */
  initialAccounts: AccountDTO[];
};

/**
 * Drop-in 2FA enrollment UI. Shows currently-registered iPhones and lets
 * the user generate a fresh enrollment QR (+ optional email link).
 *
 * Requires that the host has mounted the Motion Key catch-all at apiPath.
 */
export function EnrollmentPanel({
  apiPath = "/api/motion-key",
  initialAccounts,
}: Props) {
  const [accounts, setAccounts] = useState<AccountDTO[]>(initialAccounts);
  const [pending, setPending] = useState<EnrollStartResponse | null>(null);
  const [sendEmail, setSendEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Poll the accounts list while a QR is showing — new account → close QR.
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch(`${apiPath}/accounts`);
        if (!res.ok) return;
        const data = (await res.json()) as { accounts: AccountDTO[] };
        const known = new Set(accounts.map((a) => a.id));
        const fresh = data.accounts.filter((a) => !known.has(a.id));
        if (fresh.length > 0) {
          setAccounts(data.accounts);
          setPending(null);
        }
      } catch { /* keep polling */ }
    }, 1500);
    return () => clearInterval(id);
  }, [pending, accounts, apiPath]);

  const startEnrollment = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${apiPath}/enroll/start`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sendEmail }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "QR 生成に失敗しました");
      }
      setPending((await res.json()) as EnrollStartResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : "不明なエラー");
    } finally {
      setBusy(false);
    }
  };

  const removeAccount = async (id: string) => {
    if (!confirm("この端末の 2FA を解除しますか？")) return;
    const res = await fetch(`${apiPath}/accounts/${id}`, { method: "DELETE" });
    if (res.ok) setAccounts((prev) => prev.filter((a) => a.id !== id));
  };

  return (
    <div>
      <h2 style={{ fontSize: 15, marginTop: 24 }}>登録済み端末</h2>
      {accounts.length === 0 ? (
        <p className="muted">まだ登録されていません</p>
      ) : (
        <div>
          {accounts.map((a) => (
            <div key={a.id} className="device-row">
              <div>
                <div className="name">{a.label}</div>
                <div className="last">
                  追加: {new Date(a.createdAt).toLocaleString("ja-JP")}
                  {a.lastUsedAt
                    ? ` / 最終使用: ${new Date(a.lastUsedAt).toLocaleString("ja-JP")}`
                    : ""}
                  {a.hasPushToken ? " · push 有効" : " · push なし"}
                </div>
              </div>
              <button
                className="button"
                style={{
                  width: "auto",
                  padding: "6px 10px",
                  background: "transparent",
                  color: "var(--danger)",
                  border: "1px solid var(--danger)",
                }}
                onClick={() => removeAccount(a.id)}
              >
                解除
              </button>
            </div>
          ))}
        </div>
      )}

      <h2 style={{ fontSize: 15, marginTop: 32 }}>新しい端末を追加</h2>

      {pending ? (
        <div style={{ textAlign: "center", marginTop: 16 }}>
          <img
            src={pending.qrDataURL}
            alt="enrollment QR"
            style={{ width: 280, height: 280, borderRadius: 12 }}
          />
          <p className="muted" style={{ marginTop: 12 }}>
            Motion Key アプリで「+ 追加」を開いてこの QR をスキャン
          </p>
          {pending.emailed && (
            <p className="muted" style={{ color: "var(--accent)" }}>
              登録リンクをメールでも送信しました
            </p>
          )}
          <p className="muted" style={{ fontSize: 11 }}>
            有効期限: {new Date(pending.expiresAt).toLocaleString("ja-JP")}
          </p>
          <p className="muted" style={{ fontSize: 11, wordBreak: "break-all" }}>
            <code>{pending.enrollmentURL}</code>
          </p>
          <button
            className="button"
            style={{ width: "auto", marginTop: 8 }}
            onClick={() => setPending(null)}
          >
            閉じる
          </button>
        </div>
      ) : (
        <div style={{ marginTop: 12 }}>
          <label className="muted" style={{ display: "block", marginBottom: 12 }}>
            <input
              type="checkbox"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              style={{ marginRight: 6 }}
            />
            登録リンクをメールでも受け取る
          </label>
          <button className="button" onClick={startEnrollment} disabled={busy}>
            {busy ? "生成中..." : "QR を生成"}
          </button>
          {error && (
            <p className="muted" style={{ color: "var(--danger)", marginTop: 12 }}>
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
