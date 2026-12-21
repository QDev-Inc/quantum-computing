"use client";

import { useLocale } from "@/i18n";

/**
 * The page's heading. A client component because the page itself is rendered
 * at build time, in English, and these words follow the reader's language.
 */
export function PlaygroundHeader() {
  const { t } = useLocale();
  return (
    <header className="mb-8">
      <p className="eyebrow mb-4">{t("widgets.playground.eyebrow")}</p>
      <h1 className="font-display text-display-xl tracking-tight text-(--ink)">
        {t("playgroundUi.title")}
      </h1>
      <p className="mt-4 text-lg text-(--text-secondary) max-w-2xl leading-relaxed">
        {t("widgets.playground.intro")}
      </p>
    </header>
  );
}
