import type { Metadata } from "next";
import { SITE_NAME, OG_IMAGE } from "@/lib/site";
import { OG_LOCALE, languageAlternates } from "@/lib/seo";
import { homePage } from "@/components/welcome/home-page";

// The Spanish home page, at /es. The body is the same component as the English
// one: everything under /es renders in Spanish because LocaleProvider takes the
// language from the URL (i18n/routes.ts). Only the metadata is written here.
const HOME_TITLE = SITE_NAME;
// A translation of the English description in app/page.tsx; keep the two saying
// the same things.
const HOME_DESCRIPTION =
  "Aprende computación cuántica desde los primeros principios con Amazon Braket: un currículo práctico y gratuito, un simulador cuántico que se ejecuta en tu navegador y un playground de circuitos en vivo.";

export const metadata: Metadata = {
  description: HOME_DESCRIPTION,
  alternates: languageAlternates("/", "es"),
  // Next.js REPLACES a page-level openGraph object (no deep-merge), so the
  // layout's siteName and structured image are spread back in, as on the
  // English home page.
  openGraph: {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    url: "/es",
    type: "website",
    siteName: SITE_NAME,
    images: [OG_IMAGE],
    locale: OG_LOCALE.es,
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: [OG_IMAGE.url],
  },
};

export default async function EsHomePage() {
  return homePage("es");
}
