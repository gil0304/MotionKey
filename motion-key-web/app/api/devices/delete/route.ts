import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { readSession } from "@/lib/auth";
import type { DeviceDeleteRequest } from "@/types/device";

export async function POST(req: Request) {
  const auth = req.headers.get("authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice("Bearer ".length) : null;
  if (!token) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const session = await readSession(token);
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: DeviceDeleteRequest;
  try {
    body = (await req.json()) as DeviceDeleteRequest;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (!body.deviceId) {
    return NextResponse.json({ error: "deviceId required" }, { status: 400 });
  }

  const device = await prisma.trustedDevice.findUnique({ where: { id: body.deviceId } });
  if (!device || device.userId !== session.userId) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  await prisma.trustedDevice.update({
    where: { id: device.id },
    data: { isActive: false, revokedAt: new Date() },
  });
  return NextResponse.json({ ok: true });
}
