"use client";

import { useEffect, useRef, useState } from "react";
import type { LoginStatusResponse } from "@motion-key/core";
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

type Props = {
  challengeId: string;
  /** Where the library is mounted. Default /api/motion-key. */
  apiPath?: string;
  /** Optional WebSocket URL (wss:// recommended on HTTPS). If omitted or
   * connection fails, the component automatically falls back to polling. */
  wsUrl?: string;
  /** Called after the challenge transitions to approved. Use this to
   * claim your session cookie + navigate. */
  onApproved: () => void | Promise<void>;
  onRejected?: () => void;
  onExpired?: () => void;
};

export function WaitingApproval({
  challengeId,
  apiPath = "/api/motion-key",
  wsUrl,
  onApproved,
  onRejected,
  onExpired,
}: Props) {
  const [state, setState] = useState<State>("connecting");
  const [progress, setProgress] = useState(0);
  const [transport, setTransport] = useState<Transport>("unknown");
  const completedRef = useRef(false);

  useEffect(() => {
    if (!challengeId) {
      setState("error");
      return;
    }

    const isHttps =
      typeof window !== "undefined" && window.location.protocol === "https:";
    const defaultWsUrl = `${isHttps ? "wss" : "ws"}://${window.location.hostname}:4001`;
    const wsURL = wsUrl || defaultWsUrl;

    let ws: WebSocket | null = null;
    let pollTimer: number | null = null;
    let wsOpened = false;
    let pollingActive = false;

    const finishApproved = async () => {
      if (completedRef.current) return;
      completedRef.current = true;
      setState("approved");
      setProgress(100);
      try {
        await onApproved();
      } catch (e) {
        console.error("[motion-key:WaitingApproval] onApproved threw:", e);
      }
    };

    const startPolling = (reason: string) => {
      if (pollingActive || completedRef.current) return;
      pollingActive = true;
      setTransport("poll");
      setState((p) => (p === "connecting" || p === "error" ? "pending" : p));
      console.warn(`[motion-key:WaitingApproval] WS unavailable, polling: ${reason}`);
      const tick = async () => {
        if (completedRef.current) return;
        try {
          const r = await fetch(
            `${apiPath}/challenges/status?challengeId=${encodeURIComponent(challengeId)}`,
            { cache: "no-store" },
          );
          if (r.ok) {
            const data = (await r.json()) as LoginStatusResponse;
            switch (data.status) {
              case "approved":  await finishApproved(); return;
              case "rejected":  setState("rejected"); onRejected?.(); return;
              case "expired":   setState("expired"); onExpired?.(); return;
              case "opened":    setState((p) => (p === "pending" ? "phone_opened" : p)); break;
              case "pending":   default: break;
            }
          }
        } catch { /* keep polling */ }
        pollTimer = window.setTimeout(tick, 1500);
      };
      tick();
    };

    try {
      ws = new WebSocket(`${wsURL}/?cid=${encodeURIComponent(challengeId)}`);
      ws.onopen = () => {
        wsOpened = true;
        setTransport("ws");
        setState((p) => (p === "connecting" ? "pending" : p));
      };
      ws.onerror = () => { if (!wsOpened) startPolling("WS error before open"); };
      ws.onclose = () => { if (!wsOpened) startPolling("WS closed before open"); };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          switch (msg.type) {
            case "login:phone_opened":   setState("phone_opened"); break;
            case "login:motion_started": setState("motion_started"); break;
            case "login:motion_progress":
              setState("motion_started");
              setProgress(Number(msg.progress) || 0);
              break;
            case "login:approved": finishApproved(); break;
            case "login:rejected": setState("rejected"); onRejected?.(); break;
            case "login:expired":  setState("expired"); onExpired?.(); break;
          }
        } catch { /* ignore non-JSON */ }
      };
    } catch (e) {
      startPolling(`WS construct failed: ${e instanceof Error ? e.message : String(e)}`);
    }

    return () => {
      try { ws?.close(); } catch { /* ignore */ }
      if (pollTimer !== null) window.clearTimeout(pollTimer);
    };
  }, [challengeId, apiPath, wsUrl, onApproved, onRejected, onExpired]);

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
          <span style={{ marginLeft: 8, fontSize: 11, opacity: 0.6 }}>(polling)</span>
        )}
      </div>
    </>
  );
}
