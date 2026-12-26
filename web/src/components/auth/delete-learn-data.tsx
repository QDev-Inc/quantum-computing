"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useAuth } from "./auth-provider";
import { resetLocalDeletions, wipeLocalProgress } from "@/lib/progress-merge";
import { markKeys, readingKeys } from "@/lib/browser-marks";
import { ANON_OWNER, anonBucketSize, currentOwner, ownedLocalKeys } from "@/lib/progress-owner";
import { subscribe } from "@/lib/progress-store";
import { isBillingConfigured } from "@/lib/billing-client";
import { isSyncConfigured } from "@/lib/live-features";
import { QDEV_CLOSE_ACCOUNT_URL } from "@/lib/qdev-account";
import { isReviewPrefsConfigured, deleteReminderPrefs } from "@/lib/review-prefs-client";
import { useLocale } from "@/i18n";
import { CLOSE_ACCOUNT_LINK_ID, DELETE_DATA_BUTTON_ID, DELETE_SIGNED_OUT_BOX_ID } from "@/lib/account-ids";

const CONFIRM_WORD = "delete";

/**
 * Deletes what Learn holds about a member's learning: server progress first,
 * then the reminder preference, then this device's copy. If a server step fails
 * the flow stops, keeps the local copy and says exactly what happened.
 *
 * Progress made here while signed out belongs to nobody yet, and on a shared
 * computer it may be another person's, so it goes only if the member ticks the
 * box for it. The reading marks have no owner either, but they are what this
 * browser shows of the member's reading, so they always go.
 *
 * The account belongs to QDEV, so closing it happens on quantumdev.io, and this
 * panel says so and links there. The sync-client is imported dynamically (its
 * aws-amplify contract); the prefs client lazy-loads amplify internally.
 */
