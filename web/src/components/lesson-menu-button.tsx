"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { isAccountRequired } from "@/lib/auth-config";
import { LESSON_MENU_BUTTON_ID, LESSON_MENU_ID } from "@/lib/layout-regions";
import { lessonMenuOpen, setLessonMenuOpen, subscribeLessonMenu } from "@/lib/lesson-menu";
import { getSectionBySlug } from "@/lib/sections";
import { useLocale } from "@/i18n";

/** The drawer's open state, for the button here and the drawer in sidebar.tsx. */
export function useLessonMenuOpen(): boolean {
  return useSyncExternalStore(subscribeLessonMenu, lessonMenuOpen, () => false);
}

/** Lucide's menu and X, at the size and stroke both buttons draw them. */
export function LessonMenuIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
    >
      <path d={open ? "M6 18 18 6M6 6l12 12" : "M4 6h16M4 12h16M4 18h16"} />
    </svg>
  );
}

/**
 * Opens the list of lessons on a screen too narrow for the sidebar. It is
 * docked at the left of the 56px bar, which stays pinned, so it covers no
 * text; it used to float over the lesson's bottom-right corner. Rendered by
 * the nav on a lesson page only, and only where the lesson itself is shown
 * (not on the sign-up wall's waiting screen).
 */
export function LessonMenuButton() {
  const pathname = usePathname();
  const { status } = useAuth();
  const { t } = useLocale();
  const open = useLessonMenuOpen();

  // A plain static server serves the page as /learn/<slug>.html.
  const slug = /^\/learn\/([^/]+?)(?:\.html|\/)?$/.exec(pathname ?? "")?.[1];
  if (!slug || !getSectionBySlug(slug)) return null;
  // Behind the wall the lesson is not on the page yet, so there is no menu to open.
  if (isAccountRequired() && status !== "authenticated") return null;

  return (
    <button
      type="button"
      id={LESSON_MENU_BUTTON_ID}
      aria-label={t("sidebar.openMenu")}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={LESSON_MENU_ID}
      onClick={() => setLessonMenuOpen(true)}
      // -ml-3 hangs the 20px icon from the page edge; the target is 44px.
      className="-mr-3 -ml-3 inline-flex size-11 shrink-0 items-center justify-center rounded-md text-(--text-secondary) hover:bg-(--surface-accent-subtle) hover:text-(--text-primary) interactive focus-ring lg:hidden"
    >
      <LessonMenuIcon open={false} />
    </button>
  );
}
