// schema.org markup on the home page, the lessons and the glossary index.
// Each graph must parse, carry the right @type, and say nothing about offers,
// prices or accounts (R2 in docs/agent-access.md).
import { getSections } from "@/lib/sections";
import { getContent, getContentSummary } from "@/lib/content";
import { outlineChapters } from "@/lib/agent/curriculum";
import {
  COURSE_ID,
  PUBLISHER_ID,
  glossaryJsonLd,
  homeJsonLd,
  isoDuration,
  jsonLdScript,
  lessonJsonLd,
} from "@/lib/agent/json-ld";
import { GLOSSARY } from "@/lib/glossary";
import { SITE_URL } from "@/lib/site";
import { r3Hits } from "../_support/agent-copy";

const BANNED_KEY = /offer|price|account/i;

function keysOf(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((v) => keysOf(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.push(k);
      keysOf(v, out);
    }
  }
  return out;
}

function roundTrip(data: object): Record<string, unknown> {
  const text = jsonLdScript(data);
  expect(text).not.toContain("<");
  return JSON.parse(text);
}

function graph(data: Record<string, unknown>): Array<Record<string, unknown>> {
  return (data["@graph"] as Array<Record<string, unknown>>) ?? [data];
}

async function lessonData(slug: string) {
  const section = getSections().find((s) => s.slug === slug)!;
  const content = (await getContent(slug))!;
  const chapters = await outlineChapters(content.markdown, section.dirName, "en");
  return {
    slug,
    title: section.title,
    description: (await getContentSummary(slug)) ?? section.title,
    minutes: chapters.reduce((n, c) => n + c.minutes, 0),
    dirName: section.dirName,
    notebooks: content.notebooks,
  };
}

describe("isoDuration", () => {
  it.each([
    [0, "PT0M"],
    [45, "PT45M"],
    [60, "PT1H"],
    [95, "PT1H35M"],
  ])("%i minutes is %s", (m, iso) => expect(isoDuration(m)).toBe(iso));
});

describe.each(["en", "es"] as const)("home page markup (%s)", (locale) => {
  const lessons = getSections().map((s) => ({ slug: s.slug, title: s.title }));
  const data = roundTrip(homeJsonLd(locale, lessons));
  const [site, course] = graph(data);

  it("is a WebSite published by QDEV and a free Course in two languages", () => {
    expect(data["@context"]).toBe("https://schema.org");
    expect(site["@type"]).toBe("WebSite");
    expect(site.publisher).toEqual({ "@id": PUBLISHER_ID });
    expect(course["@type"]).toBe("Course");
    expect(course["@id"]).toBe(COURSE_ID);
    expect(course.isAccessibleForFree).toBe(true);
    expect(course.inLanguage).toEqual(["en", "es"]);
  });

  it("lists the eight lessons in order", () => {
    const parts = course.hasPart as Array<Record<string, unknown>>;
    expect(parts).toHaveLength(getSections().length);
    parts.forEach((p, i) => {
      expect(p.position).toBe(i + 1);
      expect(p.url).toBe(`${SITE_URL}/learn/${getSections()[i].slug}`);
    });
  });

  it("names no offer, price or account, and nothing R3 bars", () => {
    expect(keysOf(data).filter((k) => BANNED_KEY.test(k))).toEqual([]);
    expect(r3Hits(JSON.stringify(data))).toEqual([]);
  });
});

describe("lesson markup", () => {
  it.each(getSections().map((s) => s.slug))("%s", async (slug) => {
    const data = roundTrip(lessonJsonLd(await lessonData(slug)));
    const [lesson, crumbs] = graph(data);
    expect(lesson["@type"]).toBe("LearningResource");
    expect(lesson.isPartOf).toEqual({ "@id": COURSE_ID });
    expect(String(lesson.timeRequired)).toMatch(/^PT(\d+H)?(\d+M)?$/);
    expect(lesson.timeRequired).not.toBe("PT0M");
    const notebooks = (lesson.hasPart ?? []) as Array<Record<string, unknown>>;
    for (const nb of notebooks) {
      expect(nb.encodingFormat).toBe("application/x-ipynb+json");
      expect(String(nb.url)).toMatch(/^https:\/\/.+\/lab\/files\/.+\.ipynb$/);
    }
    const teaches = (lesson.teaches ?? []) as Array<Record<string, unknown>>;
    expect(teaches.length).toBe(GLOSSARY.filter((g) => g.section === slug).length);
    expect(crumbs["@type"]).toBe("BreadcrumbList");
    expect((crumbs.itemListElement as unknown[]).length).toBe(2);
    expect(keysOf(data).filter((k) => BANNED_KEY.test(k))).toEqual([]);
    expect(r3Hits(JSON.stringify(data))).toEqual([]);
  });
});

describe.each(["en", "es"] as const)("glossary index markup (%s)", (locale) => {
  const data = roundTrip(glossaryJsonLd(locale));

  it("is a DefinedTermSet with every term, its definition written as text", () => {
    expect(data["@type"]).toBe("DefinedTermSet");
    const terms = data.hasDefinedTerm as Array<Record<string, unknown>>;
    expect(terms).toHaveLength(GLOSSARY.length);
    for (const term of terms) {
      expect(term["@type"]).toBe("DefinedTerm");
      expect(String(term.description)).not.toMatch(/\$|\\[a-zA-Z]/);
    }
    expect(keysOf(data).filter((k) => BANNED_KEY.test(k))).toEqual([]);
  });
});
