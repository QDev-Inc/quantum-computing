"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { currentPath, loginPath } from "@/lib/login-path";

/** Pages a visitor would not want to come back to after signing in. */
const NO_RETURN = new Set(["/", "/es", "/login", "/auth/callback"]);

/** A link to the sign-in page that brings the visitor back to what is on screen now. */
export function SignInLink({ id, className, children }: { id?: string; className?: string; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const returns = Boolean(pathname) && !NO_RETURN.has(pathname);

  // The address in the markup knows the page only. The query and the hash (a
  // chosen plan, a shared circuit) change without a render, so a press reads them.
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!returns || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    router.push(loginPath(currentPath()));
  };

  return (
    <Link id={id} href={loginPath(returns ? pathname : null)} onClick={go} className={className}>
      {children}
    </Link>
  );
}
