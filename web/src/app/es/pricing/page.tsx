import type { Metadata } from "next";
import { OG_LOCALE, languageAlternates } from "@/lib/seo";
import { isTutorMetered } from "@/lib/live-features";
import PricingPage from "../../pricing/page";

const PAGE_TITLE = "Precios";
// A translation of PAGE_DESCRIPTION in app/pricing/page.tsx, held to the same
// bar (read the note there): no promise of a sponsored allowance, metering in the
// future tense until this build has a metered tutor, and nothing about how the published rate relates to what a
// run costs to serve. The wording follows pricingUi in locales/es.ts, and the
// pricing page's copy-honesty test reads this export as well.
const PAGE_DESCRIPTION = isTutorMetered()
  ? "Todo el currículo cuántico y el simulador son gratuitos. Los créditos pagan las preguntas al tutor de IA, y un crédito es un centavo."
  : "Todo el currículo cuántico y el simulador son gratuitos. Una billetera de créditos anclada al dólar medirá la tutoría de IA y el hardware cuántico real.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: languageAlternates("/pricing", "es"),
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: "/es/pricing",
    type: "website",
    locale: OG_LOCALE.es,
  },
  twitter: { card: "summary", title: PAGE_TITLE, description: PAGE_DESCRIPTION },
};

export default PricingPage;
