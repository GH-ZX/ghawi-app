"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_STYLE, type InviteStyle } from "@/lib/invite-style";

/** The invitation's drawings and name size, for the small parts that show up all over it. */
const StyleContext = createContext<InviteStyle>(DEFAULT_STYLE);

export const useStyle = () => useContext(StyleContext);

export function StyleProvider({ style, children }: { style: InviteStyle; children: ReactNode }) {
  return <StyleContext value={style}>{children}</StyleContext>;
}
