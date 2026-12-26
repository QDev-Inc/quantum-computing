/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";

jest.mock("@/components/auth/sign-in-panel", () => ({
  SignInPanel: () => {
    const React = require("react");
    return React.createElement("div", { "data-testid": "sign-in-panel" }, "panel");
  },
}));

let configured = true;
jest.mock("@/lib/auth-config", () => ({ isAuthConfigured: () => configured }));

let mockAuth = { status: "unauthenticated" as string };
jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => mockAuth }));

const replace = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: jest.fn() }) }));

import LoginPage from "@/app/login/page";

describe("LoginPage", () => {
  beforeEach(() => {
    configured = true;
    mockAuth = { status: "unauthenticated" };
    replace.mockReset();
  });

  it("shows a coming-soon panel when auth is unconfigured", () => {
    configured = false;
    render(<LoginPage />);
    expect(screen.getByText(/coming soon/i)).toBeInTheDocument();
    expect(screen.queryByTestId("sign-in-panel")).toBeNull();
  });

  it("renders the sign-in panel when unauthenticated", () => {
    render(<LoginPage />);
    expect(screen.getByTestId("sign-in-panel")).toBeInTheDocument();
  });

  it("redirects to /workspace when already authenticated", () => {
    mockAuth = { status: "authenticated" };
    render(<LoginPage />);
    expect(replace).toHaveBeenCalledWith("/workspace");
  });

  it.each([
    ["/pricing?plan=plus", "/pricing?plan=plus"],
    ["//evil.example.com/x", "/workspace"],
  ])("signed in with next=%s goes to %s", (next, destination) => {
    window.history.replaceState({}, "", `/login?next=${encodeURIComponent(next)}`);
    mockAuth = { status: "authenticated" };
    render(<LoginPage />);
    expect(replace).toHaveBeenCalledWith(destination);
    window.history.replaceState({}, "", "/");
  });
});
