"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { KeyholeAnimation } from "./KeyholeAnimation";
import type { LoginStatusResponse } from "@/types/auth";

type State =
  | "connecting"
  | "pending"
  | "phone_opened"
  | "motion_started"
  | "approved"
  | "rejected"
  | "expired"
  | "error";

type Transport = "unknown" | "ws" | "poll";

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
  const [transport, setTransport] = useState<Transport>("unknown");
  const completedRef = useRef(false);

  useEffect(() => {
    if (!challengeId) {
      setState("error");
      return;
    }

    // Page-protocol-aware default; honor env var if set.
    const isHttps =
      typeof window !== "undefined" && window.location.protocol === "https:";
    const envWsUrl = process.env.NEXT_PUBLIC_WS_URL;
    const defaultWsUrl = `${isHttps ? "wss" : "ws"}://${window.location.hostname}:4001`;
    const wsUrl = envWsUrl || defaultWsUrl;

    let ws: WebSocket | null = null;
    let pollTimer: number | null = null;
    let wsOpened = false;
    let pollingActive = false;

    const claimSessionAndGo = async () => {
      if (completedRef.current) return;
      completedRef.current = true;
      setState("approved");
      setProgress(100);
      try {
        await fetch("/api/auth/login/complete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ challengeId }),
        });
      } catch {
        // Cookie claim failed — dashboard guard will redirect to /login.
      }
      setTimeout(() => {
        router.push("/dashboard");
        router.refresh();
      }, 600);
    };

    const startPolling = (reason: string) => {
      if (pollingActive || completedRef.current) return;
      pollingActive = true;
      setTransport("poll");
      // Don't show "error" if we're successfully polling instead.
      setState((p) => (p === "connecting" || p === "error" ? "pending" : p));
      // eslint-disable-next-line no-console
      console.warn(`[waiting] WS unavailable, polling /status instead: ${reason}`);

      const tick = async () => {
        if (completedRef.current) return;
        try {
          const r = await fetch(
            `/api/auth/login/status?challengeId=${encodeURIComponent(challengeId)}`,
            { cache: "no-store" },
          );
          if (r.ok) {
            const data = (await r.json()) as LoginStatusResponse;
            switch (data.status) {
              case "approved":
                await claimSessionAndGo();
                return;
              case "rejected":
                setState("rejected");
                return;
              case "expired":
                setState("expired");
                return;
              case "opened":
                // server's "opened" maps to our UI's "phone_opened"
                setState((p) => (p === "pending" ? "phone_opened" : p));
                break;
              case "pending":
              default:
                break;
            }
          }
        } catch {
          // network blip — keep polling
        }
        pollTimer = window.setTimeout(tick, 1500);
      };
      tick();
    };

    // Try WS first. The constructor throws synchronously when a ws:// is
    // attempted from an https:// page; the catch routes us to polling.
    try {
      ws = new WebSocket(`${wsUrl}/?cid=${encodeURIComponent(challengeId)}`);
      ws.onopen = () => {
        wsOpened = true;
        setTransport("ws");
        setState((p) => (p === "connecting" ? "pending" : p));
      };
      ws.onerror = () => {
        if (!wsOpened) startPolling("WS error before open");
      };
      ws.onclose = () => {
        if (!wsOpened) startPolling("WS closed before open");
      };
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
              claimSessionAndGo();
              break;
            case "login:rejected":
              setState("rejected");
              break;
            case "login:expired":
              setState("expired");
              break;
          }
        } catch {
          // ignore non-JSON
        }
      };
    } catch (e) {
      // SecurityError when constructing ws:// from https:// page
      startPolling(
        `WS construct failed: ${e instanceof Error ? e.message : String(e)}`,
      );
    }

    return () => {
      try {
        ws?.close();
      } catch {
        // ignore
      }
      if (pollTimer !== null) window.clearTimeout(pollTimer);
    };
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
        {transport === "poll" && (
          <span style={{ marginLeft: 8, fontSize: 11, opacity: 0.6 }}>
            (polling)
          </span>
        )}
      </div>
    </>
  );
}
