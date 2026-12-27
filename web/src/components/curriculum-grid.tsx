"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { SectionCard } from "@/components/section-card";
import { isAccountRequired } from "@/lib/auth-config";
import { loginPath } from "@/lib/login-path";
import { GlossaryCard } from "@/components/glossary-card";
import { SectionGateModal, type GateSection } from "@/components/section-gate-modal";

export interface CurriculumSection extends GateSection {
  summary: string;
}

/**
 * The welcome page's curriculum grid. The cards are plain links to the lessons.
 *
 * On a build that asks for an account (isAccountRequired) opening a module is
 * where the account gate lives: signed-in learners click straight through;
 * signed-out visitors get a per-section preview dialog with the way to sign in.
 *
 * The still-resolving "configuring" state gates too (the safe default for a
 * prospect); if the session then resolves to signed-in while the dialog is
 * open, it offers "Continue to section" rather than asking them to sign in.
 *
 * The glossary card gates here too, but routes instead of opening the
 * section-shaped preview dialog: signed-out clicks go to the sign-in page with
 * the glossary as the way back.
 */
export function CurriculumGrid({ sections }: { sections: CurriculumSection[] }) {
  const { status } = useAuth();
  const [gatedSection, setGatedSection] = useState<CurriculumSection | null>(null);

  const gate = isAccountRequired() && status !== "authenticated";

  return (
    <>
      <ul role="list" className="border-b border-(--border-hairline)">
        {sections.map((section) => (
          <li key={section.slug}>
            <SectionCard
              slug={section.slug}
              index={section.index}
              title={section.title}
              summary={section.summary}
              notebookCount={section.notebookCount}
              hasPopup={gate}
              onClick={
                gate
                  ? (e) => {
                      // Only plain primary clicks are gated — modified clicks
                      // (new tab/window) keep their native browser behavior.
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                      e.preventDefault();
                      setGatedSection(section);
                    }
                  : undefined
              }
            />
          </li>
        ))}
        <li>
          <GlossaryCard
            href={gate ? loginPath("/glossary") : undefined}
          />
        </li>
      </ul>

      {gatedSection && (
        <SectionGateModal
          section={gatedSection}
          authenticated={status === "authenticated"}
          onClose={() => setGatedSection(null)}
        />
      )}
    </>
  );
}
