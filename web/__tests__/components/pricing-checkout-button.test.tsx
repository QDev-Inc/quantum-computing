/**
 * @jest-environment jsdom
 */
// web/__tests__/components/pricing-checkout-button.test.tsx
import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CheckoutButton } from "@/components/pricing/checkout-button";
import { LocaleProvider } from "@/i18n";

jest.mock("@/lib/billing-client", () => ({
  startCheckout: jest.fn(),
  openPortal: jest.fn(),
  isAlreadySubscribed: (e: { status?: number; code?: string }) =>
    e.status === 409 && e.code === "already_subscribed",
  // instanceof must work in the component, so mirror a real Error subclass
  BillingAuthError: class BillingAuthError extends Error {
    constructor() {
      super("not signed in");
      this.name = "BillingAuthError";
    }
  },
}));
import { startCheckout, openPortal, BillingAuthError } from "@/lib/billing-client";

let navigate: jest.Mock;
beforeEach(() => {
  navigate = jest.fn();
});
afterEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

const alreadySubscribed = () =>
  Object.assign(new Error("409"), { status: 409, code: "already_subscribed" });

test("clicking sends the browser to the returned Checkout URL", async () => {
  (startCheckout as jest.Mock).mockResolvedValue("https://checkout.stripe.com/c/pay/cs_1");
  render(<CheckoutButton lookupKey="ql_plus_monthly" label="Get Plus" navigate={navigate} />);
  await userEvent.click(screen.getByRole("button", { name: "Get Plus" }));
  expect(startCheckout).toHaveBeenCalledWith("ql_plus_monthly", "en");
  await waitFor(() => expect(navigate).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_1"));
});

test("a signed-out click routes to sign-up instead of erroring", async () => {
  (startCheckout as jest.Mock).mockRejectedValue(new BillingAuthError());
  render(<CheckoutButton lookupKey="ql_pro_monthly" label="Get Pro" navigate={navigate} />);
  await userEvent.click(screen.getByRole("button", { name: "Get Pro" }));
  // The plan they picked travels with them, so pricing can open at it again.
  await waitFor(() =>
    expect(navigate).toHaveBeenCalledWith(
      `/login?mode=signup&next=${encodeURIComponent("/pricing?plan=pro")}`,
    ),
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a failed checkout shows a retry message and keeps the button reachable", async () => {
  (startCheckout as jest.Mock).mockRejectedValue(new Error("500"));
  render(<CheckoutButton lookupKey="ql_plus_monthly" label="Get Plus" navigate={navigate} />);
  await userEvent.click(screen.getByRole("button", { name: "Get Plus" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/could not start checkout/i);
  expect(navigate).not.toHaveBeenCalled();
  const button = screen.getByRole("button", { name: "Get Plus" });
  expect(button).toBeEnabled();
  // The alert asks for a retry, so the control has to still be under the
  // keyboard. `disabled={busy}` blurred it to <body> for the whole round trip
  // and nothing restored focus, which made "try again" mean "re-tab the page".
  expect(button).toHaveFocus();
});

test("a second click while busy does not start a second Checkout Session", async () => {
  // The double-submit guard that replaced `disabled={busy}`.
  let release: (url: string) => void = () => {};
  (startCheckout as jest.Mock).mockReturnValue(
    new Promise<string>((resolve) => {
      release = resolve;
    }),
  );
  render(<CheckoutButton lookupKey="ql_plus_monthly" label="Get Plus" navigate={navigate} />);
  await userEvent.click(screen.getByRole("button", { name: "Get Plus" }));
  await userEvent.click(screen.getByRole("button", { name: "Starting…" }));
  expect(startCheckout).toHaveBeenCalledTimes(1);
  release("https://checkout.stripe.com/c/pay/cs_1");
  await waitFor(() => expect(navigate).toHaveBeenCalledTimes(1));
});

test("a Spanish buyer's language goes to Checkout and into the way back", async () => {
  localStorage.setItem("qc:locale", "es");
  (startCheckout as jest.Mock).mockRejectedValue(new BillingAuthError());
  render(
    <LocaleProvider>
      <CheckoutButton lookupKey="ql_plus_monthly" label="Obtener Plus" navigate={navigate} />
    </LocaleProvider>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Obtener Plus" }));
  expect(startCheckout).toHaveBeenCalledWith("ql_plus_monthly", "es");
  await waitFor(() =>
    expect(navigate).toHaveBeenCalledWith(
      `/login?mode=signup&next=${encodeURIComponent("/es/pricing?plan=plus")}`,
    ),
  );
});

test("a held button cannot start a checkout, and says what it waits for", async () => {
  render(<CheckoutButton lookupKey="ql_plus_monthly" label="Get Plus" navigate={navigate} held />);
  const button = screen.getByRole("button", { name: "Get Plus" });
  expect(button).toBeDisabled();
  expect(button).toHaveAccessibleDescription("Checking your plan…");
  await userEvent.click(button);
  expect(startCheckout).not.toHaveBeenCalled();
});

test("already subscribed: the buyer is told, and taken to the billing portal", async () => {
  (startCheckout as jest.Mock).mockRejectedValue(alreadySubscribed());
  let release: (url: string) => void = () => {};
  (openPortal as jest.Mock).mockReturnValue(new Promise<string>((r) => (release = r)));
  render(<CheckoutButton lookupKey="ql_pro_monthly" label="Get Pro" navigate={navigate} />);
  await userEvent.click(screen.getByRole("button", { name: "Get Pro" }));
  expect(await screen.findByRole("status")).toHaveTextContent(/already have a subscription/i);
  release("https://billing.stripe.com/p/1");
  await waitFor(() => expect(navigate).toHaveBeenCalledWith("https://billing.stripe.com/p/1"));
  expect(navigate).toHaveBeenCalledTimes(1);
});

test("already subscribed and the portal will not open: says so and offers it again", async () => {
  (startCheckout as jest.Mock).mockRejectedValue(alreadySubscribed());
  (openPortal as jest.Mock).mockRejectedValue(new Error("500"));
  render(<CheckoutButton lookupKey="ql_pro_monthly" label="Get Pro" navigate={navigate} />);
  await userEvent.click(screen.getByRole("button", { name: "Get Pro" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/a second one was not started/i);
  expect(screen.getByRole("button", { name: "Manage billing" })).toBeEnabled();
  expect(navigate).not.toHaveBeenCalled();
});
