/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { Footer } from "@/components/footer";

jest.mock("next/link", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
      React.createElement("a", { href, ...props }, children),
  };
});

describe("Footer", () => {
  it("links to the page for AI agents", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "For AI agents" })).toHaveAttribute("href", "/agents");
  });

  it("links to the playground", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Playground" })).toHaveAttribute(
      "href",
      "/playground",
    );
  });

  it("links to the runbook", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Runbook" })).toHaveAttribute("href", "/runbook");
  });

  it("links to the credentials page", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Credentials" })).toHaveAttribute(
      "href",
      "/credentials",
    );
  });

  it("links to the glossary", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Glossary" })).toHaveAttribute("href", "/glossary");
  });

  it("links to the changelog", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Changelog" })).toHaveAttribute("href", "/changelog");
  });

  it("links to the review dashboard", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Review" })).toHaveAttribute("href", "/review");
  });

  it("links to the pricing page", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Pricing" })).toHaveAttribute("href", "/pricing");
  });

  it("links to the privacy page", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  });

  it("lets the nav row wrap so every link fits on narrow viewports", () => {
    render(<Footer />);
    const nav = screen.getByRole("navigation", { name: "Footer" });
    expect(nav).toHaveClass("flex-wrap");
  });

  it("links to the GitHub repo in a new tab, safely", () => {
    render(<Footer />);
    const gh = screen.getByRole("link", { name: "GitHub" });
    expect(gh).toHaveAttribute("href", "https://github.com/QDev-Inc/quantum-computing");
    expect(gh).toHaveAttribute("target", "_blank");
    expect(gh).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("carries the QDEV mark as a link home to quantumdev.io", () => {
    render(<Footer />);
    expect(screen.getByRole("link", { name: "QDEV, home" })).toHaveAttribute(
      "href",
      "https://quantumdev.io/"
    );
  });

  it("names the legal owner and the site's own domain in mono", () => {
    render(<Footer />);
    expect(screen.getByText("© 2026 QDEV INC")).toHaveClass("mono-label");
    expect(screen.getByText("learn.quantumdev.io")).toHaveClass("mono-label");
  });
});
