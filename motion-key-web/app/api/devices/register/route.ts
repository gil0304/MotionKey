import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { readSession } from "@/lib/auth";
import type {
  DeviceRegisterRequest,
  DeviceRegisterResponse,
} from "@/types/device";

// TODO: real session lookup. For now we read a Bearer token from Authorization.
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

  let body: DeviceRegisterRequest;
  try {
    body = (await req.json()) as DeviceRegisterRequest;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (!body.deviceName || !body.deviceType || !body.publicKey) {
    return NextResponse.json({ error: "missing fields" }, { status: 400 });
  }

  const device = await prisma.trustedDevice.create({
    data: {
      userId: session.userId,
      deviceName: body.deviceName,
      deviceType: body.deviceType,
      publicKey: body.publicKey,
      pushToken: body.pushToken,
    },
  });

  const res: DeviceRegisterResponse = { deviceId: device.id };
  return NextResponse.json(res);
}
