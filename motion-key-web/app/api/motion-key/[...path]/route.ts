// Single catch-all that demonstrates how a library consumer mounts the
// library. The demo *also* keeps the legacy /api/2fa and /api/mobile paths
// alive (see those route.ts files) so the iOS app keeps working without
// a per-account URL migration. New consumers should ONLY use this one.

import { motionKey } from "@/lib/motion-key-instance";

export const GET = motionKey.handlers.GET;
export const POST = motionKey.handlers.POST;
export const DELETE = motionKey.handlers.DELETE;
