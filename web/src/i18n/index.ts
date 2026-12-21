export type { Locale, TFunction, TranslateValues } from "./types";
export { LOCALES, DEFAULT_LOCALE, LOCALE_STORAGE_KEY, LOCALE_EVENT } from "./types";
export { LocaleProvider, useLocale } from "./context";
export { translate, translateEn, flattenKeys, getDict, lookup } from "./translate";
export { rich } from "./rich";
export { localeCode } from "./locale-code";
export { pluralCategory } from "./pluralize";
export { readStoredLocale, writeStoredLocale, hasStoredLocale, isLocale } from "./storage";
export {
  ES_PREFIX,
  pathLocale,
  stripLocale,
  hasSpanishTwin,
  localizePath,
  STATIC_TWIN_PATHS,
} from "./routes";
export { sectionTitle, sectionShort, sectionPitch } from "./section-title";
