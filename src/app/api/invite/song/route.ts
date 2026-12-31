import { songFile } from "@/lib/invite-public";
import { inviteDb, photosBucket } from "@/lib/invite-server";

export const dynamic = "force-dynamic";

export const GET = async (request: Request) => songFile(await inviteDb(), await photosBucket(), request);
