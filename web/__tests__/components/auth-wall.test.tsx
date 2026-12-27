/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { render, screen } from "@testing-library/react";
import { AuthWall } from "@/components/auth/auth-wall";

let mockRequired: boolean;
jest.mock("@/lib/auth-config", () => ({ isAccountRequired: () => mockRequired }));

let mockStatus: string;
let mockPathname: string;
const replace = jest.fn();

jest.mock("@/components/auth/auth-provider", () => ({
  __esModule: true,
  useAuth: () => ({ status: mockStatus, signOut: async () => {} }),
}));

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ replace, push: jest.fn() }),
}));

const CHILD = "PROTECTED-CONTENT";
function renderWall() {
  return render(
    <AuthWall>
      <div>{CHILD}</div>
    </AuthWall>,
  );
}

describe("AuthWall, on a build that asks for no account", () => {
  // Turning sign-in on must never close a page that was open (the default
  // until the founder says otherwise).
  it.each(["configuring", "unauthenticated", "authenticated", "unconfigured"])(
    "every page is open while the status is %s",
    (status) => {
      mockRequired = false;
      mockStatus = status;
      replace.mockReset();
      for (const p of ["/learn/01-foundations", "/workspace", "/review", "/credentials", "/playground"]) {
        mockPathname = p;
        const { unmount } = renderWall();
        expect(screen.getByText(CHILD)).toBeInTheDocument();
        unmount();
      }
      expect(replace).not.toHaveBeenCalled();
    },
  );
});

describe("AuthWall, on a build that asks for an account", () => {
  beforeEach(() => {
    replace.mockReset();
    mockRequired = true;
    mockStatus = "unauthenticated";
    mockPathname = "/learn/01-foundations";
  });

  it("renders children on public routes even when signed out", () => {
    for (const p of ["/", "/pricing", "/login", "/auth/callback", "/privacy", "/e2e-fixtures/py-reps"]) {
      mockPathname = p;
      const { unmount } = renderWall();
      expect(screen.getByText(CHILD)).toBeInTheDocument();
      unmount();
    }
    expect(replace).not.toHaveBeenCalled();
  });

  it("leaves /changelog public — a signed-out visitor is exactly who it is for", () => {
    mockPathname = "/changelog";
    renderWall();
    expect(screen.getByText(CHILD)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("leaves the glossary and its term pages public, so they can be found by search", () => {
    for (const p of ["/glossary", "/glossary/qubit"]) {
      mockPathname = p;
      const { unmount } = renderWall();
      expect(screen.getByText(CHILD)).toBeInTheDocument();
      unmount();
    }
    expect(replace).not.toHaveBeenCalled();
  });

  it("keeps lessons behind the wall", () => {
    mockPathname = "/learn/01-foundations";
    renderWall();
    expect(screen.queryByText(CHILD)).not.toBeInTheDocument();
  });

  it("leaves the Founding Ten proof pages public — they are third-party verifiable", () => {
    for (const p of ["/founding-ten", "/founding-ten/charter-01"]) {
      mockPathname = p;
      const { unmount } = renderWall();
      expect(screen.getByText(CHILD)).toBeInTheDocument();
      unmount();
    }
    expect(replace).not.toHaveBeenCalled();
  });

  it("renders children when auth is unconfigured (static export / tests / local dev)", () => {
    mockStatus = "unconfigured";
    renderWall();
    expect(screen.getByText(CHILD)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("renders children on a protected route when the visitor is signed in", () => {
    mockStatus = "authenticated";
    renderWall();
    expect(screen.getByText(CHILD)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("holds on the gate (no content, no redirect) while the session is still configuring", () => {
    mockStatus = "configuring";
    renderWall();
    expect(screen.queryByText(CHILD)).not.toBeInTheDocument();
    expect(screen.getByText(/checking your access/i)).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("redirects a signed-out visitor off a protected route, preserving the destination", () => {
    mockPathname = "/playground";
    renderWall();
    expect(screen.queryByText(CHILD)).not.toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith("/login?next=%2Fplayground");
  });

  it("keeps the hash, which can hold a shared circuit", () => {
    mockPathname = "/playground";
    window.history.replaceState({}, "", "/playground#c=abc");
    try {
      renderWall();
      expect(replace).toHaveBeenCalledWith("/login?next=%2Fplayground%23c%3Dabc");
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });

  it("keeps the query, so a buyer whose session ended still hears the payment went through", () => {
    mockPathname = "/workspace";
    window.history.replaceState({}, "", "/workspace?checkout=success");
    try {
      renderWall();
      expect(replace).toHaveBeenCalledWith(
        `/login?next=${encodeURIComponent("/workspace?checkout=success")}`,
      );
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });
});
