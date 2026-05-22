"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { WaitingApproval } from "@motion-key/react";

/**
 * Thin host wrapper: pulls the challengeId from the URL, supplies the
 * library component with its onApproved hook (claim cookie + navigate),
 * and lets the library handle WS / polling / UI.
 */
export function DemoWaitingApproval() {
  const params = useSearchParams();
  const router = useRouter();
  const challengeId = params.get("cid") ?? "";

  if (!challengeId) {
    return <p className="muted">challenge id がありません</p>;
  }

  return (
    <WaitingApproval
      challengeId={challengeId}
      apiPath="/api/motion-key"
      wsUrl={process.env.NEXT_PUBLIC_WS_URL}
      onApproved={async () => {
        try {
          await fetch("/api/auth/login/complete", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ challengeId }),
          });
        } catch {
          /* /dashboard guard will bounce back to /login if cookie missing */
        }
        setTimeout(() => {
          router.push("/dashboard");
          router.refresh();
        }, 600);
      }}
    />
  );
}
