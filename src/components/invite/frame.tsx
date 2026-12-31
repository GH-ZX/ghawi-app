import type { ReactNode } from "react";
import type { Frame as FrameKind } from "@/lib/invite-style";
import { Spray } from "./drawings";

/** Around the two names on the first card, and on the thank-you page. */
export function Frame({ kind, children }: { kind: FrameKind; children: ReactNode }) {
  return (
    <div className="frame" data-frame={kind}>
      {children}
      {kind === "floral" ? (
        <>
          <Spray className="frame__spray" />
          <Spray className="frame__spray frame__spray--end" />
        </>
      ) : null}
    </div>
  );
}
