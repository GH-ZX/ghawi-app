import { calendarFile } from "@/lib/invite-public";
import { inviteDb } from "@/lib/invite-server";

export const dynamic = "force-dynamic";

export const GET = async (request: Request) => calendarFile(await inviteDb(), new URL(request.url));
