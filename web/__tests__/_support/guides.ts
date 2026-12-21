// The sixteen GUIDE files (eight lessons, two languages) and their widget fences.
import { readFileSync } from "fs";
import path from "path";
import { getSections } from "@/lib/sections";
import { guideFences, type GuideFence } from "@/lib/agent/guide-fences";
import { WIDGET_LANGS } from "@/components/quantum/widget-langs";
import type { Locale } from "@/i18n/types";

export const REPO_ROOT = path.join(__dirname, "../../..");

export interface Guide {
  slug: string;
  dirName: string;
  locale: Locale;
  file: string;
  text: string;
}

export const GUIDES: Guide[] = getSections().flatMap((s) =>
  (["en", "es"] as const).map((locale) => {
    const file = `${s.dirName}/${locale === "es" ? "GUIDE.es.md" : "GUIDE.md"}`;
    return { slug: s.slug, dirName: s.dirName, locale, file, text: readFileSync(path.join(REPO_ROOT, file), "utf8") };
  }),
);

export interface WidgetFixture extends GuideFence {
  guide: Guide;
}

export const WIDGET_FENCES: WidgetFixture[] = GUIDES.flatMap((guide) =>
  guideFences(guide.text)
    .filter((f) => WIDGET_LANGS.has(f.lang))
    .map((f) => ({ ...f, guide })),
);
