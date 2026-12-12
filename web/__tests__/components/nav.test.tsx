/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { Nav } from "@/components/nav";
import { LocaleProvider } from "@/i18n";

jest.mock("next/link", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
      React.createElement("a", { href, ...props }, children),
  };
});

jest.mock("@/components/theme-toggle", () => ({
  ThemeToggle: () => {
    const React = require("react");
    return React.createElement("button", { "aria-label": "Toggle theme" }, "theme-toggle");
  },
}));

jest.mock("@/components/auth/account-menu", () => ({
  AccountMenu: () => {
    const React = require("react");
    return React.createElement("div", { "data-testid": "account-menu" }, "account-menu");
  },
}));

let mockPathname: string | null = "/";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));

const row = (name: string) => document.querySelector(`[data-nav-row="${name}"]`)!;

describe("Nav", () => {
  beforeEach(() => {
    mockPathname = "/";
  });

  it("should render a header element", () => {
    render(<Nav />);
    expect(screen.getByRole("banner")).toBeInTheDocument();
  });

  it("is the design system's bar: 56px, a hairline bottom, the canvas over a 12px blur", () => {
    render(<Nav />);
    const header = screen.getByRole("banner");
    expect(header.className).toContain("border-(--border-hairline)");
    expect(header.className).toContain("backdrop-blur-[12px]");
    expect(header.className).toContain("var(--bg-canvas)_80%");
    expect(row("bar")).toHaveClass("h-14");
  });

  it("names both link rows as the site navigation", () => {
    render(<Nav />);
    expect(screen.getAllByRole("navigation", { name: "Site" })).toHaveLength(2);
  });

  it("links home with the mark and the product's lockup, named by the full product name", () => {
    render(<Nav />);
    const link = screen.getByRole("link", { name: "Quantum Learner" });
    expect(link).toHaveAttribute("href", "/");
    // The accessible name comes from the link itself; the lockup beside the
    // mark is the short form and is not announced a second time.
    expect(link).toHaveAttribute("aria-label", "Quantum Learner");
    const lockup = link.querySelector(".lockup")!;
    expect(lockup).toHaveTextContent("Learn");
    expect(lockup).toHaveAttribute("aria-hidden", "true");
    expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("should link every destination from BOTH rows (the bar from lg, the row under it below)", () => {
    render(<Nav />);
    const destinations: [string, string][] = [
      ["Playground", "/playground"],
      ["Runbook", "/runbook"],
      ["Credentials", "/credentials"],
      ["Pricing", "/pricing"],
    ];
    for (const [name, href] of destinations) {
      const links = screen.getAllByRole("link", { name });
      // Each destination renders twice; only one is displayed at any width.
      expect(links).toHaveLength(2);
      for (const link of links) {
        expect(link).toHaveAttribute("href", href);
        expect(link).toHaveClass("focus-ring");
      }
    }
  });

  it("shows exactly one links row on each side of the lg breakpoint", () => {
    render(<Nav />);
    // The breakpoint is lg, not md: at md the links did not yet fit beside
    // the brand and the action rail, and the page scrolled sideways.
    expect(row("links")).toHaveClass("hidden", "lg:flex");
    expect(row("links-small")).toHaveClass("lg:hidden");
    expect(document.querySelector(".md\\:flex")).toBeNull();
    expect(document.querySelector(".md\\:hidden")).toBeNull();
    // Four destinations plus Review in each row.
    expect(row("links").querySelectorAll("a")).toHaveLength(5);
    expect(row("links-small").querySelectorAll("a")).toHaveLength(5);
  });

  it("keeps Review reachable at every width, exactly once per row, leading the small row", () => {
    render(<Nav />);
    const reviewLinks = screen
      .getAllByRole("link")
      .filter((el) => el.getAttribute("href") === "/review");
    expect(reviewLinks).toHaveLength(2);
    // Review carries a live count, so on the scrollable small row it comes
    // first: a reader must not have to scroll sideways to find a number.
    expect(row("links-small").querySelector("a")).toHaveAttribute("href", "/review");
  });

  it("marks the current page's link in both rows, and no other", () => {
    mockPathname = "/pricing";
    render(<Nav />);
    const current = screen
      .getAllByRole("link")
      .filter((el) => el.getAttribute("aria-current") === "page");
    expect(current).toHaveLength(2);
    for (const link of current) expect(link).toHaveAttribute("href", "/pricing");
  });

  it("on a Spanish page, links to Spanish twins and still marks the current one", () => {
    mockPathname = "/es/pricing";
    render(
      <LocaleProvider>
        <Nav />
      </LocaleProvider>,
    );
    const current = screen
      .getAllByRole("link")
      .filter((el) => el.getAttribute("aria-current") === "page");
    expect(current).toHaveLength(2);
    for (const link of current) expect(link).toHaveAttribute("href", "/es/pricing");
    // The mark goes to the Spanish home page; a page with one URL keeps it.
    expect(screen.getAllByRole("link")[0]).toHaveAttribute("href", "/es");
    const hrefs = screen.getAllByRole("link").map((el) => el.getAttribute("href"));
    expect(hrefs).toContain("/playground");
    expect(hrefs).not.toContain("/es/playground");
  });

  it("marks a page nested under a destination as that destination", () => {
    mockPathname = "/review/session";
    render(<Nav />);
    const current = screen
      .getAllByRole("link")
      .filter((el) => el.getAttribute("aria-current") === "page");
    expect(current).toHaveLength(2);
    for (const link of current) expect(link).toHaveAttribute("href", "/review");
  });

  it("lets the action rail compress instead of pushing the page wide", () => {
    render(<Nav />);
    // The signed-in cluster (email + language + theme) can outgrow the space
    // left for it. The rail must be able to shrink, so the email chip, which
    // truncates, absorbs the squeeze.
    const rail = row("actions");
    expect(rail.className).toContain("justify-end");
    expect(rail.className).toContain("min-w-0");
  });

  it("should render the ThemeToggle component", () => {
    render(<Nav />);
    expect(screen.getByRole("button", { name: "Toggle theme" })).toBeInTheDocument();
  });

  it("should render the AccountMenu", () => {
    render(<Nav />);
    expect(screen.getByTestId("account-menu")).toBeInTheDocument();
  });
});
