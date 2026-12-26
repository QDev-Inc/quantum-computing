"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { SignInPanel } from "@/components/auth/sign-in-panel";
import { useAuth } from "@/components/auth/auth-provider";
import { isAuthConfigured } from "@/lib/auth-config";
import { isSafeNext } from "@/lib/oauth-inflight";
import { SITE_NAME } from "@/lib/site";

export default function LoginPage() {
  const router = useRouter();
  const { status } = useAuth();

  useEffect(() => {
    if (status !== "authenticated") return;
    // Someone already signed in has nothing to do here: take them where ?next=
    // says, only ever a path on this site.
    const next = new URLSearchParams(window.location.search).get("next");
    router.replace(isSafeNext(next) ? next : "/workspace");
  }, [status, router]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-5xl items-center justify-center px-4 py-16 sm:px-6 lg:px-8">
      {!isAuthConfigured() ? (
        <div className="w-full max-w-[24rem] rounded-card border border-(--bd) bg-(--surface-1) p-6 text-center">
          <p className="font-display text-display-md tracking-tight text-(--ink)">
            {SITE_NAME}
          </p>
          <p className="mt-2 text-sm text-(--text-secondary)">
            Free accounts are coming soon.
          </p>
        </div>
      ) : (
        <SignInPanel />
      )}
    </div>
  );
}
