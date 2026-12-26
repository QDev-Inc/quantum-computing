"use client";

import type { ReactNode } from "react";
import { LocaleLink as Link } from "@/components/locale-link";
import { GLOSSARY } from "@/lib/glossary";
import { isAccountRequired, isAuthConfigured } from "@/lib/auth-config";
import { isSyncConfigured, isTutorMetered } from "@/lib/live-features";
import { TRIAL_QUESTIONS } from "@/lib/tutor";
import { pitchFor } from "@/lib/section-pitch";
import { CurriculumGrid } from "@/components/curriculum-grid";
import { WelcomeHero } from "@/components/welcome/hero";
import { Band, type FeatureBandProps } from "@/components/welcome/band";
import { SceneFrame } from "@/components/welcome/scene-frame";
import { TutorMock } from "@/components/welcome/tutor-mock";
import { PlaygroundMock } from "@/components/welcome/playground-mock";
import { ContinueReading } from "@/components/welcome/continue-reading";
import { WhereToStart } from "@/components/welcome/where-to-start";
import { WHERE_TO_START_ID } from "@/lib/start-here";
import { useLocale } from "@/i18n";
import type { Section } from "@/lib/sections";

const PARTNERS = ["Amazon Braket", "PennyLane", "IonQ", "IQM", "QuEra", "Rigetti"];

export interface HomePageContentProps {
  sections: Section[];
  summaries: string[];
  notebookTotal: number;
}

/**
 * The first lesson a newcomer is sent to. Prerequisites ends with a placement
 * quiz that routes a learner on (to Foundations if they are ready, back to
 * Linear Algebra if matrices are new), so it is the safest single door.
 */
const FIRST_LESSON_HREF = "/learn/00-prereqs";

function AuthCtas({
  align = "start",
  secondary = "curriculum",
  offerAccount,
  t,
}: {
  align?: "start" | "center";
  /** Ask for an account in the primary slot: this build needs one for the
      lessons, or the block around these links is about what an account does. */
  offerAccount: boolean;
  /** The text link beside the button: the learning path, or the block that picks a starting lesson. */
  secondary?: "curriculum" | "whereToStart";
  t: (key: string) => string;
}) {
  const accounts = isAuthConfigured();
  const justify = align === "center" ? "justify-center" : "";
  // The system's primary: the ink fill at 44px with gate-box corners.
  const primary =
    "surface-accent inline-flex h-11 items-center rounded-xs px-5 text-sm leading-none font-medium interactive focus-ring";
  return (
    <div>
      <div className={`flex flex-wrap items-center gap-x-8 gap-y-4 ${justify}`}>
        {offerAccount ? (
          <Link href="/login" className={primary}>
            {t("auth.signInOrCreate")}
          </Link>
        ) : (
          // Every lesson opens as it is, so the way in is the first lesson. The
          // primary slot used to hold an inert "Sign-up coming soon" badge,
          // which left a first visit with no way in above the fold.
          <>
            <Link href={FIRST_LESSON_HREF} className={primary}>
              {t("home.startFirstLesson")}
            </Link>
            {accounts && (
              <Link href="/login" className="text-action focus-ring rounded-xs">
                {t("home.signIn")}
              </Link>
            )}
          </>
        )}
        {secondary === "whereToStart" ? (
          <a href={`#${WHERE_TO_START_ID}`} className="text-action focus-ring rounded-xs">
            {t("home.findStart")}
          </a>
        ) : (
          <a href="#curriculum" className="text-action focus-ring rounded-xs">
            {t("home.exploreCurriculum")}
          </a>
        )}
      </div>
    </div>
  );
}

/** A section's title: the Jost lockup at the system's section size. */
function SectionTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="lockup text-[clamp(18px,1.6vw,24px)] leading-[1.2]">
      {children}
    </h2>
  );
}

/**
 * Client welcome surface — all learner-facing copy goes through t() so the
 * language selector updates the marketing page, not just chrome.
 * Server page.tsx only loads curriculum numbers + summaries.
 */
