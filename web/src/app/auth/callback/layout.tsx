import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";

// The sign-in return address. The page is a client component, so its metadata
// lives here; it has no content of its own to index.
export const metadata: Metadata = {
  title: `Signing in — ${SITE_NAME}`,
  robots: { index: false, follow: false },
};

export default function AuthCallbackLayout({ children }: { children: React.ReactNode }) {
  return children;
}
