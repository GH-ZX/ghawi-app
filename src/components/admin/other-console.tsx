import { AdminBar, AdminTabs } from "./admin-bar";
import { InvitesConsole } from "./invites-console";

/** Admin → Other: every invitation and the people they belong to, as at invite.ghawi.app/dashboard. */
export function OtherConsole() {
  return (
    <div className="admin">
      <AdminBar where="other" />
      <main className="admin__main" data-wide>
        <AdminTabs current="other" />
        <InvitesConsole />
      </main>
    </div>
  );
}
