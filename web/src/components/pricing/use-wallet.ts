"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { isBillingConfigured, type Wallet } from "@/lib/billing-client";
import { currentOwner } from "@/lib/progress-owner";
import {
  clearWallet,
  ensureWallet,
  refreshWallet,
  serverWalletSnapshot,
  subscribeWallet,
  walletSnapshot,
} from "@/lib/wallet-store";

/**
 * - "unconfigured": this build has no billing backend.
 * - "loading": sign-in is still resolving, or the wallet has been asked for.
 * - "signed-out": nobody is signed in, so there is no wallet to read.
 * - "ready": `wallet` is set.
 * - "error": someone is signed in and their wallet did not come back. They may
 *   be paying for a plan, so a caller must not treat this as a free account.
 */
export type WalletStatus = "unconfigured" | "loading" | "signed-out" | "ready" | "error";

export interface WalletState {
  status: WalletStatus;
  wallet: Wallet | null;
  /** Read it again. Resolves with null, and asks nothing, when signed out. */
  refetch: () => Promise<Wallet | null>;
}

/**
 * The signed-in member's wallet, from the one shared copy (lib/wallet-store).
 *
 * The read waits for sign-in to be ready. The code that restores a session
 * loads after the page, so a read on mount had no token, failed, and was never
 * tried again: a subscriber who opened /pricing directly saw "Get Plus" and no
 * way to cancel.
 */
export function useWallet(): WalletState {
  const configured = isBillingConfigured();
  const { status: auth } = useAuth();
  const owner = currentOwner();
  const snap = useSyncExternalStore(subscribeWallet, walletSnapshot, serverWalletSnapshot);

  useEffect(() => {
    if (!configured) return;
    if (auth === "authenticated") ensureWallet();
    else if (auth === "unauthenticated") clearWallet();
    // `owner` because one account can replace another without a sign-out between.
  }, [configured, auth, owner]);

  const refetch = useCallback(
    async () => (configured && auth === "authenticated" ? refreshWallet() : null),
    [configured, auth],
  );

  if (!configured) return { status: "unconfigured", wallet: null, refetch };
  if (auth === "configuring") return { status: "loading", wallet: null, refetch };
  if (auth !== "authenticated") return { status: "signed-out", wallet: null, refetch };
  // Another account's copy is not this member's wallet.
  if (snap.owner !== owner || snap.status === "idle") {
    return { status: "loading", wallet: null, refetch };
  }
  return { status: snap.status, wallet: snap.wallet, refetch };
}
