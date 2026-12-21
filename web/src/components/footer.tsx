"use client";

import { LocaleLink as Link } from "@/components/locale-link";
import { LogoMark } from "@/components/logo";
import { SITE_URL } from "@/lib/site";
import { SITE_FOOTER_ID } from "@/lib/layout-regions";
import { useLocale } from "@/i18n";
import { FoundingTenLink } from "@/components/founding-ten/founding-ten-link";

const REPO_URL = "https://github.com/QDev-Inc/quantum-computing";
const QDEV_URL = "https://quantumdev.io/";

// The design system's footer link: the label type in secondary ink that steps
// to primary on hover.
const linkClass =
  "text-sm leading-none font-medium text-(--text-secondary) hover:text-(--text-primary) interactive focus-ring rounded-xs";

/* The quantumdev.io footer: a hairline top, the mark and the links on one
   line, the copyright and the domain in mono on another, with Privacy in
   caption ink between them. */
export function Footer() {
  const { t, locale } = useLocale();
  return (
    <footer
      id={SITE_FOOTER_ID}
      className="mt-32 border-t border-(--border-hairline) px-5 py-10 md:px-8"
    >
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <a
          href={QDEV_URL}
          aria-label={t("footer.qdevHome")}
          className="inline-flex shrink-0 self-start rounded-xs text-(--text-primary) focus-ring"
        >
          <LogoMark size={20} />
        </a>
        <nav
          aria-label={t("footer.ariaLabel")}
          className="flex flex-wrap items-center gap-x-8 gap-y-3"
        >
          <Link href="/playground" className={linkClass}>
            {t("nav.playground")}
          </Link>
          <Link href="/runbook" className={linkClass}>
            {t("nav.runbook")}
          </Link>
          <Link href="/credentials" className={linkClass}>
            {t("nav.credentials")}
          </Link>
          <Link href="/glossary" className={linkClass}>
            {t("nav.glossary")}
          </Link>
          <Link href="/changelog" className={linkClass}>
            {t("nav.changelog")}
          </Link>
          <Link href="/review" className={linkClass}>
            {t("nav.review")}
          </Link>
          <Link href="/pricing" className={linkClass}>
            {t("nav.pricing")}
          </Link>
          <Link href="/agents" className={linkClass}>
            {t("footer.agents")}
          </Link>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {t("nav.github")}
          </a>
        </nav>
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Link
          href="/privacy"
          className="text-xs text-(--text-secondary) hover:text-(--text-primary) interactive focus-ring rounded-xs"
        >
          {t("nav.privacy")}
        </Link>
        <FoundingTenLink locale={locale} />
      </div>
      <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <p className="mono-label">{t("footer.copyright")}</p>
        <p className="mono-label">{new URL(SITE_URL).host}</p>
      </div>
    </footer>
  );
}
