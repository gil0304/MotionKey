"use client";

import { useEffect, useState } from "react";
import type { TrustedDeviceDTO } from "@/types/device";

export function DeviceList() {
  const [devices, setDevices] = useState<TrustedDeviceDTO[] | null>(null);

  useEffect(() => {
    // TODO: implement GET /api/devices and replace the stub.
    setDevices([]);
  }, []);

  if (devices === null) return <p className="muted">読み込み中...</p>;
  if (devices.length === 0)
    return <p className="muted">登録済み端末はまだありません。</p>;

  return (
    <div>
      {devices.map((d) => (
        <div key={d.id} className="device-row">
          <div>
            <div className="name">{d.deviceName}</div>
            <div className="last">
              最終使用: {d.lastUsedAt ?? "未使用"}
            </div>
          </div>
          <button
            className="button"
            style={{ width: "auto", padding: "8px 12px" }}
            onClick={async () => {
              await fetch("/api/devices/delete", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ deviceId: d.id }),
              });
              setDevices((prev) => prev?.filter((x) => x.id !== d.id) ?? []);
            }}
          >
            削除
          </button>
        </div>
      ))}
    </div>
  );
}
