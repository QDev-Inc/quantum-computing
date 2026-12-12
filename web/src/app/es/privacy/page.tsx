import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { languageAlternates } from "@/lib/seo";
import PrivacyPage from "../../privacy/page";

export const metadata: Metadata = {
  title: `Privacidad — ${SITE_NAME}`,
  description: `Qué almacena ${SITE_NAME} (tu correo y tu progreso de aprendizaje), dónde vive, qué nunca recopila y cómo borrarlo todo.`,
  alternates: languageAlternates("/privacy", "es"),
};

export default PrivacyPage;
