import { motionKey } from "@/lib/motion-key-instance";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return motionKey.routes.accountDelete(req, id);
}
