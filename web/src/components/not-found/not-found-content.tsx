"use client";

import { LocaleLink as Link } from "@/components/locale-link";
import { useLocale } from "@/i18n";

/**
 * The body of the 404 page. The static export writes it to /404.html; the
 * host has to be told to serve that file for a missing path (see the cutover
 * runbook), otherwise a mistyped address shows the home page under a 404.
 */
export function NotFoundContent() {
  const { t } = useLocale();

  return (
    <div className="max-w-3xl px-5 py-24 md:px-8">
      <p className="eyebrow mb-4">{t("notFound.eyebrow")}</p>
      <h1 className="font-display text-display-2xl tracking-tight text-(--ink)">
        {t("notFound.title")}
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-(--text-secondary)">{t("notFound.body")}</p>
      <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
        <li>
          <Link href="/" className="text-action">
            {t("notFound.home")}
          </Link>
        </li>
        <li>
          <Link href="/#curriculum" className="text-action">
            {t("notFound.curriculum")}
          </Link>
        </li>
        <li>
          <Link href="/glossary" className="text-action">
            {t("notFound.glossary")}
          </Link>
        </li>
      </ul>
    </div>
  );
}
