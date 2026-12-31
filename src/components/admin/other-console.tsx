"use client";

import { useState } from "react";
import { AdminBar, AdminTabs } from "./admin-bar";
import { InvitePanel } from "./invite-panel";
import { InvitesList, type InviteRow } from "./invites-list";

/** Admin → Other: every invitation, and the editor of the one picked. */
export function OtherConsole() {
  const [picked, setPicked] = useState<InviteRow | null>(null);
  return (
    <div className="admin">
      <AdminBar where="other" />
      <main className="admin__main" data-wide={picked ? true : undefined}>
        <AdminTabs current="other" />
        {picked ? <InvitePanel key={picked.id} invite={picked.id} label={picked.label} onBack={() => setPicked(null)} /> : <InvitesList onPick={setPicked} />}
      </main>
    </div>
  );
}
