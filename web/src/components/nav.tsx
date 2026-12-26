"use client";

import { LocaleLink as Link } from "@/components/locale-link";
import { usePathname } from "next/navigation";
import { LogoMark } from "./logo";
import { ThemeToggle } from "./theme-toggle";
import { ReviewNavBadge } from "./review-nav-badge";
import { LessonMenuButton } from "./lesson-menu-button";
import { AccountMenu } from "./auth/account-menu";
import { LanguageSelector } from "./language-selector";
import { isAuthConfigured } from "@/lib/auth-config";
import { SITE_HEADER_ID, SITE_LINKS_ROW_ID } from "@/lib/layout-regions";
import { stripLocale, useLocale } from "@/i18n";

// The design system's nav link: the label type in secondary ink that steps to
// primary on hover. The current page's link is primary with a 1px ink
// underline lying on the bar's bottom edge. One recipe for both rows, so the
// two renderings cannot drift.
const navLink =
  "inline-flex h-full shrink-0 items-center border-b border-transparent text-sm leading-none font-medium whitespace-nowrap text-(--text-secondary) hover:text-(--text-primary) aria-[current=page]:border-(--accent) aria-[current=page]:text-(--text-primary) interactive focus-ring";

// hrefs here are the English paths; the Spanish twin of a page (/es/pricing)
// is the same destination, so the prefix is dropped before comparing.
function isCurrent(pathname: string | null, href: string) {
  if (!pathname) return false;
  const here = stripLocale(pathname);
  return here === href || here.startsWith(`${href}/`);
}

/**
 * The destinations, in one order for both rows. What a reader studies with
 * comes first (the lessons, the glossary, their own progress), then the tools
 * and the records, and pricing last: on a phone the row runs off the edge, and
 * what is cut off is the end of it.
 *
 * "Your progress" is /workspace. It needs no account, so it is linked here
 * while accounts are off. With accounts on the page belongs to a signed-in
 * learner, and the account menu carries it instead.
 */
function SiteLinks() {
  const { t } = useLocale();
  const pathname = usePathname();
  const NAV: { href: string; within?: string; label: string }[] = [
    // The lessons live on the home page's learning path; a lesson page counts
    // as being inside this destination.
    { href: "/#curriculum", within: "/learn", label: t("nav.lessons") },
    { href: "/glossary", label: t("nav.glossary") },
    ...(isAuthConfigured() ? [] : [{ href: "/workspace", label: t("nav.progress") }]),
    { href: "/playground", label: t("nav.playground") },
    { href: "/runbook", label: t("nav.runbook") },
    { href: "/credentials", label: t("nav.credentials") },
    { href: "/pricing", label: t("nav.pricing") },
  ];
  return (
    <>
      {NAV.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          aria-current={isCurrent(pathname, n.within ?? n.href) ? "page" : undefined}
          className={navLink}
        >
          {n.label}
        </Link>
      ))}
    </>
  );
}

/* The quantumdev.io nav: a sticky 56px bar, the canvas at 80% over a 12px
   blur, a hairline bottom. The mark sits at the left with the product's
   lockup beside it; the links hang from the right. It is the one translucent
   surface on the site. Dark mixes 95% canvas so the links stay above 4.5:1
   over whatever scrolls beneath, as on quantumdev.io.

   Only the bar is sticky. Below lg the links move to a row under it that is
   its own landmark outside the header, so it scrolls away with the page and a
   phone gives the bar's 56px to the site, not 100. --site-nav-h in globals.css
   is the height that stays pinned. */
export function Nav() {
  const { t } = useLocale();
  const pathname = usePathname();
  return (
    <>
    <header
      id={SITE_HEADER_ID}
      className="sticky top-0 z-50 border-b border-(--border-hairline) bg-[color-mix(in_srgb,var(--bg-canvas)_80%,transparent)] backdrop-blur-[12px] dark:bg-[color-mix(in_srgb,var(--bg-canvas)_95%,transparent)]"
    >
      <div data-nav-row="bar" className="flex h-14 items-center gap-6 px-5 md:px-8">
        <LessonMenuButton />
        <Link
          href="/"
          // The accessible name is the product's full name; the lockup beside
          // the mark is its short form and is hidden from assistive tech so
          // the link is not announced twice.
          aria-label={t("nav.brand")}
          className="inline-flex shrink-0 items-center gap-3 rounded-xs text-(--text-primary) focus-ring"
        >
          <LogoMark size={20} />
          <span aria-hidden="true" className="lockup text-[15px] leading-none">
            {t("nav.product")}
          </span>
        </Link>

        {/* From lg the links sit in the bar. Below it they move to the row
            under the bar, where they have the whole width. */}
        <nav
          aria-label={t("nav.site")}
          data-nav-row="links"
          className="ml-auto hidden h-14 items-center gap-5 lg:flex xl:gap-8"
        >
          <SiteLinks />
          <ReviewNavBadge
            current={isCurrent(pathname, "/review")}
            className={`${navLink} gap-1.5`}
          />
        </nav>

        {/* min-w-0 lets this rail compress: the account email truncates
            rather than pushing the page wide. */}
        <div
          data-nav-row="actions"
          className="ml-auto flex min-w-0 items-center justify-end gap-3 lg:ml-0"
        >
          <AccountMenu />
          <LanguageSelector />
          <ThemeToggle />
        </div>
      </div>

    </header>

    {/* The same destinations on a row under the bar below lg: one scrollable
        line on a hairline, so every link is reachable on the narrowest phone.
        Review leads, because it is the one destination carrying a live count
        the reader should not have to scroll sideways to find. */}
    <nav
      id={SITE_LINKS_ROW_ID}
      aria-label={t("nav.site")}
      data-nav-row="links-small"
      className="flex h-11 items-center gap-6 overflow-x-auto border-b border-(--border-hairline) px-5 md:px-8 lg:hidden"
    >
      <ReviewNavBadge
        current={isCurrent(pathname, "/review")}
        className={`${navLink} gap-1.5`}
      />
      <SiteLinks />
    </nav>
    </>
  );
}
