/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { StrictMode } from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const signOut = jest.fn();
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ status: "authenticated", signOut }),
}));

const deleteProgress = jest.fn();
jest.mock("@/lib/sync-client", () => ({
  deleteProgress: (...a: unknown[]) => deleteProgress(...a),
}));

const isReviewPrefsConfigured = jest.fn(() => true);
const deleteReminderPrefs = jest.fn();
jest.mock("@/lib/review-prefs-client", () => ({
  isReviewPrefsConfigured: () => isReviewPrefsConfigured(),
  deleteReminderPrefs: (...a: unknown[]) => deleteReminderPrefs(...a),
}));

import { DeleteLearnData } from "@/components/auth/delete-learn-data";
import { setCurrentOwner } from "@/lib/progress-owner";
// Real module (only sync-client is mocked): the tombstone reset under test.
import { applySnapshot, registerLocalDeletion, resetLocalDeletions } from "@/lib/progress-merge";

const openAndConfirm = async () => {
  fireEvent.click(screen.getByRole("button", { name: /^delete your learn data$/i }));
  fireEvent.change(screen.getByLabelText(/type/i), { target: { value: "delete" } });
  fireEvent.click(screen.getByRole("button", { name: /delete my learn data/i }));
};

describe("DeleteLearnData", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    process.env.NEXT_PUBLIC_SYNC_URL = "https://sync.example";
    isReviewPrefsConfigured.mockReturnValue(true);
    deleteProgress.mockResolvedValue(undefined);
    deleteReminderPrefs.mockResolvedValue(undefined);
    signOut.mockResolvedValue(undefined);
  });

  afterEach(() => {
    delete process.env.NEXT_PUBLIC_SYNC_URL;
  });

  it("requires the typed confirmation before the destructive button arms", () => {
    render(<DeleteLearnData />);
    fireEvent.click(screen.getByRole("button", { name: /^delete your learn data$/i }));
    const confirm = screen.getByRole("button", { name: /delete my learn data/i });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/type/i), { target: { value: "delet" } });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/type/i), { target: { value: "delete" } });
    expect(confirm).toBeEnabled();
  });

  it("states plainly what will be deleted", () => {
    render(<DeleteLearnData />);
    fireEvent.click(screen.getByRole("button", { name: /^delete your learn data$/i }));
    expect(screen.getByText(/synced progress on the server/i)).toBeInTheDocument();
    expect(screen.getByText(/email reminder preference/i)).toBeInTheDocument();
    expect(screen.getByText(/this browser's copy of your progress/i)).toBeInTheDocument();
    expect(screen.getByText(/your qdev account stays open/i)).toBeInTheDocument();
    expect(screen.getByText(/no undo/i)).toBeInTheDocument();
  });

  it("deletes in the safe order (server progress, prefs, THEN this browser), clears qc:*, signs out", async () => {
    localStorage.setItem("qc:section:a", "1");
    localStorage.setItem("qc:card:x", "{}");
    localStorage.setItem("qc-sync:meta", '{"sub":"u1"}');
    localStorage.setItem("unrelated", "keep");

    render(<DeleteLearnData />);
    await openAndConfirm();

    await waitFor(() => expect(signOut).toHaveBeenCalled());
    // Signing out comes last: it leaves the page, and each step before it needs the session.
    const order = [
      deleteProgress.mock.invocationCallOrder[0],
      deleteReminderPrefs.mock.invocationCallOrder[0],
      signOut.mock.invocationCallOrder[0],
    ];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(localStorage.getItem("qc:section:a")).toBeNull();
    expect(localStorage.getItem("qc:card:x")).toBeNull();
    expect(localStorage.getItem("qc-sync:meta")).toBeNull();
    expect(localStorage.getItem("unrelated")).toBe("keep");
  });

  // Every family of learning key the site writes in this browser.
  const MINE = {
    "qc:o:member-1:card:mine": "1",
    "ql-tried:member-1": '["a"]',
    "ql-peeked:member-1": "{}",
    "ql-keep:member-1:run:cell": "code",
    "ql-read:00-prereqs": "0,1",
    "ql-total:00-prereqs": "6",
    "ql-pos:00-prereqs": "{}",
    "ql-last": "00-prereqs",
  };
  const SIGNED_OUT = { "qc:card:quiz:demo": "1", "ql-tried:anon": '["b"]' };
  const KEPT = { "qc:o:other-member:card:theirs": "1", "qc:locale": "es", "ql-editor-plain": "1" };

  it.each([false, true])(
    "leaves no learning behind it, and what was done signed out only if the box is unticked (ticked: %s)",
    async (ticked) => {
      setCurrentOwner("member-1");
      for (const [k, v] of Object.entries({ ...MINE, ...SIGNED_OUT, ...KEPT })) localStorage.setItem(k, v);
      try {
        render(<DeleteLearnData />);
        fireEvent.click(screen.getByRole("button", { name: /^delete your learn data$/i }));
        const box = screen.getByRole("checkbox", { name: /1 item of progress made in this browser while signed out/i });
        expect(box).toHaveAttribute("id", "delete-signed-out-progress");
        expect(box).not.toBeChecked();
        if (ticked) fireEvent.click(box);
        fireEvent.change(screen.getByLabelText(/type the word/i), { target: { value: "delete" } });
        fireEvent.click(screen.getByRole("button", { name: /delete my learn data/i }));
        await waitFor(() => expect(signOut).toHaveBeenCalled());
        expect({ ...localStorage }).toEqual(ticked ? KEPT : { ...KEPT, ...SIGNED_OUT });
      } finally {
        setCurrentOwner(null);
      }
    },
  );

  it("says nothing about signed-out progress where there is none", () => {
    render(<DeleteLearnData />);
    fireEvent.click(screen.getByRole("button", { name: /^delete your learn data$/i }));
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("resets session tombstones with the local wipe (a stale one would suppress the next account's first sync)", async () => {
    // Account A un-completed a section this session, then deleted their data.
    // clearLocal wipes qc-sync:meta, so sync's boundSub-mismatch branch — the
    // only other resetLocalDeletions call — can never fire for account B in
    // this same tab. Without the reset, B's first-sync applySnapshot would
    // silently skip B's own completed section under A's stale tombstone.
    registerLocalDeletion("qc:section:x");
    try {
      render(<DeleteLearnData />);
      await openAndConfirm();
      await waitFor(() => expect(signOut).toHaveBeenCalled());
      expect(applySnapshot({ "qc:section:x": "1" })).toBe(1);
      expect(localStorage.getItem("qc:section:x")).toBe("1");
    } finally {
      resetLocalDeletions();
      localStorage.clear();
    }
  });

  it("STOPS when the progress delete fails: no further deletes, still signed in", async () => {
    deleteProgress.mockRejectedValue(new Error("500"));
    localStorage.setItem("qc:section:a", "1");

    render(<DeleteLearnData />);
    await openAndConfirm();

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/nothing was deleted/i),
    );
    expect(deleteReminderPrefs).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
    expect(localStorage.getItem("qc:section:a")).toBe("1"); // local copy intact
  });

  it("STOPS when the prefs delete fails and says what went and what did not", async () => {
    deleteReminderPrefs.mockRejectedValue(new Error("500"));

    render(<DeleteLearnData />);
    await openAndConfirm();

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/progress was deleted from the server, but your email reminder preference was not/i),
    );
    expect(signOut).not.toHaveBeenCalled();
  });

  it("points closing the account at QDEV, before and after the panel opens", () => {
    render(<DeleteLearnData />);
    for (const press of [false, true]) {
      if (press) fireEvent.click(document.getElementById("delete-learn-data")!);
      const link = screen.getByRole("link", { name: /close your qdev account/i });
      expect(link).toHaveAttribute("href", "https://quantumdev.io/account/#settings-close");
      expect(link).toHaveAttribute("id", "close-qdev-account");
      // Nothing about plans on a build that has none.
      expect(document.body).not.toHaveTextContent(/plan|credits/i);
    }
  });

  it("where plans exist, says closing ends one at once and that deleting data does not", () => {
    // Billing counts as on only where someone can sign in.
    const env = {
      NEXT_PUBLIC_BILLING_URL: "https://billing.example",
      NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-2_Pool",
      NEXT_PUBLIC_COGNITO_CLIENT_ID: "client",
      NEXT_PUBLIC_COGNITO_DOMAIN: "auth.example.com",
      NEXT_PUBLIC_AWS_REGION: "us-east-2",
    };
    Object.assign(process.env, env);
    try {
      render(<DeleteLearnData />);
      expect(screen.getByText(/ends a learn plan at once, with no refund.*lose any unused credits, bought ones included/i)).toBeInTheDocument();
      fireEvent.click(document.getElementById("delete-learn-data")!);
      expect(screen.getByText(/your plan, your credits and your payment records stay/i)).toBeInTheDocument();
    } finally {
      for (const k of Object.keys(env)) delete process.env[k];
    }
  });

  it("skips the progress step (and its list item) when sync is not configured", async () => {
    delete process.env.NEXT_PUBLIC_SYNC_URL;

    render(<DeleteLearnData />);
    fireEvent.click(screen.getByRole("button", { name: /^delete your learn data$/i }));
    expect(screen.queryByText(/synced progress on the server/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/type/i), { target: { value: "delete" } });
    fireEvent.click(screen.getByRole("button", { name: /delete my learn data/i }));

    await waitFor(() => expect(signOut).toHaveBeenCalled());
    expect(deleteProgress).not.toHaveBeenCalled();
    expect(deleteReminderPrefs).toHaveBeenCalled();
  });

  // WCAG 2.4.3 (focus order): opening replaces the focused trigger with a whole
  // new section, and cancelling replaces it back — focus must follow, and the
  // first render must never steal it.
  describe("focus management", () => {
    it("does not steal focus on initial mount (even under StrictMode's double-invoke)", () => {
      render(
        <StrictMode>
          <DeleteLearnData />
        </StrictMode>
      );
      expect(screen.getByRole("button", { name: /^delete your learn data$/i })).not.toHaveFocus();
    });

    it("moves focus to the section heading when the confirmation opens", () => {
      render(<DeleteLearnData />);
      fireEvent.click(screen.getByRole("button", { name: /^delete your learn data$/i }));
      expect(screen.getByRole("heading", { name: /delete your learn data/i })).toHaveFocus();
    });

    it("returns focus to the re-mounted trigger on Cancel", () => {
      render(<DeleteLearnData />);
      fireEvent.click(screen.getByRole("button", { name: /^delete your learn data$/i }));
      fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
      expect(screen.getByRole("button", { name: /^delete your learn data$/i })).toHaveFocus();
    });
  });
});
