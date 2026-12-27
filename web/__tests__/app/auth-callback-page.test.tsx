/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, act } from "@testing-library/react";

let mockAuth = { status: "configuring" as string };
jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => mockAuth }));

const replace = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace, push: jest.fn() }) }));

const replacePage = jest.fn();
jest.mock("@/lib/leave-site", () => ({ replacePage: (...a: unknown[]) => replacePage(...a) }));

import CallbackPage from "@/app/auth/callback/page";

describe("CallbackPage", () => {
  beforeEach(() => {
    mockAuth = { status: "configuring" };
    replace.mockReset();
    replacePage.mockReset();
    sessionStorage.clear();
  });

  afterEach(() => {
    jest.useRealTimers();
    window.history.replaceState({}, "", "/");
  });

  it("shows a signing-in message while configuring", () => {
    render(<CallbackPage />);
    expect(screen.getByText(/signing you in/i)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("routes to /workspace once authenticated", () => {
    mockAuth = { status: "authenticated" };
    render(<CallbackPage />);
    expect(replace).toHaveBeenCalledWith("/workspace");
  });

  it("routes home when unconfigured", () => {
    mockAuth = { status: "unconfigured" };
    render(<CallbackPage />);
    expect(replace).toHaveBeenCalledWith("/");
  });

  it.each([
    ["?error=access_denied&state=s", "cancelled"],
    ["?error=invalid_request&error_description=x", "failed"],
    ["?code=used-before&state=s", "expired"],
    ["?code=no-state", "incomplete"],
    ["", "incomplete"],
  ])("a return with %s ends at the sign-in page saying %s", (search, reason) => {
    window.history.replaceState({}, "", `/auth/callback${search}`);
    const { rerender } = render(<CallbackPage />);
    expect(replace).not.toHaveBeenCalled(); // still exchanging: no verdict yet
    // Amplify takes the parameters out of the address when it is done with them.
    window.history.replaceState({}, "", "/auth/callback");
    mockAuth = { status: "unauthenticated" };
    rerender(<CallbackPage />);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith(`/login?error=${reason}`);
  });

  it("offers a way to start again while it waits, keeping the chosen plan", () => {
    const { unmount } = render(<CallbackPage />);
    expect(screen.getByRole("link", { name: "Start again" })).toHaveAttribute("href", "/login");
    unmount();
    sessionStorage.setItem("qc:oauth:next", "/pricing?plan=plus");
    render(<CallbackPage />);
    expect(screen.getByRole("link", { name: "Start again" })).toHaveAttribute(
      "href",
      "/login?next=%2Fpricing%3Fplan%3Dplus",
    );
  });

  it("reports a TIMEOUT, not a failure, when nothing resolves in time", () => {
    // The distinction is the point: a timeout is evidence we stopped waiting,
    // never evidence of a refusal. Claiming the latter is what made a
    // successful-but-slow sign-in look broken.
    jest.useFakeTimers();
    render(<CallbackPage />);
    expect(replace).not.toHaveBeenCalled();
    act(() => {
      jest.advanceTimersByTime(15000);
    });
    // A full load, not the router: the exchange still running must be over before
    // another trip starts, or its failure is taken for the new trip's.
    expect(replacePage.mock.calls).toEqual([["/login?error=timeout"]]);
    expect(replace).not.toHaveBeenCalled();
  });

  it("returns the visitor to the destination stashed before the trip", () => {
    sessionStorage.setItem("qc:oauth:next", "/learn/03-algorithms");
    mockAuth = { status: "authenticated" };
    render(<CallbackPage />);
    expect(replace).toHaveBeenCalledWith("/learn/03-algorithms");
    // consumed, so a later plain sign-in does not inherit it
    expect(sessionStorage.getItem("qc:oauth:next")).toBeNull();
  });

  it("ignores an off-origin destination (no open redirect)", () => {
    sessionStorage.setItem("qc:oauth:next", "//evil.example.com/x");
    mockAuth = { status: "authenticated" };
    render(<CallbackPage />);
    expect(replace).toHaveBeenCalledWith("/workspace");
  });

  it("clears the timeout once authenticated (no stray redirect to login)", () => {
    jest.useFakeTimers();
    const { rerender } = render(<CallbackPage />);
    mockAuth = { status: "authenticated" };
    rerender(<CallbackPage />);
    expect(replace).toHaveBeenCalledWith("/workspace");
    act(() => {
      jest.advanceTimersByTime(15000);
    });
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replacePage).not.toHaveBeenCalled();
  });

  it("a failed trip keeps the destination, so a second try still ends up there", () => {
    const next = "/pricing?plan=plus";
    sessionStorage.setItem("qc:oauth:next", next);
    window.history.replaceState({}, "", "/auth/callback?error=access_denied");
    mockAuth = { status: "unauthenticated" };
    const { unmount } = render(<CallbackPage />);
    expect(replace).toHaveBeenCalledWith(`/login?error=cancelled&next=${encodeURIComponent(next)}`);
    expect(sessionStorage.getItem("qc:oauth:next")).toBe(next);
    unmount();

    replace.mockReset();
    sessionStorage.setItem("qc:oauth:next", "//evil.example.com/x");
    render(<CallbackPage />);
    expect(replace).toHaveBeenCalledWith("/login?error=cancelled");
  });
});
