import type { MouseEvent } from "react";
import { SINGLE_DOCUMENT_QUERY, notebookAppHref } from "./manifest";

/**
 * Whether this viewport should open a notebook in the single-document Notebook
 * app rather than the full lab. Read at click time, so a learner who rotates a
 * tablet or widens a window gets the app that fits the screen they have now.
 */
export function prefersSingleDocument(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(SINGLE_DOCUMENT_QUERY).matches
    : false;
}

/**
 * onClick for every link that opens a notebook. The markup always carries the
 * lab URL (the right answer on a desktop, and what a crawler or a copied link
 * sees); on a phone the handler points the anchor at the Notebook app just
 * before the browser follows it. Changing `href` inside the click handler is
 * enough: the browser reads the attribute after the handlers run, so
 * target="_blank", keyboard activation and the rel attributes all still apply.
 */
export function openNotebookForViewport(event: MouseEvent<HTMLAnchorElement>): void {
  const anchor = event.currentTarget;
  const href = anchor.getAttribute("href");
  if (!href) return;
  const next = notebookAppHref(href, prefersSingleDocument());
  if (next !== href) anchor.setAttribute("href", next);
}
