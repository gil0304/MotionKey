// Called by the iPhone after Face ID. It posts the freshly generated public
// key + optional push token. We consume the enrollment token and create a
// MotionKeyAccount in a transaction.

import { NextResponse } from "next/server";
import {
  completeEnrollment,
  findActiveEnrollmentToken,
} from "@/lib/enrollment";
import { getServiceName } from "@/lib/service-info";
import type {
  EnrollCompleteRequest,
  EnrollCompleteResponse,
} from "@/types/enrollment";

export async function POST(req: Request) {
  let body: EnrollCompleteRequest;
  try {
    body = (await req.json()) as EnrollCompleteRequest;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (!body.token || !body.label || !body.publicKey) {
    return NextResponse.json({ error: "missing fields" }, { status: 400 });
  }
  // sanity check: 32 raw bytes -> 44 base64 chars (with padding), 43 without
  if (body.publicKey.length < 40 || body.publicKey.length > 60) {
    return NextResponse.json({ error: "invalid publicKey shape" }, { status: 400 });
  }

  const enrollment = await findActiveEnrollmentToken(body.token);
  if (!enrollment) {
    return NextResponse.json({ error: "token invalid or expired" }, { status: 410 });
  }

  const account = await completeEnrollment({
    tokenId: enrollment.id,
    userId: enrollment.userId,
    label: body.label.slice(0, 100),
    publicKey: body.publicKey,
    pushToken: body.pushToken,
  });

  const apiBase =
    process.env.APP_BASE_URL ??
    `http://${req.headers.get("host") ?? "localhost:3000"}`;

  const resBody: EnrollCompleteResponse = {
    accountId: account.id,
    userId: enrollment.userId,
    userEmail: enrollment.user.email,
    serviceName: await getServiceName(
      apiBase,
      req.headers.get("host") ?? undefined,
    ),
    serviceBaseURL: apiBase,
  };
  return NextResponse.json(resBody);
}
