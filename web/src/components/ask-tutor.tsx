"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { LocaleLink } from "@/components/locale-link";
import { MAX_QUESTION_CHARS, TRIAL_QUESTIONS } from "@/lib/tutor";
import {
  TutorRefusal,
  askTutor,
  readTutorAccount,
  type TutorAccount,
  type TutorCode,
  type TutorReceipt,
} from "@/lib/tutor-client";
import { isBillingConfigured } from "@/lib/billing-client";
import { isTutorMetered } from "@/lib/live-features";
import { formatCreditNumber, typicalTutorCredits } from "@/lib/pricing";
import { refreshWallet, walletSnapshot } from "@/lib/wallet-store";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { DRAWER_INERT_REGION_IDS, TUTOR_TRIGGER_ID } from "@/lib/layout-regions";
import { getSectionBySlug } from "@/lib/sections";
import { localeCode, sectionTitle, useLocale } from "@/i18n";

/**
 * "Ask the margin": a Socratic lesson tutor. A fixed affordance (and Cmd/Ctrl-K)
 * opens a panel that streams a Claude answer grounded in the CURRENT lesson.
 * lib/tutor-client.ts speaks to the function in lambda/tutor/.
 *
 * It renders nothing unless this build has a metered tutor (lib/live-features.ts)
 * and the reader is inside a /learn/<slug> lesson.
 *
 * Who may ask, with which models, and what an answer cost are the server's to
 * say. The panel asks for the first two every time it opens and shows the third
 * after every answer; it works out nothing itself.
 */

// Everything the open panel marks inert, reusing the drawer's shared list (the
// ids are owned by their elements in lib/layout-regions.ts) so aria-modal="true"
// is truthful: without it the claim HIDES a background that is still scrollable,
// clickable and text-selectable. The tutor's own trigger is excluded — close()
// hands focus back to it, and an inert element cannot take focus.
const TUTOR_INERT_REGION_IDS = DRAWER_INERT_REGION_IDS.filter((id) => id !== TUTOR_TRIGGER_ID);

const MAC_SHORTCUT = "⌘K";

/**
 * The chord label for THIS platform. The handler accepts metaKey OR ctrlKey, so
 * Ctrl-K genuinely works off macOS and hardcoding ⌘K there advertised something
 * untrue about the machine the page is running on.
 *
 * Read through useSyncExternalStore below rather than during render: the value
 * differs between the prerendered static export and the browser, and that store
 * is React's sanctioned way to serve one snapshot to hydration and the other
 * immediately after — no mismatch, and no setState in an effect.
 */
function platformShortcut(): string {
  if (typeof navigator === "undefined") return MAC_SHORTCUT;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform ?? nav.platform ?? "";
  return /mac|iphone|ipad|ipod/i.test(platform) ? MAC_SHORTCUT : "Ctrl K";
}

/** The platform cannot change during a session, so there is nothing to subscribe to. */
const subscribeNever = () => () => {};
const serverShortcut = () => MAC_SHORTCUT;

/**
 * What the reader can do about a refusal. A code that is not here has nothing to
 * do but read the sentence.
 */
const WAY_FORWARD: Partial<Record<TutorCode, "sign-in" | "pricing">> = {
  sign_in: "sign-in",
  not_in_plan: "pricing",
  not_enough_credits: "pricing",
  spending_paused: "pricing",
  trial_used: "pricing",
  trial_day_limit: "pricing",
  trial_off: "pricing",
  trial_paused: "pricing",
};

/** Why this member cannot ask anything now, or null when they can. */
function blockedBy(account: TutorAccount): TutorCode | null {
  if (account.access === "paused") return "spending_paused";
  if (account.access === "none") return "trial_used";
  if (account.access === "trial_off") return "trial_off";
  if (account.access !== "trial" && account.credits <= 0) return "not_enough_credits";
  return null;
}

function lessonSlug(pathname: string | null): string | null {
  if (!pathname) return null;
  const m = /^\/learn\/([^/]+)/.exec(pathname);
  return m ? m[1] : null;
}

