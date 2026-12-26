/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { gradeCard, setCardContent } from "@/lib/review-store";
import { recordBest } from "@/lib/skill-measure";
import { LocaleProvider } from "@/i18n";

const signOut = jest.fn();
let mockAuth = {
  status: "authenticated" as string,
  signOut,
};
jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => mockAuth }));

const replace = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: jest.fn() }),
  usePathname: () => "/workspace",
}));

let mockRequired = false;
jest.mock("@/lib/auth-config", () => ({
  ...jest.requireActual("@/lib/auth-config"),
  isAccountRequired: () => mockRequired,
}));

import WorkspacePage from "@/app/workspace/page";

describe("WorkspacePage — THE BENCH", () => {
  beforeEach(() => {
    signOut.mockReset();
    replace.mockReset();
    mockRequired = false;
    mockAuth = { status: "authenticated", signOut };
    try {
      localStorage.clear();
    } catch {
      /* ignore */
    }
  });

  it("renders the bench: an h1 Workspace, whose account it is, and the cockpit zones", () => {
    render(<WorkspacePage />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Workspace");
    // QDEV gives Learn no name and no email address, so the Console says this instead.
    expect(screen.getByText("Your QDEV account")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("@");
    // The zone regions are labelled by their own h2 eyebrows.
    expect(screen.getByRole("region", { name: /skills in proven retention/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /due now/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /the lab/i })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /curriculum/i })).toBeInTheDocument();
  });

  it("with nothing opened, the Valve steers to the home page's Where to start", () => {
    render(<WorkspacePage />);
    const cta = screen.getByRole("link", { name: /find where to start/i });
    expect(cta).toHaveAttribute("href", "/#where-to-start");
    expect(cta).toHaveClass("surface-accent");
  });

  it("with due cards, the Valve steers to Review — the count and breakdown are honest", () => {
    gradeCard("challenge:bell", "again", 0); // due since day 1
    setCardContent("challenge:bell", { prompt: "Build a Bell pair", answer: "", kind: "challenge" });
    render(<WorkspacePage />);
    expect(screen.getByRole("link", { name: /review 1 card/i })).toHaveAttribute("href", "/review");
    const valve = screen.getByRole("region", { name: /due now/i });
    expect(valve).toHaveTextContent(/Circuit challenge/);
  });

  it("has EXACTLY ONE filled CTA (.surface-accent) on the page", () => {
    const { container } = render(<WorkspacePage />);
    expect(container.querySelectorAll(".surface-accent")).toHaveLength(1);
  });

  it("signed out, keeps the bench and offers sign-in, with nobody sent away", () => {
    mockAuth = { status: "unauthenticated", signOut };
    render(<WorkspacePage />);
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your progress");
    expect(screen.getByRole("region", { name: /skills in proven retention/i })).toBeInTheDocument();
    expect(screen.getByText(/you are not signed in/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?next=%2Fworkspace");
    expect(screen.queryByRole("button", { name: /sign out/i })).toBeNull();
    expect(document.getElementById("delete-learn-data")).toBeNull();
  });

  it("where an account is asked for, redirects to /login — but still renders an h1", () => {
    mockRequired = true;
    mockAuth = { status: "unauthenticated", signOut };
    render(<WorkspacePage />);
    expect(replace).toHaveBeenCalledWith("/login?next=%2Fworkspace");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Workspace");
  });

  it("renders THE BENCH (not a coming-soon page) when unconfigured, with the device-local note", () => {
    mockAuth = { status: "unconfigured", signOut };
    render(<WorkspacePage />);
    // Named as the nav link that leads here while accounts are off.
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your progress");
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
    // The cockpit is fully truthful without an account.
    expect(screen.getByRole("region", { name: /skills in proven retention/i })).toBeInTheDocument();
    expect(screen.getByText(/this site has no accounts yet/i)).toBeInTheDocument();
    // Still exactly one filled CTA even signed out.
    expect(document.querySelectorAll(".surface-accent")).toHaveLength(1);
  });

  it("every load state carries an h1 (the pre-existing zero-headings bug)", () => {
    for (const status of ["authenticated", "unconfigured", "configuring", "unauthenticated"]) {
      mockAuth = { status, signOut };
      const { unmount } = render(<WorkspacePage />);
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        status === "authenticated" ? "Workspace" : "Your progress",
      );
      unmount();
    }
  });

  it("is wholly in Spanish for a Spanish reader, now that the nav leads here", () => {
    mockAuth = { status: "unconfigured", signOut };
    localStorage.setItem("qc:locale", "es");
    // Enough cards for the retention chart, and one record.
    for (let i = 0; i < 6; i++) gradeCard(`challenge:c${i}`, "good", 0);
    setCardContent("challenge:c0", { prompt: "Reto", answer: "", kind: "challenge" });
    recordBest("challenge:c0", { gates: 2 });
    const { container } = render(
      <LocaleProvider>
        <WorkspacePage />
      </LocaleProvider>,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Tu progreso");
    expect(container).not.toHaveTextContent(
      /Full ledger|Records|shortest solutions|modules complete|\d nb|notebooks run|Open ↗|View distribution|Retention spectrum|maturing|tracked|Accounts|this browser/,
    );
    expect(container.querySelectorAll('[aria-label*="Retention"], [aria-label*="Open "]')).toHaveLength(0);
  });

  it("signs out from the Console, and leaves the going home to it", async () => {
    signOut.mockResolvedValue(undefined);
    render(<WorkspacePage />);
    fireEvent.click(screen.getByRole("button", { name: /sign out/i }));
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(replace).not.toHaveBeenCalled();
  });
});
