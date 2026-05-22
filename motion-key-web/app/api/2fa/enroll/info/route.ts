// Unauthenticated endpoint the iPhone hits after scanning the QR / opening
// the email link, to show the user "you are about to enroll <email> on
// <serviceName>" before they confirm with Face ID.

import { NextResponse } from "next/server";
import { findActiveEnrollmentToken } from "@/lib/enrollment";
import { getServiceName } from "@/lib/service-info";
import type { EnrollInfoResponse } from "@/types/enrollment";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "token required" }, { status: 400 });
  }
  const enrollment = await findActiveEnrollmentToken(token);
  if (!enrollment) {
    return NextResponse.json({ error: "token invalid or expired" }, { status: 410 });
  }
  const res: EnrollInfoResponse = {
    serviceName: await getServiceName(
      undefined,
      req.headers.get("host") ?? undefined,
    ),
    userEmail: enrollment.user.email,
    expiresAt: enrollment.expiresAt.toISOString(),
  };
  return NextResponse.json(res);
}
