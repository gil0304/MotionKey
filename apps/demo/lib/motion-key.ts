// The configured Motion Key library instance for this demo host.
//
// This is the only "wiring" file an integrator needs. ~15 lines.

import {
  apnsProviderFromEnv,
  ConsolePushProvider,
  createMotionKey,
  emailProviderFromEnv,
} from "@motion-key/server";
import { prisma } from "./db";
import { getSession } from "./session";
import { publish } from "./websocket";

export const motionKey = createMotionKey({
  prisma,
  baseURL:
    process.env.APP_BASE_URL ??
    `http://localhost:${process.env.PORT ?? 3000}`,
  serviceName: process.env.APP_NAME,
  push: apnsProviderFromEnv() ?? new ConsolePushProvider(),
  email: emailProviderFromEnv(),
  getCurrentUser: async () => {
    const s = await getSession();
    return s ? { id: s.userId, email: s.email } : null;
  },
  publish,
});