export function AskTutor() {
  const { t, locale } = useLocale();
  const enabled = isTutorMetered();
  const pathname = usePathname();
  const slug = lessonSlug(pathname);
  const { status: auth } = useAuth();
  const signedIn = auth === "authenticated";

  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  // The question the answer on screen belongs to.
  const [asked, setAsked] = useState("");
  const [answer, setAnswer] = useState("");
  const [model, setModel] = useState<string>("");
  const [receipt, setReceipt] = useState<TutorReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState<{ code: TutorCode; needed?: number } | null>(null);
  // What the server says this member may do. null until it has answered.
  const [account, setAccount] = useState<TutorAccount | null>(null);
  const [accountError, setAccountError] = useState<TutorCode | null>(null);
  // Discrete state transitions for screen readers — see the status node below.
  const [srStatus, setSrStatus] = useState("");
  const shortcut = useSyncExternalStore(subscribeNever, platformShortcut, serverShortcut);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const accountRequest = useRef<AbortController | null>(null);
  // Mirrors `open` for the Cmd-K handler, which needs the current value but must
  // not branch inside a setState updater (React treats updaters as pure and
  // double-invokes them under StrictMode).
  const openRef = useRef(false);
  // Set by Stop, read by the stream that is still running.
  const stoppedRef = useRef(false);
  const trapFocus = useFocusTrap(dialogRef);

  const active = enabled && slug !== null;

  // Close the panel and hand focus back to the trigger, as aria-modal requires.
  // The ONE definition of closing: the button, Escape, the scrim and Cmd-K all
  // call it. An answer in progress goes on in the background and is here when the
  // panel opens again: it is being paid for either way.
  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  /** Ask the server what this member may do. The latest call wins. */
  const loadAccount = useCallback(async () => {
    accountRequest.current?.abort();
    const request = new AbortController();
    accountRequest.current = request;
    setAccountError(null);
    try {
      const next = await readTutorAccount(request.signal);
      if (request.signal.aborted) return;
      setAccount(next);
      // Keep the chosen model only while the member still has it.
      setModel((chosen) =>
        next.models.some((m) => m.id === chosen) ? chosen : next.defaultModel ?? "",
      );
    } catch (e) {
      if (request.signal.aborted) return;
      setAccount(null);
      setAccountError(e instanceof TutorRefusal ? e.code : "failed");
    }
  }, []);

  // Every time the panel opens: credits may have been bought or spent elsewhere.
  useEffect(() => {
    if (!open || !active || !signedIn) return;
    // The request sets state only once the server has answered.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAccount();
    return () => accountRequest.current?.abort();
  }, [open, active, signedIn, loadAccount]);

  // Cmd/Ctrl-K toggles the panel.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (openRef.current) close();
        else setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, close]);

  const blocked = account && blockedBy(account);
  const canAsk = signedIn && account !== null && blocked === null;
  // The panel always holds focus: the question once there is one to type, the
  // dialog until then, and again when the last free question takes the form away.
  useEffect(() => {
    openRef.current = open;
    if (!open) return;
    const at = document.activeElement;
    if (at === null || at === document.body || at === dialogRef.current || !dialogRef.current?.contains(at)) {
      (inputRef.current ?? dialogRef.current)?.focus();
    }
  }, [open, canAsk]);

  // The modal contract, matching sidebar.tsx and section-gate-modal.tsx: mark the
  // background inert, lock body scroll, and handle Escape + Tab on DOCUMENT. The
  // listener cannot live on the dialog div: clicking Ask disables the submit
  // button under the pointer, browsers blur a control that becomes disabled, and
  // focus lands on <body> — which is an ANCESTOR of the dialog, so a React
  // onKeyDown prop would never see the event and Escape/Tab would silently die
  // for the whole streaming window. (The submit now uses aria-disabled for the
  // same reason, so it also keeps its place in the trap's focusable list.)
  useEffect(() => {
    if (!open) return;
    const regions = TUTOR_INERT_REGION_IDS.map((id) => document.getElementById(id));
    for (const region of regions) region?.setAttribute("inert", "");

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      trapFocus(e);
    };
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
      for (const region of regions) region?.removeAttribute("inert");
      document.body.style.overflow = prevOverflow;
    };
    // trapFocus is a stable useCallback (keyed on the ref) and close has no deps,
    // so neither re-triggers this open/close effect.
  }, [open, close, trapFocus]);

  // Abort an in-flight stream when the lesson changes OR the panel is torn down.
  // The same goes for signing out. Keying the cleanup on `slug` is what makes the abort-on-navigation promise
  // real: this component is mounted in the ROOT layout, so an effect with an
  // empty dep array only ever fires when the layout itself unmounts — never on a
  // route change, despite the comment that used to claim otherwise.
  useEffect(() => () => abortRef.current?.abort(), [slug, signedIn]);

  // Reset the transcript when the lesson or the member changes, adjusting state during render
  // (React's documented pattern for derived resets) so the stale answer is never
  // painted under the new lesson's name. `slug` and the "Grounded in" line
  // re-label instantly on navigation while answer/question/error did not, leaving
  // the previous lesson's text under the new lesson's title — a false provenance
  // claim, which is the one thing the grounding architecture exists to prevent.
  const context = `${slug}|${signedIn}`;
  const [groundedIn, setGroundedIn] = useState(context);
  if (context !== groundedIn) {
    setGroundedIn(context);
    setAnswer("");
    setAsked("");
    setReceipt(null);
    setError(null);
    setBusy(false);
    setStopped(false);
    setQuestion("");
    setSrStatus("");
    if (!signedIn) {
      setAccount(null);
      setAccountError(null);
    }
  }

  // Hooks above always run; the feature is inert without an endpoint or lesson.
  if (!enabled || !slug) return null;

  const section = getSectionBySlug(slug);
  const lessonTitle = section
    ? sectionTitle(t, slug, section.title)
    : slug;
  // Signed out, the notice below says all there is to say.
  const signedInOrChecking = signedIn || auth === "configuring";
  const submitBlocked = busy || !question.trim();
  const credits = (n: number) =>
    t("tutor.credits", { n: formatCreditNumber(n, localeCode(locale)) }, n);

  /** The balance or the free questions left, from the server's last word on it. */
  const standing =
    account === null || ["none", "trial_off", "paused"].includes(account.access)
      ? null
      : account.access === "trial"
        ? t("tutor.trialLeft", { n: account.trialLeft ?? 0 }, account.trialLeft ?? 0)
        : t("tutor.balance", { credits: credits(account.credits) });

  /** Take an answered question out of the box, so a second Enter does not pay for
   *  it again. What the member has typed since stays. */
  const clearQuestion = (q: string) => setQuestion((now) => (now.trim() === q ? "" : now));

  const ask = async () => {
    const q = question.trim();
    if (!q || busy || !canAsk) return;

    // An answer stopped earlier may still be finishing. This one replaces it.
    abortRef.current?.abort();
    stoppedRef.current = false;
    const request = new AbortController();
    abortRef.current = request;
    const current = () => abortRef.current === request && !request.signal.aborted;

    setBusy(true);
    setStopped(false);
    setError(null);
    setAnswer("");
    setAsked(q);
    setReceipt(null);
    setSrStatus(t("tutor.thinking"));
    try {
      const paid = await askTutor({ slug, question: q, model: model || undefined }, request.signal, (text) => {
        if (current() && !stoppedRef.current) setAnswer(text);
      });
      if (!current()) return;
      setReceipt(paid);
      clearQuestion(q);
      setAccount((was) =>
        was && {
          ...was,
          credits: paid.balance ?? was.credits,
          trialLeft: paid.trialLeft ?? was.trialLeft,
          access: was.access === "trial" && paid.trialLeft === 0 ? "none" : was.access,
        },
      );
      setSrStatus(`${t("tutor.answerReady")} ${costOf(paid)}`);
    } catch (e) {
      if (!current()) return;
      const { code, needed } = e instanceof TutorRefusal ? e : new TutorRefusal("failed");
      setError({ code, needed });
      setSrStatus("");
      // The plan, the balance or the trial is not what this panel thought.
      if (code !== "sign_in") void loadAccount();
    } finally {
      if (current()) {
        setBusy(false);
        abortRef.current = null;
        // Another part of the site may be showing the balance.
        if (isBillingConfigured() && walletSnapshot().wallet) void refreshWallet();
      }
    }
  };

  // Hides the rest of the answer and keeps listening for what it cost. The server
  // finishes the answer whether or not anyone is reading, so closing the
  // connection would save nothing and lose the figure.
  const stop = () => {
    stoppedRef.current = true;
    setStopped(true);
    setBusy(false);
    clearQuestion(asked);
    setSrStatus(t("tutor.stopped"));
    inputRef.current?.focus();
  };

  const costOf = (r: TutorReceipt) =>
    r.trialLeft !== undefined
      ? t("tutor.costTrial")
      : r.credits > 0
        ? credits(r.credits)
        : t("tutor.costNothing");

  /** One refusal: what happened, and the link that leads on from it. */
  const notice = (code: TutorCode, extra?: { retry?: boolean; needed?: number }) => {
    const way = WAY_FORWARD[code];
    return (
      <div
        id="ask-tutor-notice"
        data-code={code}
        role="alert"
        className="rounded-md border border-dashed border-(--border-strong) px-4 py-3 text-sm text-(--text-primary)"
      >
        <p>
          {extra?.needed
            ? t("tutor.creditsNeeded", { credits: credits(extra.needed) })
            : t(`tutor.refusal.${code}`, {
                n: TRIAL_QUESTIONS,
                owed: credits(account?.creditsOwed ?? 0),
              })}
        </p>
        {(way || extra?.retry) && (
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            {way === "sign-in" && (
              <Link
                href={`/login?next=${encodeURIComponent(`/learn/${slug}`)}`}
                className="font-medium underline underline-offset-4 focus-ring rounded"
              >
                {t("tutor.signIn")}
              </Link>
            )}
            {way === "pricing" && (
              <LocaleLink href="/pricing" className="font-medium underline underline-offset-4 focus-ring rounded">
                {t("tutor.seePricing")}
              </LocaleLink>
            )}
            {extra?.retry && (
              <button
                type="button"
                onClick={() => void loadAccount()}
                className="font-medium underline underline-offset-4 focus-ring rounded"
              >
                {t("tutor.checkAgain")}
              </button>
            )}
          </p>
        )}
      </div>
    );
  };

  return (
    <>
      <button
        ref={triggerRef}
        // Shared-constant id: the mobile drawer marks this pill inert while it
        // is open (see lib/layout-regions.ts and sidebar.tsx).
        id={TUTOR_TRIGGER_ID}
        type="button"
        aria-label={t("tutor.ariaAsk")}
        onClick={() => setOpen(true)}
        // The one fixed control in the bottom-right corner: the lesson menu's
        // button is docked in the site header's bar.
        className="fixed bottom-4 right-4 lg:bottom-5 lg:right-5 z-50 inline-flex items-center gap-2 rounded-md glass px-4 py-2.5 text-sm font-medium text-(--mut) interactive focus-ring hover:text-accent"
      >
        {t("tutor.ask")}
        {/* The chord is only pressable where a keyboard is: below lg the pill is
            deliberately repositioned for touch, where advertising a shortcut is
            noise that costs width. */}
        <kbd className="hidden lg:inline-flex rounded bg-(--field) border border-(--bd) px-1.5 py-0.5 font-mono text-[10px] text-caption">
          {shortcut}
        </kbd>
      </button>

      {open && (
        <>
          {/* Scrim — the pointer half of the aria-modal claim (the inert marking
              above is the AT half), and the dismissal affordance the panel used
              to lack entirely on touch, where the close button was the only way
              out. Matches section-gate-modal's treatment. */}
          <div
            className="animate-backdrop-fade fixed inset-0 z-50 bg-abyss/70"
            aria-hidden="true"
            onMouseDown={close}
          />

          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("tutor.ariaDialog")}
            tabIndex={-1}
            // Height prefers the dynamic viewport so the composer at the bottom
            // clears iOS Safari's toolbar, with h-screen as the natural fallback
            // — the same progressive-enhancement pair the sidebar drawer uses.
            // `inset-y-0` resolved against the LARGE viewport, hiding the
            // textarea and the Ask button (the whole feature on mobile) behind
            // the toolbar until the learner scrolled the page to retract it.
            className="fixed top-0 right-0 h-screen supports-[height:100dvh]:h-dvh z-[60] flex w-full max-w-[28rem] flex-col border-l border-(--bd) bg-(--glass) outline-none"
          >
            <div className="flex items-start justify-between gap-3 border-b border-(--bd) px-5 py-4">
              <div className="min-w-0">
                <p className="font-display text-lg text-(--ink)">{t("tutor.title")}</p>
                {/* The CANONICAL section title from the content manifest — the
                    byte-identical string the Lambda puts in the system prompt as
                    'The lesson is titled "…"'. A slug-derived label was a third,
                    hand-rolled derivation that matched neither the prompt nor the
                    page heading ("Quantum Ml", "Prereqs"). Real titles run long,
                    so the line clamps rather than pushing the header open. */}
                <p className="mt-0.5 line-clamp-2 text-xs text-caption">
                  {t("tutor.groundedIn")}{" "}
                  <span className="text-accent-dark">{lessonTitle}</span>
                </p>
                {standing && (
                  <p id="ask-tutor-balance" className="mt-1 font-mono text-xs text-(--text-primary) tabular-nums">
                    {standing}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label={t("tutor.ariaClose")}
                onClick={close}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control p-1.5 text-caption hover:text-(--mut) interactive focus-ring"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {/* Deliberately NOT a live region. aria-live + aria-busy on the
                  streaming answer prescribed opposite behaviours: AT that honours
                  aria-busy defers the whole stream (total silence, including the
                  "Thinking…" cue) and flushes once at the end, while AT that
                  ignores it re-announces the ENTIRE accumulated answer on every
                  chunk, because setAnswer replaces this <p>'s only text node.
                  Long streamed prose is read with the virtual cursor; the sr-only
                  status node below carries the two state transitions instead.

                  Plain-text sink by design: buildSystemPrompt forbids Markdown
                  and LaTeX in the reply, so the model returns plain prose. Adding
                  a Markdown renderer here without relaxing that rule would render
                  nothing it does not already render correctly. */}
              {asked && (
                <p className="mb-3 text-sm text-caption">
                  <span className="sr-only">{t("tutor.youAsked")} </span>
                  {asked}
                </p>
              )}
              {answer ? (
                <p
                  id="ask-tutor-answer"
                  className="whitespace-pre-wrap text-[0.95rem] leading-relaxed text-(--ink)"
                >
                  {answer}
                </p>
              ) : (
                !(error || blocked || accountError || stopped) && signedInOrChecking && (
                  <p className="text-sm text-caption">
                    {busy
                      ? t("tutor.thinking")
                      : auth === "configuring" || (signedIn && !account)
                        ? t("tutor.checking")
                        : t("tutor.emptyHint")}
                  </p>
                )
              )}
              {stopped && <p className="mt-3 text-sm text-(--text-primary)">{t("tutor.stopped")}</p>}
              {receipt?.cutShort && !stopped && (
                <p
                  id="ask-tutor-cut-short"
                  className="mt-3 border-l border-dashed border-(--border-strong) pl-3 text-sm text-(--text-primary)"
                >
                  {t("tutor.cutShort")}
                </p>
              )}
              {receipt && (
                <p id="ask-tutor-cost" className="mt-3 font-mono text-xs text-caption tabular-nums">
                  {receipt.label} · {costOf(receipt)}
                </p>
              )}
              {/* Two announcements per question — "Thinking", then "Answer ready"
                  — instead of either silence or dozens of full-answer repeats. */}
              <p role="status" className="sr-only">
                {srStatus}
              </p>
              <div className="mt-4 space-y-3 empty:hidden">
                {/* One notice at a time: what went wrong with the last question,
                    unless something now stands in the way of any question. */}
                {!signedIn && auth !== "configuring"
                  ? notice("sign_in")
                  : accountError
                    ? notice(accountError, { retry: accountError !== "sign_in" })
                    : blocked && !busy
                      ? notice(blocked, { retry: true })
                      : error && notice(error.code, { needed: error.needed })}
              </div>
            </div>

            {canAsk && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void ask();
              }}
              className="border-t border-(--bd) px-5 py-4"
            >
              {/* Every model with its usual price before the question, not after.
                  The names come from the server, so nothing here can be refused
                  as not in the plan. */}
              <div className="mb-2 flex items-center gap-2 text-xs text-caption">
                {account.models.length > 1 ? (
                  <>
                    <label htmlFor="ask-tutor-model" className="shrink-0">
                      {t("tutor.modelLabel")}
                    </label>
                    <select
                      id="ask-tutor-model"
                      value={model}
                      onChange={(e) => setModel(e.target.value)}
                      className="min-w-0 flex-1 rounded-control border border-(--bd) bg-(--field) px-2 py-1.5 text-xs text-(--ink) focus-ring"
                    >
                      {account.models.map((m) => {
                        const n = typicalTutorCredits(m.label);
                        return (
                          <option key={m.id} value={m.id}>
                            {n === undefined
                              ? m.label
                              : t("tutor.modelOption", { model: m.label, credits: credits(n) })}
                          </option>
                        );
                      })}
                    </select>
                  </>
                ) : (
                  <p>{account.models[0]?.label}</p>
                )}
              </div>
              <label htmlFor="ask-tutor-input" className="sr-only">
                {t("tutor.questionLabel")}
              </label>
              <textarea
                id="ask-tutor-input"
                ref={inputRef}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void ask();
                  }
                }}
                rows={3}
                // The SAME cap the handler enforces (single-sourced from
                // tutor-core.mjs), which refuses anything longer.
                maxLength={MAX_QUESTION_CHARS}
                placeholder={t("tutor.placeholder")}
                className="w-full resize-y rounded-control border border-(--bd) bg-(--field) px-3 py-2.5 text-sm text-(--ink) focus-ring"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                {/* A rows={3}, resize-y textarea reads as multi-line, but bare
                    Enter submits — so the escape hatch has to be stated. */}
                <p className="text-xs text-caption">{t("tutor.enterHint")}</p>
                {busy ? (
                  // The same key as the submit button below, so pressing Ask does
                  // not take the focused control away.
                  <button
                    key="submit"
                    id="ask-tutor-stop"
                    type="button"
                    onClick={(e) => {
                      // By the time the browser acts on this click the button is
                      // the submit button again.
                      e.preventDefault();
                      stop();
                    }}
                    className="inline-flex shrink-0 items-center rounded-control border border-(--border-strong) px-3.5 py-1.5 text-sm font-medium text-(--ink) interactive focus-ring"
                  >
                    {t("tutor.stop")}
                  </button>
                ) : (
                  <button
                    key="submit"
                    id="ask-tutor-submit"
                    type="submit"
                    // aria-disabled, not disabled: a hard `disabled` flipping on
                    // submit blurs the button under the pointer, evicting focus to
                    // <body> and dropping it out of the focus trap's list for the
                    // whole request. ask() already returns early when blocked.
                    aria-disabled={submitBlocked}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-control surface-accent px-3.5 py-1.5 text-sm font-medium interactive focus-ring aria-disabled:opacity-60"
                  >
                    {t("tutor.ask")}
                  </button>
                )}
              </div>
            </form>
            )}
          </div>
        </>
      )}
    </>
  );
}
