// Single import point for the generated content manifest
// (web/src/lib/content-manifest.json), the curriculum's source of truth.
//
// The manifest is produced by `scripts/validate_runnable.py --write-manifest`
// from the repo's GUIDE.md headings, real notebook counts, and the qcsim
// contract scan. Both sections.ts and content.ts derive from it so the catalog
// can never drift, and the "Run in browser" gate matches exactly what CI
// validated (a notebook is runnable iff it is marked AND clears the contract).

import manifest from "./content-manifest.json";

export interface ManifestNotebook {
  filename: string;
  /** The notebook's own H1, read at manifest generation. */
  title: string;
  runnable: boolean;
  /** How many exercises it asks for, counted from its `# Exercise N:` cells. */
  exercises: number;
  /** About how long it takes, estimated from its content, to the nearest five minutes. */
  minutes: number;
  /** The heading (English GUIDE.md) of the lesson chapter it practises. */
  chapter: string;
}

export interface ManifestSection {
  slug: string;
  dirName: string;
  title: string;
  index: number;
  notebookCount: number;
  notebooks: ManifestNotebook[];
}

export function getManifestSections(): ManifestSection[] {
  return manifest.sections;
}

export function getManifestSection(slug: string): ManifestSection | undefined {
  return manifest.sections.find((s) => s.slug === slug);
}

/** The qcsim wheel filename the in-browser lab installs (e.g. for graders). */
export function getWheelName(): string {
  return manifest.wheel;
}

/** Canonical GitHub repo URL for "View on GitHub" links. */
export function getRepoUrl(): string {
  return manifest.repoUrl;
}

/**
 * The JupyterLite lab landing route (web/public/lab/lab/index.html).
 *
 * This module is where the manifest-derived link helpers live (getRepoUrl,
 * isNotebookRunnable), so the lab route and the notebook label rule live here
 * too — ONE definition each. They used to exist twice: workspace.ts held a copy
 * whose docstring claimed NotebookLink was the source, while NotebookLink
 * re-derived both inline and imported neither, so changing the lab URL shape
 * meant finding both sites.
 */
export const LAB_INDEX_HREF = "/lab/lab/index.html";

/**
 * JupyterLite's single-document Notebook app (web/public/lab/notebooks/), the
 * same build as the lab with no file browser or side panels around the page.
 *
 * On a phone the full lab gives its file browser about 250 of 390px and wraps
 * the notebook one letter per line. The Notebook app gives the notebook the
 * whole width. Desktop keeps the lab, because learners use its file browser to
 * move between notebooks, so the choice is made at click time from the
 * viewport (see notebook-launch.ts), never at build.
 */
export const NOTEBOOK_APP_HREF = "/lab/notebooks/index.html";

/** Below Tailwind's md breakpoint (768px) a notebook opens in the Notebook app. */
export const SINGLE_DOCUMENT_QUERY = "(max-width: 767.98px)";

/**
 * The same notebook link, pointed at the lab or at the single-document app.
 * Only a link into one of the two apps changes; anything else (a GitHub URL)
 * comes back as it was, so a handler can call this on any anchor.
 */
export function notebookAppHref(href: string, singleDocument: boolean): string {
  const [from, to] = singleDocument
    ? [LAB_INDEX_HREF, NOTEBOOK_APP_HREF]
    : [NOTEBOOK_APP_HREF, LAB_INDEX_HREF];
  return href.startsWith(`${from}?`) || href === from ? to + href.slice(from.length) : href;
}

/**
 * Humanise a notebook filename into its zero-padded index and display label:
 * "03-multi-qubit-gates.ipynb" -> { index: "03", label: "multi qubit gates" },
 * "03b-complex-numbers.ipynb" -> { index: "03b", label: "complex numbers" }.
 *
 * The extension is stripped with an ANCHORED pattern. NotebookLink's old inline
 * copy used `.replace(".ipynb", "")`, which removes the first occurrence
 * anywhere in the name — harmless for today's filenames, wrong for any future
 * one that repeats the token.
 */
export function humanizeNotebook(filename: string): { index: string; label: string } {
  const stem = filename.replace(/\.ipynb$/, "");
  // A letter may follow the digits ("03b-complex-numbers"): a notebook added
  // between two existing ones takes a suffix, so no shipped notebook is renamed
  // and no learner's saved copy is orphaned.
  const index = stem.match(/^(\d+[a-z]?)-/)?.[1] ?? "";
  const label = stem.replace(/^\d+[a-z]?-/, "").replace(/-/g, " ");
  return { index, label };
}

/** A notebook's manifest entry, or undefined for an unknown notebook. */
export function manifestNotebook(dirName: string, filename: string): ManifestNotebook | undefined {
  return manifest.sections.find((s) => s.dirName === dirName)?.notebooks.find((n) => n.filename === filename);
}

/** The notebook's own H1 from the manifest, or undefined for an unknown notebook. */
export function notebookTitle(dirName: string, filename: string): string | undefined {
  return manifestNotebook(dirName, filename)?.title;
}

/**
 * The relative path a lesson's prose names a notebook by: `notebooks/01-qft.ipynb`,
 * optionally led by `./` or the section's own directory. Returns the filename,
 * or null when the text is not a notebook path. Lesson guides list their
 * notebooks this way, as code, and the renderer turns each one into a link.
 */
const NOTEBOOK_PATH = /^(?:\.\/)?(?:([A-Za-z0-9-]+)\/)?notebooks\/(\d+[a-z]?-[A-Za-z0-9-]+\.ipynb)$/;
export function notebookPathFilename(text: string, dirName: string): string | null {
  const match = NOTEBOOK_PATH.exec(text.trim());
  if (!match) return null;
  if (match[1] && match[1] !== dirName) return null;
  return match[2];
}

/** Deep link that opens one notebook in the in-browser lab. */
export function notebookHref(dirName: string, filename: string): string {
  return `${LAB_INDEX_HREF}?path=${encodeURIComponent(`${dirName}/notebooks/${filename}`)}`;
}

/**
 * Where a link to a notebook goes: the lab for one that runs in the browser,
 * its page on GitHub for one that does not. The lesson's notebook card and the
 * lesson's own mention of the notebook both use this, so the two agree.
 * NEXT_PUBLIC_GITHUB_REPO (inlined at build) can point a fork or preview at
 * its own repository.
 */
export function notebookLinkHref(dirName: string, filename: string, browserRunnable: boolean): string {
  if (browserRunnable) return notebookHref(dirName, filename);
  const repoUrl = process.env.NEXT_PUBLIC_GITHUB_REPO || getRepoUrl();
  return `${repoUrl}/blob/main/${dirName}/notebooks/${filename}`;
}

/**
 * Whether a notebook ships a green "Run in browser" action. True iff the
 * notebook is present in the manifest with runnable=true — i.e. it is marked
 * browser-runnable AND passed the static qcsim contract scan.
 */
export function isNotebookRunnable(dirName: string, filename: string): boolean {
  const section = manifest.sections.find((s) => s.dirName === dirName);
  if (!section) return false;
  const nb = section.notebooks.find((n) => n.filename === filename);
  return nb?.runnable ?? false;
}
