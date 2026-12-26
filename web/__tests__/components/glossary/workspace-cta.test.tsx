/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

jest.mock("next/link", () => {
  const React = require("react");
  return {
    __esModule: true,
    default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) =>
      React.createElement("a", { href, ...props }, children),
  };
});

let configured = false;
jest.mock("@/lib/auth-config", () => ({ isAuthConfigured: () => configured }));

import { WorkspaceCta } from "@/components/glossary/workspace-cta";

describe("WorkspaceCta", () => {
  beforeEach(() => {
    configured = false;
  });

  it("is not there at all when auth is unconfigured", () => {
    const { container } = render(<WorkspaceCta />);
    expect(container).toBeEmptyDOMElement();
  });

  it("says where progress is kept when accounts are on and sync is not", () => {
    configured = true;
    render(<WorkspaceCta />);
    expect(screen.getByText(/Your progress is kept in this browser\. Download a copy from the Runbook/)).toBeInTheDocument();
  });

  it("links to /login?mode=signup when auth is configured", () => {
    configured = true;
    render(<WorkspaceCta />);
    expect(screen.getByRole("link", { name: /sign up/i })).toHaveAttribute(
      "href",
      "/login?mode=signup"
    );
  });

  it("names the synced account, with no hardware clause, when accounts and sync are on", () => {
    configured = true;
    process.env.NEXT_PUBLIC_SYNC_URL = "https://sync.example";
    try {
      render(<WorkspaceCta />);
      expect(screen.getByText("One account carries your lesson progress, review cards and saved circuits across devices.")).toBeInTheDocument();
      expect(screen.queryByText(/hardware/i)).toBeNull();
    } finally {
      delete process.env.NEXT_PUBLIC_SYNC_URL;
    }
  });
});
