/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { Nav } from "@/components/nav";
import { Footer } from "@/components/footer";

jest.mock("next/link", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
      React.createElement("a", { href, ...props }, children),
  };
});

jest.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));
jest.mock("@/components/review-nav-badge", () => ({ ReviewNavBadge: () => null }));
jest.mock("@/components/auth/account-menu", () => ({ AccountMenu: () => null }));

describe("Playground discovery links", () => {
  it("nav carries Playground beside Runbook in BOTH link rows (the bar from lg, the row under it below)", () => {
    render(<Nav />);
    const links = screen.getAllByRole("link", { name: "Playground" });
    // One in the bar from lg, one in the row under it below: every viewport
    // gets a header path to the playground (the footer is a secondary path,
    // not the only mobile one). The breakpoint is lg rather than md because
    // at md the links did not yet fit beside the brand and the action rail.
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toHaveAttribute("href", "/playground");
    }
    const rows = links.map((link) => link.closest("nav")!.className);
    expect(rows.some((c) => c.includes("hidden") && c.includes("lg:flex"))).toBe(true);
    expect(rows.some((c) => c.includes("lg:hidden"))).toBe(true);
    // Same recipe as its Runbook sibling
    expect(screen.getAllByRole("link", { name: "Runbook" })).toHaveLength(2);
  });

  it("footer keeps its Playground link (secondary path)", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Playground" })).toHaveAttribute(
      "href",
      "/playground",
    );
  });
});
