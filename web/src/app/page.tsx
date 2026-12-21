import type { Metadata } from "next";
import { SITE_NAME, OG_IMAGE } from "@/lib/site";
import { languageAlternates } from "@/lib/seo";
import { homePage } from "@/components/welcome/home-page";

const HOME_TITLE = SITE_NAME;
const HOME_DESCRIPTION =
  "Learn quantum computing from first principles with Amazon Braket: a free, hands-on curriculum, a quantum simulator that runs in your browser, and a live circuit playground.";

export const metadata: Metadata = {
  description: HOME_DESCRIPTION,
  // The Spanish home page is /es (app/es/page.tsx); the pair name each other.
  alternates: languageAlternates("/", "en"),
  // Next.js REPLACES a page-level openGraph object (no deep-merge), so the
  // layout's siteName and structured image are spread back in from lib/site —
  // the most-shared URL on the site must not be the one route that drops
  // og:site_name and og:image:width/height/alt.
  openGraph: {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    url: "/",
    type: "website",
    siteName: SITE_NAME,
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: [OG_IMAGE.url],
  },
};

export default async function HomePage() {
  return homePage("en");
}
