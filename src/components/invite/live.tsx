"use client";

import { useEffect, useState } from "react";
import { sanitizeConfig, type InviteConfig } from "@/lib/invite";
import { Invitation, type InvitationProps } from "./invitation";

/** What the editor sends its preview frame, and the frame's "ready" back. */
export type LiveMessage =
  | { type: "iv-config"; config: InviteConfig }
  | { type: "iv-look"; logoUrl: string | null }
  | { type: "iv-goto"; section: string }
  | { type: "iv-ready" };

/**
 * The invitation inside the editor's preview frame: it shows what is being
 * typed, before it is saved. Only the page that framed it, from the same
 * origin, is listened to.
 */
export function LiveInvitation(props: InvitationProps) {
  const [config, setConfig] = useState(props.config);
  const [logoUrl, setLogoUrl] = useState(props.logoUrl);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const message = event.data as LiveMessage | null;
      if (message?.type === "iv-config") setConfig(sanitizeConfig(message.config));
      if (message?.type === "iv-look") setLogoUrl(message.logoUrl);
      if (message?.type === "iv-goto") {
        // Not scrollIntoView: it would scroll the editor around this frame as well.
        const section = document.querySelector(`.${CSS.escape(message.section)}`);
        if (section) window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY, behavior: "smooth" });
      }
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "iv-ready" } satisfies LiveMessage, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return <Invitation {...props} config={config} logoUrl={logoUrl} rsvpClosed={!config.rsvpOpen} instant />;
}
