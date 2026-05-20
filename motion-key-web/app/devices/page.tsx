import { DeviceList } from "@/components/DeviceList";

export default function DevicesPage() {
  return (
    <div className="shell">
      <div className="card">
        <h1>登録済み端末</h1>
        <DeviceList />
      </div>
    </div>
  );
}
