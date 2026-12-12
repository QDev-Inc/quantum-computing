import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";
import { languageAlternates } from "@/lib/seo";
import ChangelogPage from "../../changelog/page";

// Public and indexable, like /changelog (see the note there).
export const metadata: Metadata = {
  title: `Registro de cambios — ${SITE_NAME}`,
  description: `Qué hay de nuevo, qué mejoró y qué se corrigió en ${SITE_NAME}: cada cambio que un estudiante puede ver, del más reciente al más antiguo.`,
  alternates: languageAlternates("/changelog", "es"),
};

export default ChangelogPage;
