import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

const ttlSeconds = () => {
  const v = Number(process.env.CHALLENGE_TTL_SECONDS ?? 120);
  return Number.isFinite(v) && v > 0 ? v : 120;
};

export const createChallenge = async (
  prisma: PrismaClient,
  params: {
    userId: string;
    ipAddress?: string;
    userAgent?: string;
    ttlSeconds?: number;
  },
) => {
  const nonce = randomBytes(32).toString("base64url");
  const ttl = params.ttlSeconds ?? ttlSeconds();
  const expiresAt = new Date(Date.now() + ttl * 1000);
  return prisma.loginChallenge.create({
    data: {
      userId: params.userId,
      nonce,
      expiresAt,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    },
  });
};

export const findActiveChallenge = async (
  prisma: PrismaClient,
  challengeId: string,
) => {
  const challenge = await prisma.loginChallenge.findUnique({
    where: { id: challengeId },
  });
  if (!challenge) return null;
  if (challenge.status !== "pending" && challenge.status !== "opened") return null;
  if (challenge.expiresAt.getTime() < Date.now()) return null;
  return challenge;
};

export const markOpened = (prisma: PrismaClient, challengeId: string) =>
  prisma.loginChallenge.update({
    where: { id: challengeId },
    data: { status: "opened" },
  });

export const markApproved = (
  prisma: PrismaClient,
  challengeId: string,
  accountId: string,
) =>
  prisma.loginChallenge.update({
    where: { id: challengeId },
    data: {
      status: "approved",
      approvedAt: new Date(),
      approvedAccountId: accountId,
    },
  });

export const markRejected = (prisma: PrismaClient, challengeId: string) =>
  prisma.loginChallenge.update({
    where: { id: challengeId },
    data: { status: "rejected", rejectedAt: new Date() },
  });
