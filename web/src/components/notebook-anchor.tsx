"use client";

import type { AnchorHTMLAttributes } from "react";
import { openNotebookForViewport } from "@/lib/notebook-launch";
import { labIntentHandlers } from "@/lib/lab-prefetch";
import { NotebookLanguageBadge } from "./notebook-language-badge";

/**
 * A lesson's inline link to one of its notebooks (see rehype-notebook-links).
 * The markdown renderer is a Server Component and cannot attach a click
 * handler or read the reader's language, so the link renders through this
 * small client island. It does two things:
 *
 * - a notebook that runs in the browser (`run`) may need to switch to the
 *   single-document app on a phone, at click time;
 * - the notebooks are written in English, and these links come before the
 *   cards in reading order, so a reader in another language gets the same
 *   mark here as on a card.
 */
export function NotebookAnchor({
  run = true,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { run?: boolean }) {
  return (
    <a
      {...props}
      onClick={run ? openNotebookForViewport : undefined}
      {...(run ? labIntentHandlers : undefined)}
    >
      {children}
      <NotebookLanguageBadge className="ml-1.5 align-middle" />
    </a>
  );
}
