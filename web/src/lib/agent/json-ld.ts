import { GLOSSARY, readableText, termSlug } from "@/lib/glossary";
import { GLOSSARY_ES, GLOSSARY_TERM_ES } from "@/lib/glossary-es";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { localizePath } from "@/i18n/routes";
import type { Locale } from "@/i18n/types";
import { abs, glossaryTermPath, lessonPath, notebookDownloadPath } from "./urls";

// schema.org markup for the home page, each lesson and the glossary index.
//
// What it says is what the page says: a free course in two languages, its
// lessons in order, how long each takes, which notebooks come with it and
// which terms it teaches. It says nothing about prices, offers, accounts or
// hardware (R2 in docs/agent-access.md), and __tests__/agent/json-ld.test.ts
// fails on any key that names one. The glossary term pages keep their own
// DefinedTerm markup in components/glossary/term-page-view.tsx.

/** QDEV, the organisation quantumdev.io describes with this id. */
export const PUBLISHER_ID = "https://quantumdev.io/#organization";
export const COURSE_ID = `${SITE_URL}/#course`;
const WEBSITE_ID = `${SITE_URL}/#website`;

const COURSE_NAME: Record<Locale, string> = {
  en: "Quantum computing, from linear algebra to hybrid jobs",
  es: "Computación cuántica, del álgebra lineal a los trabajos híbridos",
};
const COURSE_DESCRIPTION: Record<Locale, string> = {
  en: "A free course in eight lessons with notebooks that run in the browser on a quantum simulator. No account or AWS account is needed.",
  es: "Un curso gratuito en ocho lecciones con cuadernos que se ejecutan en el navegador sobre un simulador cuántico. No hace falta una cuenta ni una cuenta de AWS.",
};
const GLOSSARY_NAME: Record<Locale, string> = {
  en: "Quantum computing glossary",
  es: "Glosario de computación cuántica",
};

export interface LessonRef {
  slug: string;
  title: string;
}

export interface LessonData extends LessonRef {
  description: string;
  minutes: number;
  dirName: string;
  notebooks: Array<{ filename: string; title?: string }>;
}

/** Serialise for a <script type="application/ld+json">; `<` can never close the element. */
export function jsonLdScript(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** ISO 8601 duration for a whole number of minutes: 90 → PT1H30M. */
export function isoDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return `PT${h ? `${h}H` : ""}${rest || !h ? `${rest}M` : ""}`;
}

function course(locale: Locale, lessons: LessonRef[]) {
  return {
    "@type": "Course",
    "@id": COURSE_ID,
    name: COURSE_NAME[locale],
    description: COURSE_DESCRIPTION[locale],
    url: `${SITE_URL}${localizePath("/", locale)}`,
    inLanguage: ["en", "es"],
    isAccessibleForFree: true,
    publisher: { "@id": PUBLISHER_ID },
    hasPart: lessons.map((l, i) => ({
      "@type": "LearningResource",
      position: i + 1,
      name: l.title,
      url: abs(lessonPath(l.slug)),
    })),
  };
}

/** The home page: the site and the course it carries. */
export function homeJsonLd(locale: Locale, lessons: LessonRef[]) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        name: SITE_NAME,
        url: SITE_URL,
        inLanguage: ["en", "es"],
        publisher: { "@id": PUBLISHER_ID },
      },
      course(locale, lessons),
    ],
  };
}

/** One lesson page, with the breadcrumb that leads to it. */
export function lessonJsonLd(lesson: LessonData) {
  const url = abs(lessonPath(lesson.slug));
  const teaches = GLOSSARY.filter((g) => g.section === lesson.slug).map((g) => ({
    "@type": "DefinedTerm",
    name: g.term,
    url: abs(glossaryTermPath(termSlug(g.term), "en")),
  }));
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "LearningResource",
        name: lesson.title,
        description: lesson.description,
        url,
        inLanguage: ["en", "es"],
        isAccessibleForFree: true,
        timeRequired: isoDuration(lesson.minutes),
        isPartOf: { "@id": COURSE_ID },
        ...(teaches.length ? { teaches } : {}),
        ...(lesson.notebooks.length
          ? {
              hasPart: lesson.notebooks.map((nb) => ({
                "@type": "LearningResource",
                learningResourceType: "notebook",
                name: nb.title ?? nb.filename,
                encodingFormat: "application/x-ipynb+json",
                url: abs(notebookDownloadPath(lesson.dirName, nb.filename)),
              })),
            }
          : {}),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: SITE_URL },
          { "@type": "ListItem", position: 2, name: lesson.title, item: url },
        ],
      },
    ],
  };
}

/** The glossary index: every term, with its definition written out as text. */
export function glossaryJsonLd(locale: Locale) {
  return {
    "@context": "https://schema.org",
    "@type": "DefinedTermSet",
    name: GLOSSARY_NAME[locale],
    url: `${SITE_URL}${localizePath("/glossary", locale)}`,
    inLanguage: locale,
    hasDefinedTerm: GLOSSARY.map((g) => {
      const name = locale === "es" ? (GLOSSARY_TERM_ES[g.term] ?? g.term) : g.term;
      const definition = locale === "es" ? (GLOSSARY_ES[g.term] ?? g.definition) : g.definition;
      return {
        "@type": "DefinedTerm",
        name,
        description: readableText(definition),
        url: abs(glossaryTermPath(termSlug(g.term), locale)),
      };
    }),
  };
}
