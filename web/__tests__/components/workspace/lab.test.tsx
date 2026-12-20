/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { Lab } from "@/components/workspace/lab";
import { notebookHref } from "@/lib/manifest";
import type { WorkspaceSection } from "@/lib/workspace";
import { LocaleProvider } from "@/i18n";
import { es } from "@/i18n/locales/es";
import { en } from "@/i18n/locales/en";
import { getSections } from "@/lib/sections";

// The workspace's per-notebook "Open" links go to the same lab URL as the
// lesson's notebook card, so on a phone they must make the same click-time
// switch to the single-document Notebook app. Without it they opened the full
// lab, where the notebook is about 50px wide at 390px.

const section: WorkspaceSection = {
  slug: "01-foundations",
  dirName: "01-foundations",
  title: "Quantum Foundations",
  index: 1,
  notebookCount: 1,
  runnableCount: 1,
  done: false,
  runnable: [
    {
      filename: "01-first-circuit.ipynb",
      index: "01",
      label: "first circuit",
      href: notebookHref("01-foundations", "01-first-circuit.ipynb"),
    },
  ],
};

const nbPath = encodeURIComponent("01-foundations/notebooks/01-first-circuit.ipynb");

function setNarrow(narrow: boolean) {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: narrow && query.includes("max-width: 767"),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  })) as unknown as typeof window.matchMedia;
}

// jsdom does not navigate; keep the click from trying.
function click(el: HTMLElement) {
  el.addEventListener("click", (e) => e.preventDefault(), { once: true });
  fireEvent.click(el);
}

describe("Lab notebook links", () => {
  it("opens the single-document Notebook app below 768px", () => {
    setNarrow(true);
    render(<Lab sections={[section]} runnableTotal={1} />);
    const open = screen.getByRole("link", { name: /open first circuit/i });
    // The markup carries the lab URL until the click.
    expect(open).toHaveAttribute("href", `/lab/lab/index.html?path=${nbPath}`);
    click(open);
    expect(open).toHaveAttribute("href", `/lab/notebooks/index.html?path=${nbPath}`);
  });

  it("keeps the full lab on a wider screen", () => {
    setNarrow(false);
    render(<Lab sections={[section]} runnableTotal={1} />);
    const open = screen.getByRole("link", { name: /open first circuit/i });
    click(open);
    expect(open).toHaveAttribute("href", `/lab/lab/index.html?path=${nbPath}`);
  });
});

// The chips name each module with its short form in the reader's language.
// An English-only trimming rule once left Spanish chips showing the whole
// title, and the accessible name then said that title twice.
describe("Lab module chips", () => {
  const sections = (locale: "en" | "es"): WorkspaceSection[] =>
    getSections().map((s) => ({
      slug: s.slug,
      dirName: s.dirName,
      title: (locale === "es" ? es : en).sections[s.slug].title,
      index: s.index,
      notebookCount: 0,
      runnableCount: 0,
      done: false,
      runnable: [],
    }));

  function renderLab(locale: "en" | "es") {
    localStorage.setItem("qc:locale", locale);
    return render(
      <LocaleProvider>
        <Lab sections={sections(locale)} runnableTotal={0} />
      </LocaleProvider>,
    );
  }

  afterEach(() => localStorage.clear());

  it.each(["en", "es"] as const)("never says a title twice in a chip's name (%s)", (locale) => {
    renderLab(locale);
    const chips = screen.getAllByRole("radio");
    expect(chips).toHaveLength(getSections().length);
    for (const chip of chips) {
      const name = chip.getAttribute("aria-label")!;
      const visible = chip.textContent!;
      // Label in Name: the name starts with what the chip shows.
      expect(name.startsWith(visible)).toBe(true);
      expect(chip).toHaveAttribute("title", name);
      const [, full] = name.split(" — ");
      if (full !== undefined) expect(visible).not.toContain(full);
    }
  });

  it("shows short Spanish names and keeps the full Spanish title in the name", () => {
    renderLab("es");
    const chip = screen.getByRole("radio", { name: /^02 Fundamentos — / });
    expect(chip).toHaveTextContent(/^02 Fundamentos$/);
    expect(chip).toHaveAccessibleName("02 Fundamentos — Fundamentos de computación cuántica");
    // Every Spanish chip is shorter than its title.
    for (const s of sections("es")) {
      expect(es.sections[s.slug].short.length).toBeLessThan(s.title.length);
    }
  });

  it("keeps the English chips as they were", () => {
    renderLab("en");
    expect(screen.getAllByRole("radio").map((c) => c.textContent)).toEqual([
      "00 Linear Algebra",
      "01 Prerequisites",
      "02 Computing Foundations",
      "03 Hardware on Amazon Braket",
      "04 Algorithms",
      "05 Machine Learning",
      "06 Chemistry & Biochemistry",
      "07 Production Hybrid Quantum-Classical Jobs",
    ]);
  });
});

// The notebooks are in English. Under another language each one in the list is
// marked, as on the lesson's cards.
describe("Lab notebook language mark", () => {
  afterEach(() => localStorage.clear());

  it("marks each notebook EN in Spanish, with a name a screen reader can say", () => {
    localStorage.setItem("qc:locale", "es");
    const { container } = render(
      <LocaleProvider>
        <Lab sections={[section]} runnableTotal={1} />
      </LocaleProvider>,
    );
    const badge = container.querySelector("[data-notebook-language]")!;
    expect(badge).toHaveClass("badge");
    expect(badge).toHaveTextContent("EN");
    expect(badge).toHaveTextContent("En inglés");
    expect(screen.getByText("first circuit")).toHaveAttribute("lang", "en");
  });

  it("shows no mark in English", () => {
    localStorage.setItem("qc:locale", "en");
    const { container } = render(
      <LocaleProvider>
        <Lab sections={[section]} runnableTotal={1} />
      </LocaleProvider>,
    );
    expect(container.querySelector("[data-notebook-language]")).toBeNull();
    expect(screen.getByText("first circuit")).not.toHaveAttribute("lang");
  });
});
