/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import type { Metadata } from "next";
import { LocaleProvider } from "@/i18n";
import { GLOSSARY } from "@/lib/glossary";
import { GLOSSARY_ES, GLOSSARY_TERM_ES } from "@/lib/glossary-es";

import { metadata as homeEn } from "@/app/page";
import { metadata as homeEs } from "@/app/es/page";
import { metadata as glossaryEn } from "@/app/glossary/page";
import { metadata as glossaryEs } from "@/app/es/glossary/page";
import { metadata as pricingEn } from "@/app/pricing/page";
import { metadata as pricingEs } from "@/app/es/pricing/page";
import { metadata as privacyEn } from "@/app/privacy/page";
import { metadata as privacyEs } from "@/app/es/privacy/page";
import { metadata as changelogEn } from "@/app/changelog/page";
import { metadata as changelogEs } from "@/app/es/changelog/page";
import * as termEn from "@/app/glossary/[term]/page";
import * as termEs from "@/app/es/glossary/[term]/page";

// The Spanish pages re-use the English page bodies and differ in two things:
// the URL (which fixes the language, see i18n/routes.ts) and the metadata.
// These tests hold the metadata of each pair together.

let mockPathname = "/es/glossary/qubit";
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
jest.mock("@/components/glossary/inline-markdown", () => {
  const React = require("react");
  return {
    __esModule: true,
    InlineMarkdown: ({ children }: { children: string }) =>
      React.createElement("span", null, children),
  };
});

const PAIRS: [string, Metadata, Metadata][] = [
  ["/", homeEn, homeEs],
  ["/glossary", glossaryEn, glossaryEs],
  ["/pricing", pricingEn, pricingEs],
  ["/privacy", privacyEn, privacyEs],
  ["/changelog", changelogEn, changelogEs],
];

const spanishPath = (english: string) => (english === "/" ? "/es" : `/es${english}`);

describe.each(PAIRS)("the pair %s", (english, en, es) => {
  it("each page is canonical for itself", () => {
    expect(en.alternates?.canonical).toBe(english);
    expect(es.alternates?.canonical).toBe(spanishPath(english));
  });

  it("both pages name the same two languages, with English as x-default", () => {
    const expected = { en: english, es: spanishPath(english), "x-default": english };
    expect(en.alternates?.languages).toEqual(expected);
    expect(es.alternates?.languages).toEqual(expected);
  });

  it("the Spanish page has its own description, and neither page opts out of search", () => {
    expect(String(es.description ?? "")).not.toHaveLength(0);
    expect(es.description).not.toBe(en.description);
    expect(en.robots).toBeUndefined();
    expect(es.robots).toBeUndefined();
  });

  it("og:url, where the page sets one, is the page's own URL", () => {
    const urlOf = (m: Metadata) => (m.openGraph as { url?: string } | undefined)?.url;
    if (urlOf(en) !== undefined) expect(urlOf(en)).toBe(english);
    if (urlOf(es) !== undefined) expect(urlOf(es)).toBe(spanishPath(english));
  });
});

describe("Spanish page copy", () => {
  it("is written in Spanish", () => {
    expect(String(homeEs.description)).toMatch(/computación cuántica/);
    expect(String(glossaryEs.title)).toMatch(/Glosario/);
    expect(String(pricingEs.title)).toBe("Precios");
    expect(String(privacyEs.title)).toMatch(/Privacidad/);
    expect(String(changelogEs.title)).toMatch(/Registro de cambios/);
  });

  it("counts the glossary's terms from the glossary", () => {
    expect(String(glossaryEs.description)).toContain(`${GLOSSARY.length} términos`);
  });

  it("declares the Spanish Open Graph locale where it sets Open Graph", () => {
    for (const m of [homeEs, glossaryEs, pricingEs]) {
      expect((m.openGraph as { locale?: string }).locale).toBe("es_MX");
    }
  });
});

