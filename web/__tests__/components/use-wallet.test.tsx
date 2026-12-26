/**
 * @jest-environment jsdom
 */
import "@testing-library/jest-dom";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useWallet } from "@/components/pricing/use-wallet";
import { setCurrentOwner } from "@/lib/progress-owner";
import { clearWallet } from "@/lib/wallet-store";
import type { Wallet } from "@/lib/billing-client";

let mockStatus = "authenticated";
jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ status: mockStatus }) }));
jest.mock("@/lib/billing-client", () => ({
  getWallet: jest.fn(),
  isBillingConfigured: jest.fn(),
}));
import { getWallet, isBillingConfigured } from "@/lib/billing-client";

const read = getWallet as jest.Mock;
const PLUS: Wallet = { tier: "plus", credits: 1890, subscriptionStatus: "active" };

beforeEach(() => {
  mockStatus = "authenticated";
  (isBillingConfigured as jest.Mock).mockReturnValue(true);
  read.mockReset().mockResolvedValue(PLUS);
  setCurrentOwner("sub-a");
});
afterEach(() => {
  act(() => clearWallet());
  setCurrentOwner(null);
  jest.restoreAllMocks();
});

function Probe({ id = "probe" }: { id?: string }) {
  const { status, wallet, refetch } = useWallet();
  return (
    <button data-testid={id} onClick={() => void refetch()}>
      {status}:{wallet ? `${wallet.tier} ${wallet.credits}` : "none"}
    </button>
  );
}
const probe = (id = "probe") => screen.getByTestId(id);

test("a direct load waits for sign-in, then reads the wallet", async () => {
  // The defect: one read on mount, before the session was restored, that failed
  // and was never tried again. A subscriber opening /pricing saw "Get Plus".
  mockStatus = "configuring";
  const { rerender } = render(<Probe />);
  expect(probe()).toHaveTextContent("loading:none");
  expect(read).not.toHaveBeenCalled();

  mockStatus = "authenticated";
  rerender(<Probe />);
  await waitFor(() => expect(probe()).toHaveTextContent("ready:plus 1890"));
  expect(read).toHaveBeenCalledTimes(1);
});

test("signed out: says so, asks nothing, and refetch asks nothing", async () => {
  mockStatus = "unauthenticated";
  render(<Probe />);
  expect(probe()).toHaveTextContent("signed-out:none");
  fireEvent.click(probe());
  await act(async () => {});
  expect(read).not.toHaveBeenCalled();
});

test("without a billing backend nothing is read", () => {
  (isBillingConfigured as jest.Mock).mockReturnValue(false);
  render(<Probe />);
  expect(probe()).toHaveTextContent("unconfigured:none");
  expect(read).not.toHaveBeenCalled();
});

test("two surfaces, and a second page soon after, share one read", async () => {
  const { unmount } = render(
    <>
      <Probe id="a" />
      <Probe id="b" />
    </>,
  );
  await waitFor(() => expect(probe("a")).toHaveTextContent("ready:plus 1890"));
  expect(probe("b")).toHaveTextContent("ready:plus 1890");
  unmount();
  render(<Probe />);
  expect(probe()).toHaveTextContent("ready:plus 1890");
  expect(read).toHaveBeenCalledTimes(1);
});

test("a copy more than a minute old is read again on the next page", async () => {
  const { unmount } = render(<Probe />);
  await waitFor(() => expect(probe()).toHaveTextContent("ready"));
  unmount();
  read.mockResolvedValue({ ...PLUS, credits: 5 });
  jest.spyOn(Date, "now").mockReturnValue(Date.now() + 61_000);
  render(<Probe />);
  // The old balance stays on screen until the new one is here.
  expect(probe()).toHaveTextContent("ready:plus 1890");
  await waitFor(() => expect(probe()).toHaveTextContent("ready:plus 5"));
});

test("a failed read is an error, not a free account, and refetch recovers it", async () => {
  read.mockRejectedValueOnce(new Error("502"));
  render(<Probe />);
  await waitFor(() => expect(probe()).toHaveTextContent("error:none"));
  fireEvent.click(probe());
  await waitFor(() => expect(probe()).toHaveTextContent("ready:plus 1890"));
});

test("a failed refresh keeps the balance already shown", async () => {
  render(<Probe />);
  await waitFor(() => expect(probe()).toHaveTextContent("ready"));
  read.mockRejectedValueOnce(new Error("502"));
  fireEvent.click(probe());
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  await act(async () => {});
  expect(probe()).toHaveTextContent("ready:plus 1890");
});

test("a session that has quietly ended reads as signed out", async () => {
  read.mockRejectedValue(Object.assign(new Error("not signed in"), { name: "BillingAuthError" }));
  render(<Probe />);
  await waitFor(() => expect(probe()).toHaveTextContent("signed-out:none"));
});

test("signing out forgets the wallet, even with an answer on its way", async () => {
  let answer: (w: Wallet) => void = () => {};
  read.mockReturnValue(new Promise<Wallet>((r) => (answer = r)));
  const { rerender } = render(<Probe />);
  await waitFor(() => expect(read).toHaveBeenCalled());
  mockStatus = "unauthenticated";
  rerender(<Probe />);
  await act(async () => answer(PLUS));
  expect(probe()).toHaveTextContent("signed-out:none");
});

test("the next account on a shared browser never sees the last one's balance", async () => {
  // The first account signs out on a page that shows no wallet, so nothing here
  // hears about it. The copy's owner is what tells them apart.
  const { unmount } = render(<Probe />);
  await waitFor(() => expect(probe()).toHaveTextContent("ready:plus 1890"));
  unmount();
  setCurrentOwner("sub-b");
  read.mockResolvedValue({ tier: "free", credits: 0, subscriptionStatus: null });
  render(<Probe />);
  expect(probe()).toHaveTextContent("loading:none");
  await waitFor(() => expect(probe()).toHaveTextContent("ready:free 0"));
});

test("coming back from the billing portal with Back reads the wallet again", async () => {
  render(<Probe />);
  await waitFor(() => expect(probe()).toHaveTextContent("ready:plus 1890"));
  read.mockResolvedValue({ tier: "free", credits: 1890, subscriptionStatus: "canceled" });
  const restored = new Event("pageshow");
  Object.defineProperty(restored, "persisted", { value: true });
  fireEvent(window, restored);
  await waitFor(() => expect(probe()).toHaveTextContent("ready:free 1890"));
});