export function HomePageContent({
  sections,
  summaries,
  notebookTotal,
}: HomePageContentProps) {
  const { t } = useLocale();
  // What this build can actually do. A band or sentence that describes a
  // backend shows only when that backend is configured, so the page never
  // advertises what the live site cannot do (CLAUDE.md, rule 13).
  const synced = isAuthConfigured() && isSyncConfigured();
  const required = isAccountRequired();
  const tutor = isTutorMetered();

  const bands: FeatureBandProps[] = [
    {
      kicker: t("home.bandPlaygroundKicker"),
      title: t("home.bandPlaygroundTitle"),
      body: t("home.bandPlaygroundBody"),
      href: "/playground",
      linkLabel: t("home.bandPlaygroundCta"),
      // The product demonstrating itself: a qsim program types itself and the
      // real parser + kernel + diagram recompute live — not a photograph.
      visual: <PlaygroundMock />,
    },
    {
      kicker: t("home.bandHardwareKicker"),
      title: t("home.bandHardwareTitle"),
      body: t("home.bandHardwareBody"),
      // The hardware lesson, not /runbook: the Runbook is the progress page
      // (retention, streak, backup), and has nothing on hardware.
      href: "/learn/02-hardware",
      linkLabel: t("home.bandHardwareCta"),
      visual: <SceneFrame kind="fridge" label={t("home.sceneFridgeAlt")} />,
      flip: true,
    },
    {
      kicker: t("home.bandCurriculumKicker"),
      title: t("home.bandCurriculumTitle"),
      body: t(required ? "home.bandCurriculumBody" : "home.bandCurriculumBodyNoAccount", {
        notebooks: notebookTotal,
        sections: sections.length,
      }),
      href: "#curriculum",
      linkLabel: t("home.bandCurriculumCta"),
      visual: <SceneFrame kind="bloch" label={t("home.sceneBlochAlt")} />,
    },
  ];
  if (tutor) {
    bands.push({
      kicker: t("home.bandTutorKicker"),
      title: t("home.bandTutorTitle"),
      body: t("home.bandTutorBody", { trial: TRIAL_QUESTIONS }),
      href: "#curriculum",
      linkLabel: t("home.bandTutorCta"),
      visual: <TutorMock />,
      flip: true,
    });
  }

  const toolkit = [
    {
      title: t("home.toolChallengesTitle"),
      body: t("home.toolChallengesBody"),
      href: null as string | null,
    },
    {
      title: t("home.toolReviewTitle"),
      body: t("home.toolReviewBody"),
      href: "/review",
    },
    {
      title: t("home.toolGlossaryTitle"),
      body: t("home.toolGlossaryBody", { count: GLOSSARY.length }),
      href: "/glossary",
    },
  ];

  return (
    <div className="relative">
      <WelcomeHero
        eyebrow={t("home.eyebrow")}
        headlineLead={t("home.headlineLead")}
        headlineDimPre={t("home.headlineDimPre")}
        headlineDimPost={t("home.headlineDimPost")}
        subtitle={t(tutor ? "home.subtitleWithTutor" : "home.subtitle")}
        ctas={
          <>
            <AuthCtas align="start" secondary="whereToStart" offerAccount={required} t={t} />
            <ContinueReading />
          </>
        }
        hudLive={t("home.hudLive")}
        hudCounts={t("home.hudCounts", { sections: sections.length, notebooks: notebookTotal })}
        microBadges={[t("home.badgeFree"), t("home.badgeInBrowser"), t("home.badgeNoInstall")]}
      />

      <div className="flex flex-wrap items-baseline gap-x-8 gap-y-3 border-b border-(--border-hairline) px-5 py-6 md:px-8">
        <span className="eyebrow">{t("home.poweredBy")}</span>
        {PARTNERS.map((p) => (
          <span key={p} className="text-sm text-(--text-secondary)">
            {p}
          </span>
        ))}
      </div>

      <section>
        <div className="max-w-[1200px] px-5 pt-24 pb-24 md:px-8">
          <div className="mb-16">
            <SectionTitle>{t("home.featuresHeading")}</SectionTitle>
          </div>

          <div className="space-y-24">
            {bands.map((band) => (
              <Band key={band.kicker} {...band} />
            ))}
          </div>

          <div className="mt-24 grid gap-5 sm:grid-cols-3">
            {toolkit.map((tool) => {
              const inner = (
                <>
                  <h3 className="font-display text-xl font-medium text-(--text-primary)">
                    {tool.title}
                  </h3>
                  <p className="mt-2 text-sm text-(--mut) leading-relaxed">
                    {tool.body}
                  </p>
                </>
              );
              const chrome = "block h-full rounded-card glass p-6";
              return tool.href ? (
                <Link
                  key={tool.title}
                  href={tool.href}
                  className={`${chrome} hover:bg-(--surface-card-hover) hover:border-(--border-strong) interactive focus-ring`}
                >
                  {inner}
                </Link>
              ) : (
                <div key={tool.title} className={chrome}>
                  {inner}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="account-heading"
        className="border-y border-(--border-hairline)"
      >
        <div className="max-w-[1200px] px-5 py-24 md:px-8">
          <p className="eyebrow mb-5">{t("home.accountEyebrow")}</p>
          <h2
            id="account-heading"
            className="max-w-[18em] font-display text-display-xl text-(--text-primary) text-balance"
          >
            {t(synced ? "home.accountHeading" : "home.accountHeadingLocal")}
          </h2>
          <p className="mt-6 max-w-[36em] text-lg text-(--text-secondary)">
            {t(synced ? "home.accountBody" : "home.accountBodyLocal")}
          </p>
          <div className="mt-10">
            <AuthCtas align="start" offerAccount={required || synced} t={t} />
          </div>
          <p className="mt-8 text-sm text-(--text-secondary)">{t(required || synced ? "home.accountReassurance" : "home.accountReassuranceNoAccount")}</p>
        </div>
      </section>

      <WhereToStart
        title={<SectionTitle id={`${WHERE_TO_START_ID}-heading`}>{t("home.startHeading")}</SectionTitle>}
      />

      <section id="curriculum">
        <div className="max-w-[1200px] px-5 py-24 md:px-8">
          <div className="mb-12 flex items-baseline justify-between gap-6">
            <SectionTitle>{t("home.learningPath")}</SectionTitle>
            <span className="mono-label tabular-nums">
              {t("home.sectionsCount", { count: sections.length }, sections.length)}
            </span>
          </div>
          <CurriculumGrid
            sections={sections.map((section, i) => {
              // Prefer short localized card copy; fall back to manifest title
              // and GUIDE teaser so a missing slug never blanks a card.
              const titleKey = `sections.${section.slug}.title`;
              const summaryKey = `sections.${section.slug}.summary`;
              const localizedTitle = t(titleKey);
              const localizedSummary = t(summaryKey);
              const title =
                localizedTitle === titleKey ? section.title : localizedTitle;
              const summary =
                localizedSummary === summaryKey
                  ? summaries[i] || t("home.summaryFallback")
                  : localizedSummary;
              return {
                slug: section.slug,
                index: section.index,
                title,
                notebookCount: section.notebookCount,
                runnableCount: section.runnableCount,
                summary,
                pitch: pitchFor(section.slug, summary),
              };
            })}
          />
        </div>
      </section>
    </div>
  );
}
