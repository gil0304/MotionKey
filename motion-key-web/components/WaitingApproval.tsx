"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyholeAnimation } from "./KeyholeAnimation";

type State =
  | "connecting"
  | "pending"
  | "phone_opened"
  | "motion_started"
  | "approved"
  | "rejected"
  | "expired"
  | "error";

const STATUS_TEXT: Record<State, string> = {
  connecting: "接続中...",
  pending: "承認リクエスト送信中...",
  phone_opened: "iPhone で承認画面を開いています",
  motion_started: "鍵を回しています...",
  approved: "Unlocked",
  rejected: "拒否されました",
  expired: "タイムアウトしました",
  error: "通信エラー",
};

export function WaitingApproval() {
  const router = useRouter();
  const params = useSearchParams();
  const challengeId = params.get("cid") ?? "";
  const [state, setState] = useState<State>("connecting");
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!challengeId) {
      setState("error");
      return;
    }
    const wsUrl =
      process.env.NEXT_PUBLIC_WS_URL ?? `ws://${window.location.hostname}:4001`;
    const ws = new WebSocket(`${wsUrl}/?cid=${encodeURIComponent(challengeId)}`);
    ws.onopen = () => setState("pending");
    ws.onerror = () => setState("error");
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        switch (msg.type) {
          case "login:phone_opened":
            setState("phone_opened");
            break;
          case "login:motion_started":
            setState("motion_started");
            break;
          case "login:motion_progress":
            setState("motion_started");
            setProgress(Number(msg.progress) || 0);
            break;
          case "login:approved":
            setState("approved");
            setProgress(100);
            // Claim the session cookie before navigating.
            (async () => {
              try {
                await fetch("/api/auth/login/complete", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ challengeId }),
                });
              } catch {
                // even if claim fails, /dashboard will redirect to /login
              }
              setTimeout(() => {
                router.push("/dashboard");
                router.refresh();
              }, 600);
            })();
            break;
          case "login:rejected":
            setState("rejected");
            break;
          case "login:expired":
            setState("expired");
            break;
        }
      } catch {
        // ignore
      }
    };
    return () => ws.close();
  }, [challengeId, router]);

  return (
    <>
      <KeyholeAnimation progress={progress} unlocked={state === "approved"} />
      <h1 style={{ textAlign: "center" }}>iPhone で承認してください</h1>
      <p className="muted" style={{ textAlign: "center" }}>
        登録済み端末に通知を送信しました。
        <br />
        iPhone アプリを開いて、スマホを鍵のように回してください。
      </p>
      <div className="status-row" style={{ justifyContent: "center" }}>
        <span className="status-dot" />
        <span>{STATUS_TEXT[state]}</span>
      </div>
    </>
  );
}
