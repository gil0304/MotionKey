import { randomBytes } from "node:crypto";
import { prisma } from "./db";

const ttlSeconds = () => {
  const v = Number(process.env.ENROLLMENT_TTL_SECONDS ?? 600);
  return Number.isFinite(v) && v > 0 ? v : 600;
};

export const createEnrollmentToken = async (params: {
  userId: string;
  ipAddress?: string;
  userAgent?: string;
}) => {
  // url-safe random — fits in QR + URL without escaping.
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(Date.now() + ttlSeconds() * 1000);
  return prisma.enrollmentToken.create({
    data: {
      userId: params.userId,
      token,
      expiresAt,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    },
  });
};

export const findActiveEnrollmentToken = async (token: string) => {
  const row = await prisma.enrollmentToken.findUnique({
    where: { token },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!row) return null;
  if (row.status !== "pending") return null;
  if (row.expiresAt.getTime() < Date.now()) return null;
  return row;
};

/** Marks the token as completed and creates the MotionKeyAccount in one tx. */
export const completeEnrollment = async (params: {
  tokenId: string;
  userId: string;
  label: string;
  publicKey: string;
  pushToken?: string;
}) =>
  prisma.$transaction(async (tx) => {
    const account = await tx.motionKeyAccount.create({
      data: {
        userId: params.userId,
        label: params.label,
        publicKey: params.publicKey,
        pushToken: params.pushToken,
      },
    });
    await tx.enrollmentToken.update({
      where: { id: params.tokenId },
      data: {
        status: "completed",
        completedAt: new Date(),
        completedById: account.id,
      },
    });
    return account;
  });
