import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SITE_NAME } from "@/lib/site";

// The page itself is a client component, so its metadata lives here. The nav
// links it from every page while accounts are off; like the other tools it is
// one browser's own data, so there is nothing in it for a search engine.
export const metadata: Metadata = {
  title: `Your progress — ${SITE_NAME}`,
  robots: { index: false, follow: false },
  description: "What is due for review, the lesson to go on with, and what you have retained, from this browser's progress.",
};

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return children;
}
