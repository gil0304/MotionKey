import { motionKey } from "@/lib/motion-key";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return motionKey.routes.challengeById(req, id);
}