export function DeleteLearnData({ className = "" }: { className?: string }) {
  const { t } = useLocale();
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alsoSignedOut, setAlsoSignedOut] = useState(false);
  const signedOutItems = useSyncExternalStore(subscribe, anonBucketSize, () => 0);

  // Opening swaps the focused trigger for a whole new <section> (and closing
  // swaps it back), so without help keyboard focus falls to <body> and screen
  // readers never hear that the confirmation UI appeared. Move focus to the
  // section heading on open and back to the re-mounted trigger on close.
  // Comparing the prior value skips the initial mount — and StrictMode's mount
  // double-invoke — so first render never steals focus.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const prevOpenRef = useRef(open);
  useEffect(() => {
    if (prevOpenRef.current === open) return;
    prevOpenRef.current = open;
    if (open) {
      headingRef.current?.focus({ preventScroll: true });
    } else {
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  const syncConfigured = isSyncConfigured();
  const prefsConfigured = isReviewPrefsConfigured();
  const billing = isBillingConfigured();
  const confirmed = typed.trim() === CONFIRM_WORD;

  // The shared qc:* wipe, plus the marks and the account binding that live
  // outside the prefix (sync-client's SYNC_META_KEY — named literally here because this
  // component must not statically import sync-client's aws-amplify graph).
  // Session tombstones go with the wipe: they record what THIS device's copy
  // deleted, and that copy no longer exists — and wiping the meta also erases
  // boundSub, so sync's own mismatch branch (the only other reset) could
  // never fire for the next account signing in without a reload. Stale
  // tombstones would silently suppress that account's first-sync apply.
  const clearLocal = () => {
    wipeLocalProgress([
      "qc-sync:meta",
      ...readingKeys(),
      ...markKeys(currentOwner()),
      ...(alsoSignedOut ? [...ownedLocalKeys(ANON_OWNER), ...markKeys(ANON_OWNER)] : []),
    ]);
    resetLocalDeletions();
  };

  const stop = (key: string) => {
    setError(t(key));
    setBusy(false);
  };

  const handleDelete = async () => {
    setBusy(true);
    setError(null);

    // 1. Server progress (the sync snapshot).
    if (syncConfigured) {
      try {
        const { deleteProgress } = await import("@/lib/sync-client");
        await deleteProgress();
      } catch {
        return stop("deleteAccount.progressFailed");
      }
    }

    // 2. Email reminder preference.
    if (prefsConfigured) {
      try {
        await deleteReminderPrefs();
      } catch {
        return stop(syncConfigured ? "deleteAccount.prefsFailedAfter" : "deleteAccount.prefsFailed");
      }
    }

    // 3. This device's copy, then sign out: a session left open would start a
    // new synced copy at the next check. Signing out loads the home page.
    clearLocal();
    await signOut();
  };

  const closeAccount = (
    <p className="mt-3 text-xs leading-relaxed text-caption">
      {t("deleteAccount.closeIntro")}{" "}
      <a
        id={CLOSE_ACCOUNT_LINK_ID}
        href={QDEV_CLOSE_ACCOUNT_URL}
        className="focus-ring rounded-xs text-(--text-primary) underline underline-offset-4"
      >
        {t("deleteAccount.closeLink")}
      </a>
      .{billing && ` ${t("deleteAccount.closeEndsPlan")}`}
    </p>
  );

  if (!open) {
    return (
      <div className={className}>
        <button
          ref={triggerRef}
          type="button"
          id={DELETE_DATA_BUTTON_ID}
          onClick={() => setOpen(true)}
          className="inline-flex items-center rounded-control border border-danger/40 px-4 py-2 text-sm font-medium text-danger-dark interactive focus-ring"
        >
          {t("deleteAccount.title")}
        </button>
        <p className="mt-2 text-xs text-caption">
          {t("deleteAccount.blurb")}
        </p>
        {closeAccount}
      </div>
    );
  }

  return (
    <section
      aria-label={t("deleteAccount.title")}
      className={`rounded-card border border-danger/40 bg-(--surface-1) p-6 ${className}`}
    >
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="text-sm font-medium text-(--ink) outline-none"
      >
        {t("deleteAccount.title")}
      </h2>
      <p className="mt-2 text-sm text-(--mut)">
        {t("deleteAccount.intro")}
      </p>
      <ul className="mt-2 list-disc pl-5 text-sm text-(--mut) space-y-1">
        {syncConfigured && <li>{t("deleteAccount.itemProgress")}</li>}
        {prefsConfigured && <li>{t("deleteAccount.itemPrefs")}</li>}
        <li>{t("deleteAccount.itemLocal")}</li>
      </ul>
      <p className="mt-3 text-sm text-(--mut)">
        {t(billing ? "deleteAccount.keepsBilling" : "deleteAccount.keeps")}{" "}
        {t("deleteAccount.noUndo")}
      </p>
      {signedOutItems > 0 && (
        <label htmlFor={DELETE_SIGNED_OUT_BOX_ID} className="mt-3 flex items-start gap-3 text-sm text-(--mut)">
          <input
            id={DELETE_SIGNED_OUT_BOX_ID}
            type="checkbox"
            checked={alsoSignedOut}
            onChange={(e) => setAlsoSignedOut(e.target.checked)}
            disabled={busy}
            className="mt-0.5 h-4 w-4 shrink-0 accent-(--accent) focus-ring"
          />
          <span>{t("deleteAccount.alsoSignedOut", { count: signedOutItems }, signedOutItems)}</span>
        </label>
      )}
      {closeAccount}

      <label htmlFor="delete-confirm" className="mt-4 block text-sm text-(--mut)">
        {t("deleteAccount.confirmLabel")}{" "}
        <span className="font-mono font-medium">{CONFIRM_WORD}</span>
      </label>
      <input
        id="delete-confirm"
        type="text"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        disabled={busy}
        autoComplete="off"
        spellCheck={false}
        className="mt-2 w-full max-w-xs rounded-control border border-(--bd) bg-transparent px-3 py-2 text-sm text-(--ink) focus-ring disabled:opacity-60"
      />

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger-dark">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void handleDelete()}
          disabled={!confirmed || busy}
          className="inline-flex items-center rounded-control border border-danger-dark bg-danger-dark px-4 py-2 text-sm font-medium text-(--text-on-accent) interactive focus-ring disabled:opacity-50"
        >
          {busy ? t("deleteAccount.deleting") : t("deleteAccount.submit")}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setTyped("");
            setAlsoSignedOut(false);
            setError(null);
          }}
          disabled={busy}
          className="inline-flex items-center rounded-control border border-(--bd) px-4 py-2 text-sm font-medium text-(--mut) interactive focus-ring disabled:opacity-60"
        >
          {t("common.cancel")}
        </button>
      </div>
    </section>
  );
}
