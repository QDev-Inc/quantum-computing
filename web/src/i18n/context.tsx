"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import type { Locale, TFunction, TranslateValues } from "./types";
import { DEFAULT_LOCALE, LOCALE_EVENT, LOCALE_STORAGE_KEY } from "./types";
import { translate } from "./translate";
import { isLocale, readStoredLocale, writeStoredLocale } from "./storage";
import { pathLocale } from "./routes";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: TFunction;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function subscribeLocale(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === LOCALE_STORAGE_KEY || e.key === null) onStoreChange();
  };
  const onLocal = () => onStoreChange();
  window.addEventListener("storage", onStorage);
  window.addEventListener(LOCALE_EVENT, onLocal);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(LOCALE_EVENT, onLocal);
  };
}

function getClientLocale(): Locale {
  return readStoredLocale();
}

function getServerLocale(): Locale {
  return DEFAULT_LOCALE;
}

/**
 * The language the tree renders in, a bound t(), and the setter behind the
 * language selector.
 *
 * Two sources, in this order:
 *
 * 1. The URL. A page under /es is Spanish for everyone, at build and in the
 *    browser, whatever this browser has saved. That is what lets the static
 *    export prerender Spanish HTML a search engine can read.
 * 2. The saved preference (qc:locale, which syncs with progress), on every
 *    other page. It is read via useSyncExternalStore (not useEffect+setState)
 *    so those pages prerender in English and the client hydrates from storage
 *    without cascading-render lint failures.
 *
 * setLocale only records the choice. Moving a page to its twin in the other
 * language is LocaleRouteSync's job, so this provider needs no router and
 * renders in a test without one.
 */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const stored = useSyncExternalStore(
    subscribeLocale,
    getClientLocale,
    getServerLocale,
  );
  const locale = pathLocale(usePathname()) ?? stored;

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    if (!isLocale(next)) return;
    writeStoredLocale(next);
    window.dispatchEvent(new Event(LOCALE_EVENT));
  }, []);

  const t: TFunction = useCallback(
    (key: string, values?: TranslateValues, count?: number) =>
      translate(locale, key, values, count),
    [locale],
  );

  const value = useMemo(
    () => ({ locale, setLocale, t }),
    [locale, setLocale, t],
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

/**
 * What a tree with no provider gets: English only. One object for the life of
 * the module, so `t` is as stable here as it is under the provider. A fresh
 * function on every render made any memo keyed on `t` recompute each time.
 */
const NO_PROVIDER: LocaleContextValue = {
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  t: (key, values, count) => translate(DEFAULT_LOCALE, key, values, count),
};

export function useLocale(): LocaleContextValue {
  // Safe fallback for tests that render without the provider.
  return useContext(LocaleContext) ?? NO_PROVIDER;
}
