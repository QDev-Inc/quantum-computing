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
let required = false;
jest.mock("@/lib/auth-config", () => ({
  isAuthConfigured: () => configured,
  isAccountRequired: () => required,
}));

import { WorkspaceCta } from "@/components/glossary/workspace-cta";

describe("WorkspaceCta", () => {
  beforeEach(() => {
    configured = false;
    required = false;
  });

  it("is not there at all when auth is unconfigured", () => {
    const { container } = render(<WorkspaceCta />);
    expect(container).toBeEmptyDOMElement();
  });

  it("is not there when accounts are on but give a reader nothing", () => {
    configured = true;
    const { container } = render(<WorkspaceCta />);
    expect(container).toBeEmptyDOMElement();
  });

  it("says where progress is kept when an account is asked for and sync is off", () => {
    configured = required = true;
    render(<WorkspaceCta />);
    expect(screen.getByText(/Your progress is kept in this browser\. Download a copy from the Runbook/)).toBeInTheDocument();
  });

  it("links to the sign-in page", () => {
    configured = required = true;
    render(<WorkspaceCta />);
    expect(screen.getByRole("link", { name: "Sign in or create an account" })).toHaveAttribute(
      "href",
      "/login"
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
