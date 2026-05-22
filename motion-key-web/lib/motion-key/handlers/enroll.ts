// Enrollment handlers: start (authed) / info (token) / complete (token).

import {
  completeEnrollment,
  createEnrollmentToken,
  findActiveEnrollmentToken,
} from "@/lib/enrollment";
import { buildEnrollmentURL, renderEnrollmentQR } from "@/lib/qr";
import { getServiceName } from "@/lib/service-info";
import { renderEnrollmentEmail } from "../email-templates";
import type { MotionKeyContext } from "../types";
import type {
  EnrollStartRequest,
  EnrollStartResponse,
  EnrollInfoResponse,
  EnrollCompleteRequest,
  EnrollCompleteResponse,
} from "@/types/enrollment";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });

export async function enrollStart(req: Request, ctx: MotionKeyContext): Promise<Response> {
  const user = await ctx.config.getCurrentUser(req);
  if (!user) return json({ error: "unauthorized" }, 401);

  let body: EnrollStartRequest = {};
  try {
    body = (await req.json().catch(() => ({}))) as EnrollStartRequest;
  } catch {
    // empty body is fine
  }

  const ipAddress = req.headers.get("x-forwarded-for") ?? undefined;
  const userAgent = req.headers.get("user-agent") ?? undefined;
  const enrollment = await createEnrollmentToken({
    userId: user.id,
    ipAddress,
    userAgent,
  });

  const enrollmentURL = buildEnrollmentURL(enrollment.token, ctx.config.baseURL);
  const qrDataURL = await renderEnrollmentQR(enrollmentURL);

  let emailed = false;
  if (body.sendEmail && ctx.config.email) {
    const serviceName = await getServiceName(
      ctx.config.baseURL,
      req.headers.get("host") ?? undefined,
    );
    const rendered = renderEnrollmentEmail({
      email: user.email,
      serviceName,
      enrollmentURL,
      expiresAt: enrollment.expiresAt,
    });
    try {
      await ctx.config.email.send({ to: user.email, ...rendered });
      emailed = true;
    } catch (e) {
      console.error("[motion-key:enroll/start] email send failed:", e);
    }
  }

  const res: EnrollStartResponse = {
    token: enrollment.token,
    enrollmentURL,
    qrDataURL,
    expiresAt: enrollment.expiresAt.toISOString(),
    emailed,
  };
  return json(res);
}

export async function enrollInfo(req: Request, ctx: MotionKeyContext): Promise<Response> {
  const url = new URL(req.url);
  const token = url.searchParams.get("token");
  if (!token) return json({ error: "token required" }, 400);
  const enrollment = await findActiveEnrollmentToken(token);
  if (!enrollment) return json({ error: "token invalid or expired" }, 410);
  const res: EnrollInfoResponse = {
    serviceName: await getServiceName(
      ctx.config.baseURL,
      req.headers.get("host") ?? undefined,
    ),
    userEmail: enrollment.user.email,
    expiresAt: enrollment.expiresAt.toISOString(),
  };
  return json(res);
}

export async function enrollComplete(req: Request, ctx: MotionKeyContext): Promise<Response> {
  let body: EnrollCompleteRequest;
  try {
    body = (await req.json()) as EnrollCompleteRequest;
  } catch {
    return json({ error: "invalid json" }, 400);
  }
  if (!body.token || !body.label || !body.publicKey) {
    return json({ error: "missing fields" }, 400);
  }
  if (body.publicKey.length < 40 || body.publicKey.length > 60) {
    return json({ error: "invalid publicKey shape" }, 400);
  }
  const enrollment = await findActiveEnrollmentToken(body.token);
  if (!enrollment) return json({ error: "token invalid or expired" }, 410);

  const account = await completeEnrollment({
    tokenId: enrollment.id,
    userId: enrollment.userId,
    label: body.label.slice(0, 100),
    publicKey: body.publicKey,
    pushToken: body.pushToken,
  });

  const res: EnrollCompleteResponse = {
    accountId: account.id,
    userId: enrollment.userId,
    userEmail: enrollment.user.email,
    serviceName: await getServiceName(
      ctx.config.baseURL,
      req.headers.get("host") ?? undefined,
    ),
    serviceBaseURL: ctx.config.baseURL,
  };
  return json(res);
}
