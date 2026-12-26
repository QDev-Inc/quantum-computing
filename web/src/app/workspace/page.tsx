"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth, type AuthStatus } from "@/components/auth/auth-provider";
import { isAccountRequired } from "@/lib/auth-config";
import { loginPath } from "@/lib/login-path";
import { isQpuConfigured } from "@/lib/qpu-client";
import { useWorkspace } from "@/hooks/use-workspace";
import { WorkspaceBudgetProvider } from "@/components/workspace/budget-provider";
import { Masthead } from "@/components/workspace/masthead";
import { ClaimAnonProgress } from "@/components/workspace/claim-anon-progress";
import { Instrument } from "@/components/workspace/instrument";
import { Valve } from "@/components/workspace/valve";
import { Lab } from "@/components/workspace/lab";
import { CurriculumMap } from "@/components/workspace/curriculum-map";
import { Records } from "@/components/workspace/records";
import { WithinReach } from "@/components/workspace/within-reach";
import { ConsolePanel } from "@/components/workspace/console-panel";
import { useLocale } from "@/i18n";
import { QpuSubmitPanel } from "@/components/quantum/qpu-submit-panel";
import { CheckoutReturnNotice } from "@/components/pricing/checkout-return-notice";

/**
 * /workspace — THE BENCH. The instrument (what you have made durable) beside the valve
 * (the one control that moves it); below, the work you do — the lab you open, the map
 * you plan from, the records you set — and the rail of chrome that serves it: hardware,
 * objectives, settings. Two stacked grids (cockpit 8/4, work 8/4) at lg, collapsing to
 * ONE column in source order below lg — no CSS `order`, so DOM order == reading order
 * at every breakpoint. Every state carries the page's one <h1>.
 */

// The rehoused QpuSubmitPanel gets the panel card shell; its internal mini-cards are
// the one visible seam §1 names as out of scope. Present only when authed + configured.
const QPU_SHELL =
  "rounded-card border border-(--bd) bg-(--surface-1) p-5";

function Container({ children }: { children: React.ReactNode }) {
  return <div className="max-w-6xl px-5 py-10 md:px-8">{children}</div>;
}

export default function WorkspacePage() {
  const { t } = useLocale();
  const router = useRouter();
  const { status, signOut } = useAuth();
  // Only on a build that asks for an account does this page send anyone away.
  const turnedAway = isAccountRequired() && status === "unauthenticated";

  useEffect(() => {
    if (turnedAway) router.replace(loginPath("/workspace"));
  }, [turnedAway, router]);

  // Keep the h1 so the page is never heading-less, even mid-redirect.
  if (turnedAway) {
    return (
      <Container>
        <PageHeading />
        <p role="status" className="mt-4 text-sm text-caption">
          {t("workspaceUi.redirecting")}
        </p>
      </Container>
    );
  }

  if (status === "configuring") {
    return (
      <Container>
        <PageHeading />
        <SkeletonGrid />
      </Container>
    );
  }

  // Signed in or not, everyone gets THE BENCH — the cockpit is pure localStorage +
  // build-time manifest and is fully truthful without an account.
  return (
    <WorkspaceBudgetProvider>
      <Bench status={status} onSignOut={() => void signOut()} />
    </WorkspaceBudgetProvider>
  );
}

/** The bare h1 (+ nothing else) — the guaranteed heading for the redirect/loading shells.
 *  Named as the nav link that leads here, which is there unless an account is required. */
function PageHeading() {
  const { t } = useLocale();
  return (
    <h1 className="font-display text-display-lg tracking-tight text-(--ink)">
      {t(isAccountRequired() ? "workspaceUi.title" : "workspaceUi.titleLocal")}
    </h1>
  );
}

