"use client";

import { isModifiedClick, TransitionLink } from "@/components/transition-link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type MouseEvent } from "react";
import { LessonMenuIcon, useLessonMenuOpen } from "@/components/lesson-menu-button";
import { getSections, type Section } from "@/lib/sections";
import { useSectionComplete, useCompletedCount } from "@/hooks/use-progress";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { useChapterProgress } from "@/hooks/use-chapter-progress";
import { useAnyChecksShown, useSectionChecks } from "@/hooks/use-check-progress";
import { showsChecks } from "@/lib/check-progress";
import { DRAWER_INERT_REGION_IDS, LESSON_MENU_BUTTON_ID, LESSON_MENU_ID } from "@/lib/layout-regions";
import { setLessonMenuOpen } from "@/lib/lesson-menu";
import { useLocale, sectionTitle } from "@/i18n";

function CheckBadge() {
  return (
    <svg
      className="h-3.5 w-3.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

function SidebarItem({
  section,
  isActive,
  onNavigate,
}: {
  section: Section;
  isActive: boolean;
  onNavigate: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const { t } = useLocale();
  const complete = useSectionComplete(section.slug);
  const title = sectionTitle(t, section.slug, section.title);
  const chapters = useChapterProgress(section.slug);
  const partway = !complete && chapters !== null && chapters.read > 0;
  // Reading marks a section complete. What was answered is a separate count,
  // shown once the section has been started in either way.
  const checks = useSectionChecks(section.slug);
  const showChecks = checks !== null && showsChecks(checks, complete || partway);

  return (
    <TransitionLink
      href={`/learn/${section.slug}`}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm transition-all duration-150 focus-ring ${
        isActive
          ? "bg-(--surface-accent-subtle) text-(--text-primary) font-medium"
          : "text-(--mut) hover:bg-(--field) hover:text-(--ink)"
      }`}
    >
      <span
        className={`shrink-0 w-6 h-6 rounded-md text-[10px] font-bold flex items-center justify-center transition-all duration-300 ${
          complete
            ? "bg-accent text-(--text-on-accent)"
            : isActive
              ? "bg-(--surface-accent-subtle) text-(--text-primary)"
              : "bg-(--field) text-caption"
        }`}
      >
        {complete ? <CheckBadge /> : String(section.index).padStart(2, "0")}
      </span>
      {/* The whole title, wrapped, not one line cut short: "Prerequisites:
          From Zero to…" and "Production Hybrid Quantum-Cl…" lost the words
          that tell two rows apart. The longest title here runs to three lines. */}
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block">{title}</span>
        {showChecks && (
          <span data-section-checks className="mt-1 block">
            <span aria-hidden="true" className="mono-label tabular-nums">
              {t("sidebar.checks", checks)}
            </span>
            <span className="sr-only">{t("sidebar.checksSr", checks)}</span>
          </span>
        )}
      </span>
      {complete && <span className="sr-only">{t("sidebar.completed")}</span>}
      {partway && (
        <span
          className="mono-label shrink-0 tabular-nums"
          aria-label={t("sidebar.chaptersRead", { read: chapters.read, total: chapters.total })}
        >
          {chapters.read}/{chapters.total}
        </span>
      )}
    </TransitionLink>
  );
}

/** Tailwind's lg, where the sidebar is always on screen and is no longer a drawer. */
const WIDE_QUERY = "(min-width: 64rem)";

export function Sidebar() {
  const pathname = usePathname();
  const sections = getSections();
  const { t } = useLocale();
  // Opened by the button docked in the site header's bar (lesson-menu-button).
  const open = useLessonMenuOpen();
  const asideRef = useRef<HTMLElement>(null);
  // Set when the reader closes the drawer without choosing a lesson: focus
  // then goes back to the button that opened it.
  const returnFocus = useRef(false);
  // The trap container wraps BOTH the X button and the drawer, so the visible
  // close affordance sits inside the Tab cycle (X → drawer links → back to X)
  // instead of stranded outside the trap.
  const wrapRef = useRef<HTMLDivElement>(null);
  const trapFocus = useFocusTrap(wrapRef);

  const total = sections.length;
  const completed = useCompletedCount(sections.map((s) => s.slug));
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  // The two words in a row's count are explained once, in plain sight, as
  // soon as a row shows one: a tooltip is out of reach on a phone.
  const checksLegend = useAnyChecksShown(sections.map((s) => s.slug));

  const close = () => {
    returnFocus.current = true;
    setLessonMenuOpen(false);
  };

  // Leaving the lesson pages with the drawer open must not leave it open for
  // the next lesson.
  useEffect(() => () => setLessonMenuOpen(false), []);

  // While the mobile drawer is open, behave like a modal dialog: move focus into
  // it, trap Tab within it, mark the rest of the page inert (so AT and pointer/Tab
  // can't reach the background — making the aria-modal claim truthful), lock body
  // scroll, close on Escape, and return focus to the menu button on close.
  useEffect(() => {
    if (!open) return;
    // Accepted because the open drawer is visible from its first frame (see
    // the transition classes below): focus on a hidden element is refused.
    asideRef.current?.focus();

    // Every interactive region outside the drawer — header, lesson body,
    // footer, tutor pill — goes inert. The ids are shared constants
    // (lib/layout-regions.ts) imported by their owners, so a rename breaks
    // loudly instead of silently voiding this protection.
    const regions = DRAWER_INERT_REGION_IDS.map((id) =>
      document.getElementById(id)
    );
    for (const region of regions) region?.setAttribute("inert", "");

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
        return;
      }
      trapFocus(e);
    };
    document.addEventListener("keydown", onKey);

    // At lg the drawer becomes the sidebar and its close button is gone, so a
    // screen that grows past it (a tablet turned on its side) closes the menu
    // instead of leaving the page inert with no way out.
    const wide = typeof window.matchMedia === "function" ? window.matchMedia(WIDE_QUERY) : null;
    const onWide = () => {
      if (wide?.matches) setLessonMenuOpen(false);
    };
    wide?.addEventListener("change", onWide);

    return () => {
      document.removeEventListener("keydown", onKey);
      wide?.removeEventListener("change", onWide);
      for (const region of regions) region?.removeAttribute("inert");
      document.body.style.overflow = prevOverflow;
      // After the header is live again: focus is refused inside inert content.
      if (returnFocus.current) document.getElementById(LESSON_MENU_BUTTON_ID)?.focus();
      returnFocus.current = false;
    };
    // trapFocus is a stable useCallback (keyed on the ref), so it never
    // re-triggers this open/close effect.
  }, [open, trapFocus]);

  return (
    // The wrapper is the focus-trap container (see wrapRef above). Every child
    // is position:fixed, so the div itself takes no space in the page flow.
    <div ref={wrapRef}>
      {/* The drawer's own close button, drawn exactly where the menu button
          sits in the header's bar: the header is inert while the drawer is
          open, and this lies above the scrim. */}
      {open && (
        <button
          type="button"
          onClick={close}
          aria-label={t("sidebar.closeMenu")}
          className="fixed top-1.5 left-2 z-[70] inline-flex size-11 items-center justify-center rounded-md bg-(--bg-canvas) text-(--text-primary) interactive focus-ring md:left-5 lg:hidden"
        >
          <LessonMenuIcon open />
        </button>
      )}

      {/* Overlay — stacked above every non-drawer fixed element (site header
          and tutor pill are z-50) so nothing interactive floats on the scrim
          while the drawer claims aria-modal. */}
      {open && (
        <div
          className="lg:hidden fixed inset-0 z-[60] bg-(--bg-overlay)"
          onClick={close}
        />
      )}

      {/* Sidebar. Below lg the closed state pairs the slide-out transform with
          visibility:hidden. Only the closed state transitions visibility, so it
          flips to hidden at the END of the slide-out; the open state leaves it
          out, because a transition would keep the drawer hidden for its first
          frame and the browser would refuse it focus. That removes the seven off-screen
          links from the tab order and the accessibility tree while closed;
          lg+ (always-visible sidebar) is untouched. Height prefers the dynamic
          viewport (100dvh) so the drawer tail clears iOS Safari's toolbar,
          with the 100vh calc as the natural fallback. */}
      <aside
        ref={asideRef}
        id={LESSON_MENU_ID}
        tabIndex={-1}
        role={open ? "dialog" : undefined}
        aria-modal={open || undefined}
        aria-label={open ? t("sidebar.drawerLabel") : undefined}
        className={`fixed top-(--site-nav-h) left-0 w-72 h-[calc(100vh-var(--site-nav-h))] supports-[height:100dvh]:h-[calc(100dvh-var(--site-nav-h))] overflow-y-auto border-r border-(--bd) bg-(--bg-canvas) p-6 outline-none motion-reduce:transition-none lg:translate-x-0 ${
          open
            ? "z-[60] translate-x-0 transition-transform max-lg:visible"
            : "z-40 -translate-x-full transition-[transform,visibility] max-lg:invisible"
        }`}
      >
        <p className="eyebrow mb-3">
          {t("sidebar.learningPath")}
        </p>

        {/* Overall progress */}
        <div className="mb-5 rounded-control border border-(--bd) bg-(--field) p-3">
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-xs font-medium text-caption">
              {t("sidebar.ofComplete", { completed, total })}
            </span>
            <span className="font-mono text-sm font-medium text-accent-dark tabular-nums">
              {pct}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={completed}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-label={t("sidebar.progressLabel")}
            className="h-0.5 w-full overflow-hidden bg-(--track)"
          >
            <div
              // The shared magnitude recipe: the bronze→gold ramp, glow included.
              className="h-full bar-fill transition-[width] duration-300 ease-out motion-reduce:transition-none"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <nav aria-label={t("sidebar.navLabel")} className="space-y-0.5">
          {sections.map((section) => (
            <SidebarItem
              key={section.slug}
              section={section}
              isActive={pathname === `/learn/${section.slug}`}
              onNavigate={(e) => {
                // A modified/aux click opens the lesson in a NEW tab — nothing
                // navigated here, so the drawer stays put. Same predicate as
                // TransitionLink's own browser-owned-click guard, so the two
                // can never drift.
                if (isModifiedClick(e)) return;
                setLessonMenuOpen(false);
              }}
            />
          ))}
        </nav>
        {checksLegend && (
          <p data-checks-help className="mt-5 border-t border-(--border-hairline) pt-4 text-xs leading-relaxed text-caption">
            {t("sidebar.checksHelp")}
          </p>
        )}
      </aside>
    </div>
  );
}
