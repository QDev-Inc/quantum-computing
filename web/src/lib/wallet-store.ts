// One copy of the signed-in member's wallet for the whole tab. Every surface
// that shows a plan or a balance reads this through useWallet(), so two of them
// on one page, or two pages in one visit, make one request.
//
// The copy is tagged with its owner. Signing out on a page that shows no wallet
// runs nothing here, so the tag is what stops the next account on a shared
// browser from seeing the last one's balance.

import { getWallet, type Wallet } from "@/lib/billing-client";
import { currentOwner } from "@/lib/progress-owner";

export interface WalletSnapshot {
  owner: string | null;
  status: "idle" | "loading" | "ready" | "error" | "signed-out";
  wallet: Wallet | null;
  /** When the wallet was read, in epoch ms. */
  readAt: number;
}

const EMPTY: WalletSnapshot = { owner: null, status: "idle", wallet: null, readAt: 0 };
/** A page opened within this long of the last read reuses it. */
const FRESH_MS = 60_000;

let snapshot = EMPTY;
let inflight: { owner: string; done: Promise<Wallet | null> } | null = null;
// Bumped by every read and every clear, so a slow answer cannot overwrite what
// came after it.
let generation = 0;
const listeners = new Set<() => void>();

function publish(next: WalletSnapshot) {
  snapshot = next;
  for (const notify of listeners) notify();
}

// Back from Stripe with the back button: the browser restores this page as it
// was, plan and balance included, and either may have changed there.
function onPageShow(e: PageTransitionEvent) {
  if (e.persisted && snapshot.owner !== null) void refreshWallet();
}

export function subscribeWallet(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("pageshow", onPageShow);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("pageshow", onPageShow);
  };
}

export function walletSnapshot(): WalletSnapshot {
  return snapshot;
}

export function serverWalletSnapshot(): WalletSnapshot {
  return EMPTY;
}

/** Forget the wallet, for a sign-out. */
export function clearWallet(): void {
  generation++;
  inflight = null;
  if (snapshot !== EMPTY) publish(EMPTY);
}

async function read(owner: string, mine: number): Promise<Wallet | null> {
  const known = snapshot.owner === owner ? snapshot : null;
  // Keep showing a balance, or an error, while asking again: swapping it for a
  // loading state would remove the button the member just pressed.
  if (!known || known.status === "idle" || known.status === "signed-out") {
    publish({ owner, status: "loading", wallet: null, readAt: 0 });
  }
  try {
    const wallet = await getWallet();
    if (mine !== generation) return null;
    publish({ owner, status: "ready", wallet, readAt: Date.now() });
    return wallet;
  } catch (e) {
    if (mine !== generation) return null;
    if ((e as Error)?.name === "BillingAuthError") {
      publish({ owner, status: "signed-out", wallet: null, readAt: 0 });
    } else if (!known?.wallet) {
      publish({ owner, status: "error", wallet: null, readAt: 0 });
    }
    return null;
  } finally {
    if (mine === generation) inflight = null;
  }
}

/** Ask the backend now. Resolves with the wallet, or null if it did not come. */
export function refreshWallet(): Promise<Wallet | null> {
  const owner = currentOwner();
  if (inflight?.owner === owner) return inflight.done;
  const mine = ++generation;
  // Registered before the read publishes, so a listener that asks for the
  // wallet in response joins this request.
  let settle: (w: Wallet | null) => void = () => {};
  const done = new Promise<Wallet | null>((resolve) => {
    settle = resolve;
  });
  inflight = { owner, done };
  void read(owner, mine).then(settle);
  return done;
}

/** Read the wallet unless a recent copy for this owner is already here. */
export function ensureWallet(): void {
  const fresh =
    snapshot.owner === currentOwner() &&
    snapshot.status === "ready" &&
    Date.now() - snapshot.readAt < FRESH_MS;
  if (!fresh) void refreshWallet();
}
