"use client";

import type { AnchorHTMLAttributes } from "react";
import { openNotebookForViewport } from "@/lib/notebook-launch";

/**
 * A lesson's inline link to one of its notebooks (see rehype-notebook-links).
 * The markdown renderer is a Server Component and cannot attach a click
 * handler, so the link that may need to switch to the single-document app on
 * a phone renders through this small client island.
 */
export function NotebookAnchor(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...props} onClick={openNotebookForViewport} />;
}
