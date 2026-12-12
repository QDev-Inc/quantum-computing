/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import GlossaryTermPage, { generateStaticParams, generateMetadata } from "@/app/glossary/[term]/page";
import { GLOSSARY } from "@/lib/glossary";

jest.mock("@/components/transition-link", () => {
  const React = require("react");
  return {
    __esModule: true,
    TransitionLink: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
      React.createElement("a", { href, ...props }, children),
  };
});
jest.mock("@/components/glossary/inline-markdown", () => {
  const React = require("react");
  return { __esModule: true, InlineMarkdown: ({ children }: { children: string }) => React.createElement("span", null, children) };
});

describe("glossary/[term] route", () => {
  it("emits one static param per glossary term", () => {
    const params = generateStaticParams();
    expect(params).toHaveLength(GLOSSARY.length);
    expect(params).toContainEqual({ term: "qubit" });
  });

  it("builds per-term SEO + OG metadata with math stripped", async () => {
    const md = await generateMetadata({ params: Promise.resolve({ term: "qubit" }) });
    expect(String(md.title)).toMatch(/Qubit/);
    expect(md.alternates?.canonical).toBe("/glossary/qubit");
    expect(md.openGraph?.url).toBe("/glossary/qubit");
    // articleMetadata must carry the site name + branded card image itself
    // (page-level openGraph replaces the layout's, never deep-merges).
    expect((md.openGraph as Record<string, unknown>).siteName).toBe("Quantum Learner");
    expect((md.openGraph as Record<string, unknown>).images).toEqual([
      expect.objectContaining({ url: "/og.jpg" }),
    ]);
    // Public and indexable: the page must not opt out of search.
    expect(md.robots).toBeUndefined();
    expect(String(md.description)).not.toMatch(/\\ket|\$/);
    expect(String(md.description).length).toBeLessThanOrEqual(156);
  });

  it("describes the term to search engines as a schema.org DefinedTerm", async () => {
    const ui = await GlossaryTermPage({ params: Promise.resolve({ term: "bell-pair" }) });
    const { container } = render(ui);
    const data = JSON.parse(container.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(data["@type"]).toBe("DefinedTerm");
    expect(data.name).toBe("Bell pair");
    expect(data.url).toBe("https://learn.quantumdev.io/glossary/bell-pair");
    expect(data.alternateName).toContain("EPR pair");
    // Plain text: no LaTeX source in what a search result would show.
    expect(data.description).not.toMatch(/\\ket|\$/);
    expect(data.inDefinedTermSet.url).toBe("https://learn.quantumdev.io/glossary");
  });

  it("renders the term detail for a valid slug", async () => {
    const ui = await GlossaryTermPage({ params: Promise.resolve({ term: "qubit" }) });
    render(ui);
    expect(screen.getByRole("heading", { level: 1, name: "Qubit" })).toBeInTheDocument();
  });
});
