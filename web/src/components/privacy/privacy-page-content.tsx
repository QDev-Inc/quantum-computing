"use client";

import { useLocale } from "@/i18n";
import { isTutorMetered } from "@/lib/live-features";

// Bumped 2026-09-04 with the aggregate-telemetry amendment: "What we store"
// gained storeAggregates and "Retention" now says what happens to the host's
// access logs. A policy change nobody can date is a policy change nobody can
// audit, so this moves whenever privacyUi's claims do. Bumped 2026-12-06 when
// the contact address became QDEV's.
const LAST_UPDATED = "2026-12-06";
// The page says more once the tutor charges credits, so it carries the date those
// paragraphs were written.
const LAST_UPDATED_METERED = "2026-12-26";
// QDEV's address for anything about privacy, the one quantumdev.io's own
// privacy page gives.
const CONTACT_EMAIL = "info@quantumdev.io";

export function PrivacyPageContent() {
  const { t } = useLocale();
  const metered = isTutorMetered();

  return (
    <div className="max-w-3xl px-5 py-24 md:px-8">
      <header>
        <p className="eyebrow mb-4">
          {t("privacyUi.eyebrow")}
        </p>
        <h1 className="font-display text-display-2xl tracking-tight text-(--ink)">
          {t("privacyUi.title")}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-(--text-secondary)">
          {t("privacyUi.lead")}
        </p>
      </header>

      <div className="mt-10 space-y-10">
        <Section title={t("privacyUi.whatWeStore")}>
          <p>{t("privacyUi.storeLocal")}</p>
          <p>{t("privacyUi.storeCircuits")}</p>
          <p>{t("privacyUi.storeServerIntro")}</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t("privacyUi.storeEmail")}</li>
            <li>{t("privacyUi.storeProgress")}</li>
            <li>{t("privacyUi.storePrefs")}</li>
            <li>{t("privacyUi.storeHardware")}</li>
          </ul>
          <p>{t("privacyUi.storeTutor")}</p>
          {metered && (
            <>
              <p>{t("privacyUi.storeTutorRecords")}</p>
              <p>{t("privacyUi.storeTutorLogs")}</p>
            </>
          )}
          <p>{t("privacyUi.storeAggregates")}</p>
        </Section>

        <Section title={t("privacyUi.whatWeDont")}>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t("privacyUi.noAnalytics")}</li>
            <li>{t("privacyUi.noAds")}</li>
            <li>{t("privacyUi.noCookies")}</li>
            <li>{t("privacyUi.noThirdParty")}</li>
          </ul>
        </Section>

        <Section title={t("privacyUi.emails")}>
          <p>{t("privacyUi.emailsBody")}</p>
        </Section>

        <Section title={t("privacyUi.retention")}>
          <p>{t("privacyUi.retentionDelete")}</p>
          {metered && <p>{t("privacyUi.retentionTutor")}</p>}
          <p>{t("privacyUi.retentionLogs")}</p>
        </Section>

        <Section title={t("privacyUi.contact")}>
          <p>
            {t("privacyUi.contactBody")}{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="text-accent-dark underline underline-offset-2 focus-ring rounded"
            >
              {CONTACT_EMAIL}
            </a>
            .
          </p>
        </Section>
      </div>

      <p className="mt-12 text-xs text-caption">
        {t("privacyUi.lastUpdated", { date: metered ? LAST_UPDATED_METERED : LAST_UPDATED })}
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-base font-semibold text-(--ink)">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-(--text-secondary)">
        {children}
      </div>
    </section>
  );
}
