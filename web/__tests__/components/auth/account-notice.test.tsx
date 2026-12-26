/**
 * @jest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";

let mockAuth = { status: "authenticated", elsewhere: false };
jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => mockAuth }));
let mockPathname = "/learn/00-prereqs";
const push = jest.fn();
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname, useRouter: () => ({ push }) }));

import { AccountNotice } from "@/components/auth/account-notice";
import { LocaleProvider } from "@/i18n";
import { setCurrentOwner } from "@/lib/progress-owner";

const SUB = "member-1";
const show = () => render(<LocaleProvider><AccountNotice /></LocaleProvider>);

beforeEach(() => {
  localStorage.clear();
  mockAuth = { status: "authenticated", elsewhere: false };
  mockPathname = "/learn/00-prereqs";
});
afterEach(() => setCurrentOwner(null));

describe("AccountNotice after signing in with earlier progress", () => {
  beforeEach(() => {
    localStorage.setItem("qc:card:demo", "1");
    localStorage.setItem("qc:section:00-prereqs", "1");
    setCurrentOwner(SUB);
  });

  // The lesson and the pricing page are where people sign in from, and the only
  // offer used to be on /workspace.
  it.each(["/learn/00-prereqs", "/pricing", "/"])("%s says where it went and offers it back", (at) => {
    mockPathname = at;
    show();
    expect(screen.getByRole("region", { name: /unclaimed progress/i })).toHaveTextContent(/2\s*items unclaimed/);
    fireEvent.click(screen.getByRole("button", { name: /add to my account/i }));
    expect(localStorage.getItem(`qc:o:${SUB}:section:00-prereqs`)).toBe("1");
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("can be put off without deciding, and nothing moves", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /not now/i }));
    expect(screen.queryByRole("region")).toBeNull();
    expect(localStorage.getItem("qc:card:demo")).toBe("1");
  });

  it("leaves it to the workspace's own panel there, and stays off the sign-in pages", () => {
    for (const at of ["/workspace", "/login", "/auth/callback"]) {
      mockPathname = at;
      const { container, unmount } = show();
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });
});

describe("AccountNotice in a signed-out tab", () => {
  it("says another tab is signed in, and where work done here goes", () => {
    mockAuth = { status: "unauthenticated", elsewhere: true };
    show();
    const notice = screen.getByRole("region", { name: "Not signed in on this tab" });
    expect(notice).toHaveTextContent(/signed in to Learn in another tab, but not in this one/);
    expect(notice).toHaveTextContent(/kept in this browser and not in your account/);
    expect(screen.getByRole("link", { name: "Sign in here" })).toHaveAttribute("href", "/login?next=%2Flearn%2F00-prereqs");
  });

  it("says it in Spanish", () => {
    localStorage.setItem("qc:locale", "es");
    mockAuth = { status: "unauthenticated", elsewhere: true };
    show();
    expect(screen.getByRole("region", { name: "Sin sesión en esta pestaña" })).toHaveTextContent(/en otra pestaña/);
  });

  it.each([
    ["unauthenticated", false],
    ["configuring", true],
    ["unconfigured", false],
  ])("is silent while %s (elsewhere: %s)", (status, elsewhere) => {
    localStorage.setItem("qc:card:demo", "1");
    mockAuth = { status, elsewhere };
    const { container } = show();
    expect(container).toBeEmptyDOMElement();
  });
});

it("is mounted once for the whole site, above the page and its account wall", () => {
  const layout = readFileSync(join(__dirname, "../../../src/app/layout.tsx"), "utf8");
  expect(layout).toMatch(/<main id="main"[^>]*>\s*<AccountNotice \/>\s*<AuthWall>/);
});
