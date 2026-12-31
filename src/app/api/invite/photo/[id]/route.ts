import { photoFile } from "@/lib/invite-public";
import { inviteDb, isEditor, photosBucket } from "@/lib/invite-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return photoFile(await inviteDb(), await photosBucket(), (await params).id, new URL(request.url), isEditor);
}
