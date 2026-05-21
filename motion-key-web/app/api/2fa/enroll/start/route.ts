import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSession, unauthorizedResponse } from "@/lib/session";
import { createEnrollmentToken } from "@/lib/enrollment";
import { buildEnrollmentURL, renderEnrollmentQR } from "@/lib/qr";
import { renderEnrollmentEmail, sendEmail } from "@/lib/email";
import type { EnrollStartRequest, EnrollStartResponse } from "@/types/enrollment";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return unauthorizedResponse();

  let body: EnrollStartRequest = {};
  try {
    body = (await req.json().catch(() => ({}))) as EnrollStartRequest;
  } catch {
    // empty body is fine — sendEmail defaults to false
  }

  const ipAddress = req.headers.get("x-forwarded-for") ?? undefined;
  const userAgent = req.headers.get("user-agent") ?? undefined;

  const enrollment = await createEnrollmentToken({
    userId: session.userId,
    ipAddress,
    userAgent,
  });

  const apiBase = process.env.APP_BASE_URL ?? `http://${req.headers.get("host") ?? "localhost:3000"}`;
  const enrollmentURL = buildEnrollmentURL(enrollment.token, apiBase);
  const qrDataURL = await renderEnrollmentQR(enrollmentURL);

  let emailed = false;
  if (body.sendEmail) {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { email: true },
    });
    if (user) {
      const rendered = renderEnrollmentEmail({
        email: user.email,
        enrollmentURL,
        expiresAt: enrollment.expiresAt,
      });
      try {
        await sendEmail({ to: user.email, ...rendered });
        emailed = true;
      } catch (e) {
        console.error("[enroll/start] email send failed:", e);
      }
    }
  }

  const resBody: EnrollStartResponse = {
    token: enrollment.token,
    enrollmentURL,
    qrDataURL,
    expiresAt: enrollment.expiresAt.toISOString(),
    emailed,
  };
  return NextResponse.json(resBody);
}
