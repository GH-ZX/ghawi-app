"use client";

import { createContext, useContext } from "react";
import { inviteAddress, invitePath, inviteUrl } from "@/lib/invite-domains";

/** The invitation being edited, for every panel of its editor. */
export const InviteContext = createContext("");

export function useInvite() {
  const id = useContext(InviteContext);
  return {
    id,
    address: inviteAddress(id),
    url: (slug = "") => inviteUrl(id, slug),
    /** The page on this same host: where previews open, with the editor's session. */
    path: (slug = "general") => invitePath(id, slug),
    /** An editor route, told which invitation it is for. */
    api: (route: "config" | "guests" | "rsvps" | "photos" | "song" | "image" | "media", params: Record<string, string | number> = {}) =>
      `/api/admin/invite/${route}?${new URLSearchParams({ invite: id, ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) })}`,
    logoUrl: (version: string | null) => (version ? `/api/invite/logo?invite=${id}&v=${encodeURIComponent(version)}` : null),
  };
}
