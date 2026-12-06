import type { ReactNode } from "react";

/**
 * Admin pages stay in English, left to right, whatever language the site is
 * in (only the team's admin uses them). No box of its own (display: contents).
 */
export default function EnglishOnly({ children }: { children: ReactNode }) {
  return (
    <div dir="ltr" lang="en" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
