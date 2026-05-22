import { Suspense } from "react";
import { DemoWaitingApproval } from "@/components/DemoWaitingApproval";

export default function WaitingPage() {
  return (
    <div className="shell">
      <div className="card">
        <Suspense fallback={<p className="muted">読み込み中...</p>}>
          <DemoWaitingApproval />
        </Suspense>
      </div>
    </div>
  );
}
