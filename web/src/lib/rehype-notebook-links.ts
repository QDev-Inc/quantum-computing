import type { Element, ElementContent, Root } from "hast";
import { isNotebookRunnable, notebookLinkHref, notebookPathFilename, notebookTitle } from "./manifest";

/**
 * Turns a lesson's mention of one of its notebooks into a link to it.
 *
 * Every guide's Hands-On chapter lists its notebooks as inline code,
 * `notebooks/03-qft.ipynb`, so the text reads on GitHub. On the site that was
 * a list of things a learner could read about and not open: the clickable
 * cards sat below every chapter, and across the lessons the text linked to a
 * notebook zero times. This step wraps each such code span (and only one that
 * names a notebook this section really ships) in a link with the href the
 * notebook's card uses, so the list itself launches the notebook.
 *
 * A guide may also link a notebook by its relative path,
 * `[Linear Equations](notebooks/01-linear-equations.ipynb)`, which opens the
 * file on GitHub; here that link is pointed at the same place as the card.
 *
 * The anchor carries `data-notebook-link`; the renderer maps it to a client
 * component that picks the lab or the single-document app at click time.
 * Code inside a fenced block (`pre > code`) is never touched.
 */
export function rehypeNotebookLinks(options: { dirName?: string } = {}) {
  const { dirName } = options;
  return (tree: Root) => {
    if (!dirName) return;
    const walk = (parent: Root | Element) => {
      parent.children.forEach((child, i) => {
        if (child.type !== "element") return;
        if (child.tagName === "pre") return;
        if (child.tagName === "a") {
          retarget(child, dirName);
          return;
        }
        if (child.tagName === "code") {
          const link = linkFor(child, dirName);
          if (link) parent.children[i] = link;
          return;
        }
        walk(child);
      });
    };
    walk(tree);
  };
}

/** Where a notebook link goes, or null when the path is not one of this section's notebooks. */
function target(path: string, dirName: string) {
  const filename = notebookPathFilename(path, dirName);
  if (!filename || notebookTitle(dirName, filename) === undefined) return null;
  const runnable = isNotebookRunnable(dirName, filename);
  return {
    href: notebookLinkHref(dirName, filename, runnable),
    dataNotebookLink: runnable ? "run" : "github",
  };
}

/** A guide's own markdown link to a notebook file, pointed where the card points. */
function retarget(anchor: Element, dirName: string) {
  const href = anchor.properties?.href;
  if (typeof href !== "string") return;
  const to = target(href, dirName);
  if (!to) return;
  anchor.properties = { ...anchor.properties, ...to, target: "_blank", rel: ["noopener", "noreferrer"] };
}

function linkFor(code: Element, dirName: string): Element | null {
  const [only] = code.children;
  if (code.children.length !== 1 || only.type !== "text") return null;
  const to = target(only.value, dirName);
  if (!to) return null;
  return {
    type: "element",
    tagName: "a",
    properties: { href: to.href, target: "_blank", rel: ["noopener", "noreferrer"], dataNotebookLink: to.dataNotebookLink },
    children: [code as ElementContent],
  };
}
