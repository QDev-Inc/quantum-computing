import type { Locale } from "./types";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, LOCALES } from "./types";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Read the stored preference; default English. Safe under SSR / private mode. */
export function readStoredLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    const raw = localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(raw) ? raw : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

/** Whether the learner has ever chosen a language in this browser. */
export function hasStoredLocale(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return isLocale(localStorage.getItem(LOCALE_STORAGE_KEY));
  } catch {
    return false;
  }
}

export function writeStoredLocale(locale: Locale): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    /* private mode — preference is session-only */
  }
}
