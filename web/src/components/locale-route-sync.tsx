"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  LOCALE_EVENT,
  hasSpanishTwin,
  hasStoredLocale,
  localizePath,
  pathLocale,
  readStoredLocale,
  stripLocale,
  writeStoredLocale,
} from "@/i18n";

/** The page in the saved language, with the query string and fragment kept. */
function twinUrl(pathname: string): string {
  return (
    localizePath(pathname, readStoredLocale()) +
    window.location.search +
    window.location.hash
  );
}

/**
 * Keeps the address bar and the language in step on the pages that exist in
 * both languages (see i18n/routes.ts). Renders nothing.
 *
 * Arriving on a page:
 * - Under /es the page is Spanish whatever is saved. A first-time visitor has
 *   no saved language, so Spanish is saved for them: the lessons and tools
 *   behind the sign-up wall have one URL each and follow the saved language,
 *   and someone who arrived reading Spanish should keep reading it there. A
 *   visitor who had chosen English keeps that choice.
 * - On an English URL with a Spanish twin, a learner who chose Spanish is
 *   moved to the twin, so the address they copy is the page they are reading.
 *
 * Choosing a language in the selector: the provider saves the choice and fires
 * LOCALE_EVENT; this moves the page to its twin in that language. A page with
 * no twin stays where it is and re-renders in place.
 */
export function LocaleRouteSync() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!pathname) return;
    if (pathLocale(pathname) === "es") {
      if (!hasStoredLocale()) writeStoredLocale("es");
      return;
    }
    if (readStoredLocale() === "es" && hasSpanishTwin(pathname)) {
      router.replace(twinUrl(pathname));
    }
  }, [pathname, router]);

  useEffect(() => {
    const onChoice = () => {
      const here = window.location.pathname;
      if (!hasSpanishTwin(stripLocale(here))) return;
      const chosen = readStoredLocale();
      if ((pathLocale(here) ?? "en") === chosen) return;
      router.push(twinUrl(here));
    };
    window.addEventListener(LOCALE_EVENT, onChoice);
    return () => window.removeEventListener(LOCALE_EVENT, onChoice);
  }, [router]);

  return null;
}
