import { mediaFile } from "@/lib/invite-public";
import { photosBucket } from "@/lib/invite-server";

export const dynamic = "force-dynamic";

export const GET = async (request: Request, { params }: { params: Promise<{ ref: string[] }> }) =>
  mediaFile(await photosBucket(), (await params).ref.join("/"), request);
