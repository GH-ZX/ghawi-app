import { tabIcon } from "@/lib/invite-public";
import { inviteDb } from "@/lib/invite-server";

export const dynamic = "force-dynamic";

export const GET = async (_: Request, { params }: { params: Promise<{ invite: string }> }) => tabIcon(await inviteDb(), (await params).invite);
