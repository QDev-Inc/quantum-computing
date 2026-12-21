import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { languageAlternates } from "@/lib/seo";
import PrivacyPage from "../../privacy/page";

export const metadata: Metadata = {
  title: `Privacidad — ${SITE_NAME}`,
  description: `Sin una cuenta, tu progreso vive solo en tu navegador: nada te identifica y nada sale de tu dispositivo salvo las solicitudes que cargan el sitio. Qué almacena ${SITE_NAME} si creas una, qué nunca recopila y cómo borrarlo.`,
  alternates: languageAlternates("/privacy", "es"),
};

export default PrivacyPage;
