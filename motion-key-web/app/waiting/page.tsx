import { Suspense } from "react";
import { WaitingApproval } from "@/components/WaitingApproval";

export default function WaitingPage() {
  return (
    <div className="shell">
      <div className="card">
        <Suspense fallback={<p className="muted">読み込み中...</p>}>
          <WaitingApproval />
        </Suspense>
      </div>
    </div>
  );
}
