import { saveReply } from "@/lib/invite-public";
import { inviteDb } from "@/lib/invite-server";

export const dynamic = "force-dynamic";

export const POST = async (request: Request) => saveReply(await inviteDb(), request);
