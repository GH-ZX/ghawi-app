import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InviteCodeForm, InviteStudio } from "@/components/admin/invite-studio";
import { inviteFontVariables } from "@/lib/invite-fonts";
import { ownerOf } from "@/lib/invite-owner";
import { inviteDb, inviteExists, isEditor } from "@/lib/invite-server";
import "@/styles/admin-invite.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "تعديل الدعوة", robots: { index: false, follow: false } };

/**
 * One invitation's editor: sero.ghawi.app/edit, invite.ghawi.app/p/<id>/edit.
 * Its owner signs in here with a code and reaches this invitation only.
 */
export default async function InviteEditPage({ params }: { params: Promise<{ invite: string }> }) {
  const { invite } = await params;
  const db = await inviteDb();
  if (!db || !(await inviteExists(db, invite))) notFound();
  if (!(await isEditor(invite))) return <InviteCodeForm invite={invite} />;
  return (
    <div className={`admin ${inviteFontVariables}`}>
      <InviteStudio invite={invite} owner={await ownerOf(db, invite)} />
    </div>
  );
}