describe("es/glossary/[term] route", () => {
  const params = (term: string) => ({ params: Promise.resolve({ term }) });

  it("serves the same slugs as the English route", () => {
    expect(termEs.generateStaticParams()).toEqual(termEn.generateStaticParams());
    expect(termEs.dynamicParams).toBe(false);
  });

  it("builds Spanish metadata that pairs with the English page", async () => {
    const en = await termEn.generateMetadata(params("qubit"));
    const es = await termEs.generateMetadata(params("qubit"));
    expect(es.alternates?.canonical).toBe("/es/glossary/qubit");
    expect(es.openGraph?.url).toBe("/es/glossary/qubit");
    expect(es.alternates?.languages).toEqual({
      en: "/glossary/qubit",
      es: "/es/glossary/qubit",
      "x-default": "/glossary/qubit",
    });
    expect(en.alternates?.languages).toEqual(es.alternates?.languages);
    expect(String(es.title)).toMatch(/Glosario cuántico/);
    // The description is the Spanish definition, with the math stripped.
    expect(es.description).not.toBe(en.description);
    expect(String(es.description)).not.toMatch(/\\ket|\$/);
    expect(String(es.description).length).toBeLessThanOrEqual(156);
    expect(es.robots).toBeUndefined();
  });

  it("describes the term in Spanish to search engines, keeping the English name", async () => {
    const term = GLOSSARY.find((t) => t.term === "Bell pair")!;
    const ui = await termEs.default(params("bell-pair"));
    const { container } = render(<LocaleProvider>{ui}</LocaleProvider>);
    const data = JSON.parse(
      container.querySelector('script[type="application/ld+json"]')!.textContent!,
    );
    expect(data["@type"]).toBe("DefinedTerm");
    expect(data.inLanguage).toBe("es");
    expect(data.name).toBe(GLOSSARY_TERM_ES[term.term] ?? term.term);
    expect(data.url).toBe("https://learn.quantumdev.io/es/glossary/bell-pair");
    expect(data.inDefinedTermSet.url).toBe("https://learn.quantumdev.io/es/glossary");
    expect(data.inDefinedTermSet.name).toBe("Glosario de computación cuántica");
    if (data.name !== term.term) expect(data.alternateName).toContain(term.term);
    expect(data.alternateName).toContain("EPR pair");
    expect(data.description).not.toMatch(/\\ket|\$/);
  });

  it("renders the Spanish definition and Spanish links, because the URL is under /es", async () => {
    mockPathname = "/es/glossary/qubit";
    const ui = await termEs.default(params("qubit"));
    const { container } = render(<LocaleProvider>{ui}</LocaleProvider>);
    expect(
      screen.getByRole("heading", { level: 1, name: GLOSSARY_TERM_ES["Qubit"] ?? "Qubit" }),
    ).toBeInTheDocument();
    expect(container).toHaveTextContent(GLOSSARY_ES["Qubit"].slice(0, 40));
    // Every glossary link on a Spanish page stays on Spanish URLs.
    const glossaryLinks = [...container.querySelectorAll("a")]
      .map((a) => a.getAttribute("href") ?? "")
      .filter((href) => href.includes("/glossary"));
    expect(glossaryLinks.length).toBeGreaterThan(1);
    for (const href of glossaryLinks) expect(href).toMatch(/^\/es\/glossary(\/|$)/);
  });

  it("the English route marks its data as English", async () => {
    mockPathname = "/glossary/qubit";
    const ui = await termEn.default(params("qubit"));
    const { container } = render(<LocaleProvider>{ui}</LocaleProvider>);
    const data = JSON.parse(
      container.querySelector('script[type="application/ld+json"]')!.textContent!,
    );
    expect(data.inLanguage).toBe("en");
    expect(data.url).toBe("https://learn.quantumdev.io/glossary/qubit");
    const glossaryLinks = [...container.querySelectorAll("a")]
      .map((a) => a.getAttribute("href") ?? "")
      .filter((href) => href.includes("/glossary"));
    for (const href of glossaryLinks) expect(href).toMatch(/^\/glossary(\/|$)/);
  });
});