function Bench({
  status,
  onSignOut,
}: {
  status: AuthStatus;
  onSignOut: () => void;
}) {
  const model = useWorkspace();
  const authed = status === "authenticated";
  const qpuOn = authed && isQpuConfigured();

  return (
    <Container>
      {/* Stripe's success_url lands here. Without it, a learner who just paid real
          money arrived at the bench with no confirmation and no hint that the
          credits are granted asynchronously by the webhook. Renders nothing unless
          ?checkout=success is on the URL. */}
      <CheckoutReturnNotice outcome="success" />
      <Masthead local={!authed} />
      {authed && <ClaimAnonProgress />}

      {model === null ? (
        <SkeletonGrid />
      ) : (
        <div>
          {/* THE COCKPIT BAND — instrument beside valve. */}
          <div className="mt-6 grid gap-4 lg:grid-cols-12">
            <section className="min-w-0 lg:col-span-8">
              <Instrument
                mastery={model.mastery}
                masteredThisWeek={model.masteredThisWeek}
                spectrum={model.spectrum}
                sparse={model.sparse}
              />
            </section>
            <section className="min-w-0 lg:col-span-4">
              <Valve
                valve={model.valve}
                due={model.due}
                dueKinds={model.dueKinds}
                dueRetained={model.dueRetained}
              />
            </section>
          </div>

          {/* THE WORK BAND — the learning work on the left, the light chrome on the right.
              The hardware tool no longer lives in this narrow rail (see below): it was a
              1,900px tower next to a 700px column, and its editor/cost/history were cramped
              at rail width. */}
          <div className="mt-4 grid gap-4 lg:grid-cols-12">
            <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
              <Lab sections={model.sections} runnableTotal={model.runnableTotal} />
              <CurriculumMap sections={model.sections} sectionsDone={model.sectionsDone} />
              <Records records={model.records} />
            </div>
            <aside className="flex min-w-0 flex-col gap-4 lg:col-span-4">
              <WithinReach
                reachMastery={model.reachMastery}
                reachConsistency={model.reachConsistency}
                sectionsTotal={model.sectionsTotal}
              />
              {authed ? (
                <ConsolePanel onSignOut={onSignOut} />
              ) : (
                <NoAccountNote accounts={status !== "unconfigured"} />
              )}
            </aside>
          </div>

          {/* THE HARDWARE BAND — the one interactive tool on the page gets full width so it
              can breathe (info left, the editor + run history right), instead of towering in
              the rail. Env-gated: absent entirely when QPU is not configured. */}
          {qpuOn && (
            // #hardware — the playground's handoff target (/workspace#hardware).
            // scroll-mt backs up the global scroll-padding-top so intra-page jumps
            // land clear of the sticky nav.
            <div id="hardware" className="mt-4 scroll-mt-24">
              <QpuSubmitPanel className={QPU_SHELL} />
            </div>
          )}
        </div>
      )}
    </Container>
  );
}

/** The rail's one note when nobody is signed in: where the progress on this page is
 *  kept, and the way to sign in where this build has accounts. */
function NoAccountNote({ accounts }: { accounts: boolean }) {
  const { t } = useLocale();
  return (
    <div className="rounded-card border border-(--bd) bg-(--surface-1) px-5 py-4 text-sm text-caption">
      {t(accounts ? "workspaceUi.signedOut" : "workspaceUi.noAccounts")}
      {accounts && (
        <p className="mt-3">
          <Link
            href={loginPath("/workspace")}
            className="focus-ring rounded-xs font-medium text-(--text-primary) underline underline-offset-4"
          >
            {t("auth.signIn")}
          </Link>
        </p>
      )}
    </div>
  );
}

/**
 * The real grid's skeleton — same panels, same heights, so nothing pops and there is
 * zero CLS. One role="status" region announces the load; the placeholders are
 * decorative. The pulse is neutralised under prefers-reduced-motion by the global rule.
 */
function SkeletonGrid() {
  const { t } = useLocale();
  const box = (h: string) =>
    `rounded-card border border-(--bd) bg-(--surface-1) animate-pulse motion-reduce:animate-none ${h}`;
  return (
    <div role="status" aria-busy="true" className="mt-6">
      <span className="sr-only">{t("workspaceUi.loading")}</span>
      <div className="grid gap-4 lg:grid-cols-12">
        <div aria-hidden="true" className={`lg:col-span-8 ${box("h-80")}`} />
        <div aria-hidden="true" className={`lg:col-span-4 ${box("h-80")}`} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-8">
          <div aria-hidden="true" className={box("h-64")} />
          <div aria-hidden="true" className={box("h-72")} />
        </div>
        <div className="flex flex-col gap-4 lg:col-span-4">
          <div aria-hidden="true" className={box("h-56")} />
          <div aria-hidden="true" className={box("h-40")} />
        </div>
      </div>
    </div>
  );
}
