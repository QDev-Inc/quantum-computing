/**
 * @jest-environment jsdom
 */
// web/__tests__/components/pricing-checkout-return-notice.test.tsx
import "@testing-library/jest-dom";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CheckoutReturnNotice, POLL_DELAYS_MS } from "@/components/pricing/checkout-return-notice";
import { LocaleProvider } from "@/i18n";
import { rememberCheckout } from "@/lib/pending-checkout";
import { clearWallet } from "@/lib/wallet-store";

let mockStatus = "unconfigured";
jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ status: mockStatus }) }));
jest.mock("@/lib/billing-client", () => ({
  getWallet: jest.fn(),
  isBillingConfigured: () => mockStatus !== "unconfigured",
}));
import { getWallet, type Wallet } from "@/lib/billing-client";

function setSearch(search: string) {
  window.history.replaceState({}, "", `/pricing${search}`);
}

afterEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  mockStatus = "unconfigured";
  setSearch("");
});

function renderNotice(outcome: "success" | "cancelled", locale: "en" | "es" = "en") {
  cleanup();
  localStorage.setItem("qc:locale", locale);
  return render(
    <LocaleProvider>
      <CheckoutReturnNotice outcome={outcome} />
    </LocaleProvider>,
  );
}

test("renders nothing on a fresh visit", () => {
  renderNotice("cancelled");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test("renders nothing for the other outcome", () => {
  setSearch("?checkout=success");
  renderNotice("cancelled");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test("acknowledges a cancelled checkout and says nothing was charged", () => {
  setSearch("?checkout=cancelled");
  renderNotice("cancelled");
  expect(screen.getByRole("status")).toHaveTextContent(/nothing was charged/i);
});

test("confirms a payment WITHOUT claiming the credits have landed", () => {
  // The webhook grants them, so at this moment the balance may not have moved.
  // Saying "added" here would be the same overstatement the pricing copy is
  // guarded against everywhere else.
  setSearch("?checkout=success");
  renderNotice("success");
  const notice = screen.getByRole("status");
  expect(notice).toHaveTextContent(/payment received/i);
  expect(notice).toHaveTextContent(/on the way/i);
  expect(notice).not.toHaveTextContent(/added to your wallet|already in your wallet/i);
});

test("strips the parameter so a reload does not re-announce the purchase", async () => {
  setSearch("?checkout=success&utm=x");
  renderNotice("success");
  await waitFor(() => expect(window.location.search).toBe("?utm=x"));
  expect(window.location.pathname).toBe("/pricing");
});

test("can be dismissed", async () => {
  setSearch("?checkout=cancelled");
  renderNotice("cancelled");
  await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

test("speaks both shipped locales", () => {
  setSearch("?checkout=success");
  renderNotice("success", "es");
  expect(screen.getByRole("status")).toHaveTextContent(/en camino/i);
});

describe("after a payment", () => {
  const FREE: Wallet = { tier: "free", credits: 0, subscriptionStatus: null };
  const PLUS: Wallet = { tier: "plus", credits: 1900, subscriptionStatus: "active" };
  const read = getWallet as jest.Mock;
  const notice = () => screen.getByTestId("checkout-success");
  const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
  const LIMIT = POLL_DELAYS_MS.reduce((a, b) => a + b, 0);

  beforeEach(() => {
    jest.useFakeTimers();
    mockStatus = "authenticated";
    read.mockReset().mockResolvedValue(FREE);
    setSearch("?checkout=success");
  });
  afterEach(() => {
    cleanup();
    act(() => clearWallet());
    jest.useRealTimers();
  });

  test("waits for the plan AND the credits, then says so in the same status region", async () => {
    rememberCheckout("plus", FREE);
    renderNotice("success");
    await wait(0);
    const region = notice();
    expect(region).toHaveAttribute("role", "status");
    expect(region).toHaveTextContent(/your plan and credits are on the way/i);

    // The tier can land a moment before the invoice that grants the credits.
    read.mockResolvedValue({ ...PLUS, credits: 0 });
    await wait(3000);
    expect(region).toHaveTextContent(/on the way/i);

    read.mockResolvedValue(PLUS);
    await wait(3000);
    expect(region).toHaveTextContent("Plus is active and your balance is 1,900 credits.");
    // The node a screen reader is watching, not a new one.
    expect(notice()).toBe(region);

    const calls = read.mock.calls.length;
    await wait(LIMIT);
    expect(read).toHaveBeenCalledTimes(calls);
  });

  test("a top-up is not called done on the strength of the old balance", async () => {
    rememberCheckout(null, PLUS);
    read.mockResolvedValue(PLUS);
    renderNotice("success");
    await wait(5000);
    expect(notice()).toHaveTextContent(/on the way/i);
    read.mockResolvedValue({ ...PLUS, credits: 3900 });
    await wait(5000);
    expect(notice()).toHaveTextContent("Your balance is now 3,900 credits.");
  });

  test("credits that went to pay off a refund debt still count as arrived", async () => {
    rememberCheckout(null, { ...PLUS, credits: 0, clawbackOwedCredits: 3000 });
    read.mockResolvedValue({ ...PLUS, credits: 0, clawbackOwedCredits: 1000 });
    renderNotice("success");
    await wait(0);
    expect(notice()).toHaveTextContent("Your balance is now 0 credits.");
  });

  test("with nothing remembered, a paid plan with credits is taken as arrived", async () => {
    read.mockResolvedValue(PLUS);
    renderNotice("success");
    await wait(0);
    expect(notice()).toHaveTextContent("Plus is active");
  });

  test.each([
    ["en", /payment received.*reload this page/i],
    ["es", /pago recibido.*recarga esta página/i],
  ] as const)("stops after the limit and gives the support address (%s)", async (locale, text) => {
    rememberCheckout("plus", FREE);
    renderNotice("success", locale);
    await wait(0);
    await wait(LIMIT);
    expect(notice()).toHaveTextContent(text);
    expect(screen.getByRole("link", { name: "support@quantumdev.io" })).toHaveAttribute(
      "href",
      "mailto:support@quantumdev.io",
    );
    const calls = read.mock.calls.length;
    expect(calls).toBe(POLL_DELAYS_MS.length + 1);
    await wait(LIMIT);
    expect(read).toHaveBeenCalledTimes(calls);
  });

  test("a wallet that keeps failing ends the same way, never as a failed payment", async () => {
    read.mockRejectedValue(new Error("502"));
    renderNotice("success");
    await wait(0);
    await wait(LIMIT);
    expect(notice()).toHaveTextContent(/payment received/i);
    expect(notice()).toHaveTextContent(/support@quantumdev\.io/);
  });

  test("dismissing the notice stops the reads", async () => {
    renderNotice("success");
    await wait(0);
    act(() => screen.getByRole("button", { name: "Dismiss" }).click());
    const calls = read.mock.calls.length;
    await wait(LIMIT);
    expect(read).toHaveBeenCalledTimes(calls);
  });

  test("a cancelled checkout forgets what was being bought", async () => {
    rememberCheckout("plus", FREE);
    setSearch("?checkout=cancelled");
    renderNotice("cancelled");
    await wait(0);
    expect(sessionStorage).toHaveLength(0);
  });
});
