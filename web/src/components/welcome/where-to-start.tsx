"use client";

import type { ReactNode } from "react";
import { TransitionLink } from "@/components/transition-link";
import { PLACEMENT_QUIZ_HREF, STARTS, WHERE_TO_START_ID } from "@/lib/start-here";
import { useLocale } from "@/i18n";

/** One square per thing asked: filled for what the reader of this row can do, hollow for what they cannot. */
function Marks({ canDo }: { canDo: number }) {
  return (
    <span aria-hidden="true" data-can-do={canDo} className="flex gap-1.5">
      {[0, 1].map((i) => (
        <span
          key={i}
          className={`inline-block size-2 border border-(--text-primary) ${
            i < canDo ? "bg-(--text-primary)" : "bg-transparent"
          }`}
        />
      ))}
    </span>
  );
}

/**
 * "Where to start", above the learning path. Three rows, read from the top:
 * each says what someone can and cannot do yet, in terms they can test on the
 * spot, and names the lesson that starts there. The placement quiz settles a
 * doubt between the last two. The squares repeat the sentence as a form.
 */
export function WhereToStart({ title }: { title: ReactNode }) {
  const { t, locale } = useLocale();
  return (
    <section id={WHERE_TO_START_ID} aria-labelledby={`${WHERE_TO_START_ID}-heading`}>
      <div className="max-w-[1200px] px-5 pt-24 md:px-8">
        {title}
        <p className="mt-6 max-w-[36em] text-base text-(--text-secondary)">{t("home.startIntro")}</p>
        <ol role="list" className="mt-8 border-b border-(--border-hairline)">
          {STARTS.map(({ slug, canDo }) => (
            <li
              key={slug}
              className="grid gap-x-8 gap-y-3 border-t border-(--border-hairline) py-6 md:grid-cols-[4ch_minmax(0,1fr)_auto] md:items-baseline"
            >
              <Marks canDo={canDo} />
              <p className="max-w-[36em] text-base text-(--text-primary)">{t(`home.startRows.${canDo}`)}</p>
              <TransitionLink href={`/learn/${slug}`} className="text-action justify-self-start focus-ring rounded-xs">
                {t("home.startWith", { section: t(`glossaryUi.short.${slug}`) })}
              </TransitionLink>
            </li>
          ))}
        </ol>
        <p className="mt-6 max-w-[36em] text-sm text-(--text-secondary)">
          {t("home.startUnsure")}{" "}
          <TransitionLink href={PLACEMENT_QUIZ_HREF[locale]} className="text-action focus-ring rounded-xs">
            {t("home.startQuiz")}
          </TransitionLink>
        </p>
      </div>
    </section>
  );
}
