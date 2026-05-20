// Cross-process pub/sub for challenge events.
//
// The Next.js API routes (one process) call `publish()`. The standalone WS
// server (another process, server/ws.ts) calls `subscribe()` for each connected
// client. They reach each other via a small HTTP POST to the WS server's
// /publish endpoint.
//
// In production, swap the HTTP bridge for Redis pub/sub or your message bus
// of choice — the function shapes here stay the same.

import type { ChallengeStatus, MotionPattern } from "@/types/challenge";

export type ChallengeEvent =
  | { type: "login:pending"; challengeId: string }
  | { type: "login:phone_opened"; challengeId: string }
  | { type: "login:motion_started"; challengeId: string }
  | { type: "login:motion_progress"; challengeId: string; progress: number }
  | { type: "login:approved"; challengeId: string }
  | { type: "login:rejected"; challengeId: string }
  | { type: "login:expired"; challengeId: string };

type Listener = (event: ChallengeEvent) => void;

const listeners = new Map<string, Set<Listener>>();

export const subscribe = (challengeId: string, listener: Listener) => {
  let set = listeners.get(challengeId);
  if (!set) {
    set = new Set();
    listeners.set(challengeId, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) listeners.delete(challengeId);
  };
};

/** Notify in-process subscribers. Used by the WS server when it receives a bridged event. */
export const notifyLocal = (event: ChallengeEvent) => {
  const set = listeners.get(event.challengeId);
  if (!set) return;
  for (const fn of set) fn(event);
};

const publishUrl = () =>
  process.env.WS_PUBLISH_URL ??
  `http://localhost:${process.env.WS_PORT ?? 4001}/publish`;

/**
 * Publish a challenge event. Notifies any in-process subscribers and bridges
 * to the standalone WS server via HTTP POST so the PC waiting screen receives
 * it in realtime. Awaitable — callers in API routes should `await` to make
 * sure the event ships before the response returns.
 */
export const publish = async (event: ChallengeEvent): Promise<void> => {
  notifyLocal(event);
  try {
    const res = await fetch(publishUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(event),
    });
    if (!res.ok) {
      console.warn(
        `[publish] WS bridge returned HTTP ${res.status} for ${event.type}`,
      );
    }
  } catch (e) {
    // WS server might not be running locally — that's OK, just log.
    console.warn("[publish] could not reach WS bridge:", (e as Error).message);
  }
};

export const eventFromStatus = (
  challengeId: string,
  status: ChallengeStatus,
): ChallengeEvent | null => {
  switch (status) {
    case "pending":
      return { type: "login:pending", challengeId };
    case "opened":
      return { type: "login:phone_opened", challengeId };
    case "approved":
      return { type: "login:approved", challengeId };
    case "rejected":
      return { type: "login:rejected", challengeId };
    case "expired":
      return { type: "login:expired", challengeId };
  }
};

export type { MotionPattern };
