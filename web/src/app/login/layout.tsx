import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";

// The page is a client component, so its metadata lives here. Sign-in is not a
// page to index (docs/agent-access.md, pages.json exempt).
export const metadata: Metadata = {
  title: `Sign in — ${SITE_NAME}`,
  robots: { index: false, follow: false },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
