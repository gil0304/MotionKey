// The configured Motion Key library instance for this host (the demo).
//
// In a future world where the lib is published, this file shrinks to ~15 lines
// in the consumer's project — they bring their own prisma / session / providers.

import { prisma } from "./db";
import { getSession } from "./session";
import { publish } from "./websocket";
import {
  apnsProviderFromEnv,
  ConsolePushProvider,
  createMotionKey,
  emailProviderFromEnv,
} from "./motion-key";

export const motionKey = createMotionKey({
  prisma,
  baseURL:
    process.env.APP_BASE_URL ??
    `http://localhost:${process.env.PORT ?? 3000}`,
  serviceName: process.env.APP_NAME, // optional override; else <title> auto-fetch
  push: apnsProviderFromEnv() ?? new ConsolePushProvider(),
  email: emailProviderFromEnv(),
  getCurrentUser: async () => {
    const s = await getSession();
    return s ? { id: s.userId, email: s.email } : null;
  },
  publish,
});
