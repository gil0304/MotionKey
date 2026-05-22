// SDK exposed to the host application's login flow. The host uses this to:
//   1) decide whether a freshly-authenticated user needs 2FA
//   2) kick off a challenge + push to enrolled phones
//   3) later claim the approved challenge to set its own session
//
// The library does NOT touch the host's session cookie / JWT — the host
// owns that part of the auth boundary.

import { createChallenge as createChallengeRow } from "@/lib/challenge";
import { getServiceName } from "@/lib/service-info";
import type { MotionKeyContext, MotionKeyUser } from "./types";

export type CreatedChallenge = {
  challengeId: string;
  expiresAt: Date;
};

export type ApprovedChallenge = {
  challengeId: string;
  user: MotionKeyUser;
  accountId: string | null;
};

export function createSDK(ctx: MotionKeyContext) {
  return {
    /** True if the user has at least one active enrolled iPhone. */
    isUserEnrolled: async (userId: string): Promise<boolean> => {
      const count = await ctx.config.prisma.motionKeyAccount.count({
        where: { userId, revokedAt: null },
      });
      return count > 0;
    },

    /** Create a fresh login challenge for `userId`. */
    createChallenge: async (params: {
      userId: string;
      ipAddress?: string;
      userAgent?: string;
    }): Promise<CreatedChallenge> => {
      const c = await createChallengeRow({
        userId: params.userId,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      });
      return { challengeId: c.id, expiresAt: c.expiresAt };
    },

    /**
     * Push the challenge to every active iPhone the user has enrolled.
     * Returns the number of pushes that the provider accepted.
     */
    sendChallengePush: async (
      challengeId: string,
      opts: { browser: string; os: string; host?: string },
    ): Promise<{ delivered: number; skipped: number }> => {
      const challenge = await ctx.config.prisma.loginChallenge.findUnique({
        where: { id: challengeId },
        select: { userId: true },
      });
      if (!challenge) return { delivered: 0, skipped: 0 };
      const accounts = await ctx.config.prisma.motionKeyAccount.findMany({
        where: { userId: challenge.userId, revokedAt: null },
        select: { id: true, pushToken: true },
      });
      const serviceName = await getServiceName(ctx.config.baseURL, opts.host);
      let delivered = 0;
      let skipped = 0;
      for (const a of accounts) {
        if (!a.pushToken) {
          skipped++;
          continue;
        }
        const r = await ctx.config.push.send({
          pushToken: a.pushToken,
          accountId: a.id,
          challengeId,
          serviceName,
          browser: opts.browser,
          os: opts.os,
        });
        if (r.delivered) delivered++;
      }
      if (delivered === 0 && skipped > 0) {
        console.warn(
          `[motion-key:sdk] no enrolled iPhones have a push token for user; ` +
            `phone will only see this via /pending polling`,
        );
      }
      return { delivered, skipped };
    },

    /** Read challenge status (used by waiting screens). */
    getChallengeStatus: async (challengeId: string) => {
      const c = await ctx.config.prisma.loginChallenge.findUnique({
        where: { id: challengeId },
        select: { status: true, expiresAt: true },
      });
      if (!c) return null;
      if (c.status === "pending" && c.expiresAt.getTime() < Date.now()) {
        return "expired" as const;
      }
      return c.status;
    },

    /**
     * Called by the host's /login/complete equivalent after the PC sees
     * a `login:approved` WS event. Returns the user info if the challenge
     * is in approved state, else null. Host then sets its own session.
     */
    claimApprovedChallenge: async (
      challengeId: string,
    ): Promise<ApprovedChallenge | null> => {
      const c = await ctx.config.prisma.loginChallenge.findUnique({
        where: { id: challengeId },
        include: {
          user: { select: { id: true, email: true } },
        },
      });
      if (!c || c.status !== "approved") return null;
      return {
        challengeId: c.id,
        user: { id: c.user.id, email: c.user.email },
        accountId: c.approvedAccountId,
      };
    },
  };
}

export type MotionKeySDK = ReturnType<typeof createSDK>;
