/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Glossary } from "@/components/glossary/glossary";
import { GlossaryEntry } from "@/components/glossary/glossary-entry";
import { GLOSSARY } from "@/lib/glossary";
import { GLOSSARY_TERM_ES } from "@/lib/glossary-es";
import { LOCALE_STORAGE_KEY } from "@/i18n/types";
import { LocaleProvider } from "@/i18n";

// Render real GlossaryEntry but stub its leaf dependencies so no ESM/app-router.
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
  return {
    __esModule: true,
    InlineMarkdown: ({ children }: { children: string }) => React.createElement("span", null, children),
  };
});

// Mirrors glossary/page.tsx: entries are prerendered server-side and passed in;
// the client component only filters them.
const entriesEn = Object.fromEntries(
  GLOSSARY.map((t) => [t.term, <GlossaryEntry key={t.term} term={t} />]),
);
const entriesEs = entriesEn; // shape only; English copy is enough for filter tests

function renderGlossary() {
  return render(
    <LocaleProvider>
      <Glossary entriesEn={entriesEn} entriesEs={entriesEs} />
    </LocaleProvider>,
  );
}

describe("Glossary", () => {
  it("renders every seed term on first paint", () => {
    renderGlossary();
    for (const t of GLOSSARY) {
      expect(screen.getByRole("heading", { name: t.term })).toBeInTheDocument();
    }
  });

  it("narrows the visible terms as the user types", async () => {
    const user = userEvent.setup();
    renderGlossary();
    await user.type(screen.getByRole("searchbox"), "hadamard");
    expect(screen.getByRole("heading", { name: "Hadamard gate" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Qubit" })).toBeNull();
  });

  it("shows an empty state when nothing matches", async () => {
    const user = userEvent.setup();
    renderGlossary();
    await user.type(screen.getByRole("searchbox"), "zzzznope");
    expect(screen.getByText(/no terms match/i)).toBeInTheDocument();
  });

  it("offers a jump link only for letters that have matches", async () => {
    const user = userEvent.setup();
    renderGlossary();
    await user.type(screen.getByRole("searchbox"), "hadamard"); // only "H" matches
    expect(screen.getByRole("link", { name: /jump to H/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /jump to A/i })).toBeNull();
  });

  it("announces the result count for assistive tech", () => {
    renderGlossary();
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(`${GLOSSARY.length} terms`);
  });
});

describe("Glossary in Spanish", () => {
  const entriesEsReal = Object.fromEntries(
    GLOSSARY.map((t) => [
      t.term,
      <GlossaryEntry key={t.term} term={t} displayTerm={GLOSSARY_TERM_ES[t.term] ?? t.term} />,
    ]),
  );

  beforeEach(() => window.localStorage.setItem(LOCALE_STORAGE_KEY, "es"));
  afterEach(() => window.localStorage.clear());

  async function renderSpanish() {
    render(
      <LocaleProvider>
        <Glossary entriesEn={entriesEn} entriesEs={entriesEsReal} />
      </LocaleProvider>,
    );
    await screen.findByPlaceholderText(/Buscar/);
  }

  it("files every term under the first letter of its Spanish name", async () => {
    await renderSpanish();
    const misfiled: string[] = [];
    for (const section of document.querySelectorAll('section[aria-labelledby^="letter-"]')) {
      const letter = section.querySelector("h2")!.textContent!.trim();
      for (const heading of section.querySelectorAll("li h3")) {
        const name = heading.textContent!.trim();
        if (name.charAt(0).normalize("NFD").charAt(0).toUpperCase() !== letter) {
          misfiled.push(`${letter}: ${name}`);
        }
      }
    }
    expect(misfiled).toEqual([]);
    // "Bell pair" is "Par de Bell": under P, and nowhere under B.
    const p = document.getElementById("letter-P")!.closest("section")!;
    expect(p).toHaveTextContent(GLOSSARY_TERM_ES["Bell pair"]);
  });

  it("finds accented terms from an unaccented query", async () => {
    const user = userEvent.setup();
    await renderSpanish();
    const count = () => document.querySelectorAll('section[aria-labelledby^="letter-"] li').length;
    await user.type(screen.getByRole("searchbox"), "cúbit");
    const accented = count();
    await user.clear(screen.getByRole("searchbox"));
    await user.type(screen.getByRole("searchbox"), "cubit");
    expect(accented).toBeGreaterThan(0);
    expect(count()).toBe(accented);
  });
});
