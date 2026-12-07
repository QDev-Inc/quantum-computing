"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { useLocale } from "@/i18n";

const emptySubscribe = () => () => {};

/* The design system's ghost icon button (28px, 4px radius) with Lucide's sun
   and moon at stroke 1.5, as on quantumdev.io. The accessible name states the
   switch it performs. The button draws at 28px; an invisible 8px margin
   around it brings the pointer target to 44px. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const { t } = useLocale();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  if (!mounted) return <div className="h-7 w-7 shrink-0" />;

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-(--text-secondary) hover:bg-(--surface-accent-subtle) hover:text-(--text-primary) active:bg-(--surface-accent-muted) after:absolute after:-inset-2 after:content-[''] interactive focus-ring"
      aria-label={isDark ? t("theme.switchToLight") : t("theme.switchToDark")}
    >
      <svg
        className="h-3.5 w-3.5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        data-icon={isDark ? "sun" : "moon"}
      >
        {isDark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2" />
            <path d="M12 20v2" />
            <path d="m4.93 4.93 1.41 1.41" />
            <path d="m17.66 17.66 1.41 1.41" />
            <path d="M2 12h2" />
            <path d="M20 12h2" />
            <path d="m6.34 17.66-1.41 1.41" />
            <path d="m19.07 4.93-1.41 1.41" />
          </>
        ) : (
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        )}
      </svg>
    </button>
  );
}
