/**
 * What the lab's first start costs, and a head start on it.
 *
 * The lab runs Python in the browser, so its first start downloads Python.
 * A learner should know that before the click, and the time they spend resting
 * on the link before pressing it can go to the download.
 */

/**
 * Megabytes the first start transfers, from opening a notebook to its first
 * results: about 165 files, compressed as the site serves them. The same in
 * the full lab and in the single-document app, and for every notebook, since
 * each one loads the course's shared library and with it numpy and matplotlib.
 * e2e/lab-pyodide.e2e.ts measures it against the built lab and fails if this
 * figure is out of date.
 */
export const LAB_FIRST_START_MB = 25;

/**
 * The Python runtime itself, about a quarter of the total. The lab asks for
 * these only once its own page and the kernel's script have loaded. What this
 * saves is about the time between resting on the link and pressing it: measured
 * on a 20 Mbps link, some 3 s of 23 after a 2 s rest, and nothing on a quick
 * click. So the libraries, three quarters of the total, are left to the lab.
 */
export const LAB_RUNTIME_FILES = [
  "/lab/static/pyodide/pyodide.js",
  "/lab/static/pyodide/pyodide.asm.js",
  "/lab/static/pyodide/pyodide.asm.wasm",
  "/lab/static/pyodide/python_stdlib.zip",
  "/lab/static/pyodide/pyodide-lock.json",
] as const;

/** How long the mouse or the focus rests on the link before it counts as intent. */
export const INTENT_MS = 150;

type Connection = { saveData?: boolean; effectiveType?: string };

/** Whether this reader's connection should be left alone until they click. */
function metered(): boolean {
  const c = (navigator as Navigator & { connection?: Connection }).connection;
  return c?.saveData === true || /(^|-)2g$/.test(c?.effectiveType ?? "");
}

let asked = false;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Ask the browser for the runtime, once per page, at its lowest priority. */
function prefetchLabRuntime(): void {
  cancel();
  if (asked || metered()) return;
  asked = true;
  for (const href of LAB_RUNTIME_FILES) {
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = href;
    document.head.appendChild(link);
  }
}

function consider(): void {
  if (!asked && timer === null) timer = setTimeout(prefetchLabRuntime, INTENT_MS);
}

function cancel(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

type Pointer = Pick<PointerEvent, "pointerType" | "button">;

/**
 * Spread on a link that opens a notebook in the lab. Pointer MOVEMENT over the
 * link, not pointerenter: scrolling a page under a resting mouse fires
 * pointerenter on whatever arrives beneath it, and a scroll is not intent.
 *
 * Only a mouse counts. A finger or a pen that lands on the link and moves may
 * be starting a scroll, and the browser says which only after both events have
 * fired. A tap needs no head start: it opens the lab at once.
 */
export const labIntentHandlers = {
  onPointerMove: (e: Pointer) => {
    if (e.pointerType === "mouse") consider();
  },
  onPointerLeave: cancel,
  onFocus: consider,
  onBlur: cancel,
  onPointerDown: (e: Pointer) => {
    if (e.pointerType === "mouse" && e.button === 0) prefetchLabRuntime();
  },
} as const;
