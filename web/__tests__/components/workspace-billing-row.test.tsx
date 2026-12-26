/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConsolePanel } from "@/components/workspace/console-panel";
import { LocaleProvider } from "@/i18n";
import { clearWallet, refreshWallet } from "@/lib/wallet-store";

let mockStatus = "authenticated";
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ status: mockStatus, email: "a@example.com", signOut: jest.fn() }),
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  usePathname: () => "/workspace",
}));
jest.mock("@/lib/billing-client", () => ({
  ...jest.requireActual("@/lib/billing-client"),
  getWallet: jest.fn(),
  openPortal: jest.fn(),
}));
import { getWallet, openPortal, type Wallet } from "@/lib/billing-client";

const ENV = {
  NEXT_PUBLIC_BILLING_URL: "https://billing.example.com",
  NEXT_PUBLIC_COGNITO_USER_POOL_ID: "us-east-2_Pool",
  NEXT_PUBLIC_COGNITO_CLIENT_ID: "client",
  NEXT_PUBLIC_COGNITO_DOMAIN: "auth.example.com",
  NEXT_PUBLIC_AWS_REGION: "us-east-2",
};
const YEAR = new Date().getFullYear() + 1;
const PERIOD_END = Date.UTC(YEAR, 2, 15, 12) / 1000;
const PLUS: Wallet = {
  tier: "plus",
  credits: 1890,
  subscriptionStatus: "active",
  currentPeriodEnd: PERIOD_END,
  cancelAtPeriodEnd: false,
  hasBillingAccount: true,
};
const FREE: Wallet = { tier: "free", credits: 0, subscriptionStatus: null };

beforeEach(() => {
  Object.assign(process.env, ENV);
  mockStatus = "authenticated";
  (getWallet as jest.Mock).mockReset().mockResolvedValue(PLUS);
});
afterEach(() => {
  cleanup();
  act(() => clearWallet());
  for (const k of [...Object.keys(ENV), "NEXT_PUBLIC_SALES_OPEN"]) delete process.env[k];
  localStorage.clear();
});

async function renderRow(locale: "en" | "es" = "en") {
  localStorage.setItem("qc:locale", locale);
  render(
    <LocaleProvider>
      <ConsolePanel email="a@example.com" onSignOut={() => {}} />
    </LocaleProvider>,
  );
  await act(async () => {});
  return screen.getByRole("region", {
    name: locale === "es" ? "Plan y facturación" : "Plan and billing",
  });
}

test("shows the plan, the balance, the renewal date and Manage billing, store open or not", async () => {
  const row = await renderRow();
  expect(within(row).getByText("Plan").nextElementSibling).toHaveTextContent("Plus");
  expect(within(row).getByText("Balance").nextElementSibling).toHaveTextContent("1,890 credits");
  expect(row).toHaveTextContent(`Renews on March 15, ${YEAR}`);
  expect(within(row).getByRole("button", { name: "Manage billing for Plus" })).toBeEnabled();
});

test("is in Spanish for a Spanish reader, dates included", async () => {
  (getWallet as jest.Mock).mockResolvedValue({ ...PLUS, cancelAtPeriodEnd: true });
  const row = await renderRow("es");
  expect(row).toHaveTextContent(`Termina el 15 de marzo de ${YEAR}. No se renovará.`);
  expect(row).toHaveTextContent("1,890 créditos");
  expect(row).not.toHaveTextContent(/Plan and|Balance|Ends on|Manage/);
});

test("a failed payment is named, with the portal beside it", async () => {
  (getWallet as jest.Mock).mockResolvedValue({ ...PLUS, subscriptionStatus: "past_due" });
  const row = await renderRow();
  expect(row).toHaveTextContent("Payment failed.");
  expect(row).toHaveTextContent(/update your card/i);
  expect(within(row).getByRole("button", { name: /^Manage billing/ })).toBeEnabled();
});

test("a member whose plan has ended still reaches the portal", async () => {
  (getWallet as jest.Mock).mockResolvedValue({
    ...FREE,
    credits: 400,
    subscriptionStatus: "canceled",
    hasBillingAccount: true,
  });
  const row = await renderRow();
  expect(within(row).getByText("Plan").nextElementSibling).toHaveTextContent("Free");
  expect(row).toHaveTextContent("400 credits");
  expect(within(row).getByRole("button", { name: "Manage billing" })).toBeEnabled();
});

test("Check again keeps keyboard focus on the row once the plan loads, and on the button until then", async () => {
  (getWallet as jest.Mock).mockRejectedValue(new Error("502"));
  const row = await renderRow();
  const again = within(row).getByRole("button", { name: "Check again" });
  await userEvent.click(again);
  expect(again).toHaveFocus();
  (getWallet as jest.Mock).mockResolvedValue(PLUS);
  await userEvent.click(again);
  expect(await within(row).findByText("Plus")).toBeInTheDocument();
  expect(within(row).getByRole("heading", { name: "Plan and billing" })).toHaveFocus();
});

test("a plan that loads while the member is elsewhere does not take their focus", async () => {
  (getWallet as jest.Mock).mockRejectedValue(new Error("502"));
  const row = await renderRow();
  (getWallet as jest.Mock).mockResolvedValue(PLUS);
  within(row).getByRole("button", { name: "Manage billing" }).blur();
  await act(async () => void (await refreshWallet()));
  expect(within(row).getByText("Plus")).toBeInTheDocument();
  expect(document.body).toHaveFocus();
});

test("a member who never paid sees no portal, and a link to plans only when they are on sale", async () => {
  (getWallet as jest.Mock).mockResolvedValue(FREE);
  let row = await renderRow();
  expect(within(row).queryByRole("button")).not.toBeInTheDocument();
  expect(within(row).queryByRole("link")).not.toBeInTheDocument();
  cleanup();
  process.env.NEXT_PUBLIC_SALES_OPEN = "1";
  row = await renderRow("es");
  expect(within(row).getByRole("link", { name: "Ver los planes" })).toHaveAttribute(
    "href",
    "/es/pricing",
  );
});

test("when the wallet does not load, cancelling is still possible", async () => {
  (getWallet as jest.Mock).mockRejectedValue(new Error("502"));
  (openPortal as jest.Mock).mockReturnValue(new Promise(() => {}));
  const row = await renderRow();
  expect(within(row).getByRole("status")).toHaveTextContent(/balance unavailable/i);
  await userEvent.click(within(row).getByRole("button", { name: "Manage billing" }));
  expect(openPortal).toHaveBeenCalledTimes(1);
});

test("a refund debt says why spending is paused", async () => {
  (getWallet as jest.Mock).mockResolvedValue({ ...PLUS, clawbackOwedCredits: 250 });
  expect(await renderRow()).toHaveTextContent(/Spending paused\..*250 credits owed/);
});

test("is absent when billing is not configured", () => {
  delete process.env.NEXT_PUBLIC_BILLING_URL;
  render(<ConsolePanel email="a@example.com" onSignOut={() => {}} />);
  expect(screen.queryByText("Plan and billing")).not.toBeInTheDocument();
  expect(getWallet).not.toHaveBeenCalled();
});
