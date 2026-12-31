/*
 * Which invitations have a subdomain of their own. `next.config.ts` rewrites
 * each one onto /invite/<id>, and wrangler.jsonc must list it as a custom
 * domain. Every other invitation (made in Admin → Other) lives at
 * <the general domain>/p/<id> and needs neither.
 *
 * Plain data with no imports: next.config.ts loads it before the app exists.
 */

export const INVITE_ROOT = "ghawi.app";

/** invitation id → its subdomain of INVITE_ROOT. */
export const INVITE_DOMAINS: Record<string, string> = {
  invite: "invite",
  sero: "sero",
};

/** The general invitation: a neutral sample, and what new ones start as a copy of. */
export const MAIN_INVITE = "invite";

/** Where everybody edits their invitation: the people it belongs to, and the site's admin over all of them. */
export const DASHBOARD_ADDRESS = `${INVITE_DOMAINS[MAIN_INVITE]}.${INVITE_ROOT}/dashboard`;
export const DASHBOARD_URL = `https://${DASHBOARD_ADDRESS}`;

/** An invitation's id: lowercase Latin, digits and dashes. */
export const INVITE_ID = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/;

export const isInviteId = (value: unknown): value is string => typeof value === "string" && INVITE_ID.test(value);

/** Where an invitation lives, without the protocol: "sero.ghawi.app" or "invite.ghawi.app/p/lina". */
export function inviteAddress(id: string): string {
  const own = Object.prototype.hasOwnProperty.call(INVITE_DOMAINS, id) ? INVITE_DOMAINS[id] : null;
  return own ? `${own}.${INVITE_ROOT}` : `${INVITE_DOMAINS[MAIN_INVITE]}.${INVITE_ROOT}/p/${id}`;
}

/** An invitation's general link, or one guest's. */
export const inviteUrl = (id: string, slug = "") => `https://${inviteAddress(id)}${slug ? `/${slug}` : ""}`;

/** The page inside the app that every one of those addresses is rewritten to. */
export const invitePath = (id: string, slug = "general") => `/invite/${id}/${slug}`;
