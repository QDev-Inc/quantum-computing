// What the lesson page can learn from the notebooks a learner has saved in the
// lab, without the lab's help and without a backend.
//
// The lab (JupyterLite, served from /lab/ on this origin) keeps a learner's
// saved notebooks in IndexedDB. Two things are read from a saved copy:
//
//   1. `metadata.ql.version`, the stamp prepare_notebooks.py writes into every
//      notebook the lab serves. /lab/ql-notebooks.json lists the stamp each
//      notebook carries today. A saved copy with a different stamp, or none,
//      was made from an earlier course version, and it hides the current one
//      from the learner for as long as it exists.
//   2. The `[check] Exercise N: correct.` lines lib/grading.py printed under
//      the notebook's check cells.
//
// READ-ONLY, always. Nothing here writes to the lab's storage: not a record,
// not a store, not the database itself (see openLabDatabase).
//
// The storage format is the lab's, not ours, so it is pinned twice: by
// __tests__/lib/lab-saves.test.ts against a record captured from the real lab,
// and by e2e/lab-results.e2e.ts, which saves a notebook in the real lab and
// reads it back through this module.

/** localforage's database for a lab served at /lab/ (JupyterLite's contents drive). */
export const LAB_DB_NAME = "JupyterLite Storage - /lab/";
/** The object store that holds saved files, keyed by path. */
export const LAB_FILES_STORE = "files";
/** Written by build.sh beside the lab (prepare_notebooks.py --index). */
export const LAB_INDEX_URL = "/lab/ql-notebooks.json";
/** The index shape this module understands (prepare_notebooks.INDEX_FORMAT). */
export const LAB_INDEX_FORMAT = 1;

/** A check cell's first line, with the exercise number. */
const CHECK_HEADER = /^\s*# Check Exercise (\d+)\b/;
/**
 * The line lib/grading.py prints when every assert of a check holds.
 * tests/test_lab_notebook_staging.py holds this pattern to what `check` prints.
 */
const PASS_LINE = /^\[check\] Exercise (\d+): correct\.\s*$/m;

export interface LabIndexEntry {
  /** The stamp the served notebook carries. */
  version: string;
  /** How many exercises it has, numbered 1 to `exercises`. */
  exercises: number;
}

/** Path in the lab ("01-foundations/notebooks/01-first-circuit.ipynb") to its entry. */
export type LabIndex = Record<string, LabIndexEntry>;

export interface NotebookStatus {
  /** How many exercises the notebook has. */
  exercises: number;
  /**
   * `none`: nothing saved, so the lab serves the course's notebook.
   * `older`: a saved copy from an earlier course version (or one with no stamp).
   * `current`: a saved copy of the version the lab serves today.
   */
  copy: "none" | "older" | "current";
  /** For each exercise in order, whether its check passed. All false unless `current`. */
  passed: boolean[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** nbformat allows a string or a list of strings wherever it holds text. */
function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.filter((v) => typeof v === "string").join("");
  return "";
}

/** The index from /lab/ql-notebooks.json, or null when it is not one this module can read. */
export function parseLabIndex(json: unknown): LabIndex | null {
  if (!isRecord(json) || json.format !== LAB_INDEX_FORMAT || !isRecord(json.notebooks)) return null;
  const index: LabIndex = {};
  for (const [path, entry] of Object.entries(json.notebooks)) {
    if (
      !isRecord(entry) ||
      typeof entry.version !== "string" ||
      entry.version === "" ||
      typeof entry.exercises !== "number" ||
      !Number.isInteger(entry.exercises) ||
      entry.exercises < 0
    ) {
      return null;
    }
    index[path] = { version: entry.version, exercises: entry.exercises };
  }
  return index;
}

/** The notebook JSON inside one record of the lab's `files` store, or null. */
function notebookContent(record: unknown): Record<string, unknown> | null {
  if (!isRecord(record) || record.type !== "notebook") return null;
  let content: unknown = record.content;
  if (typeof content === "string") {
    // The lab stores a notebook as an object ("format": "json"). A string is
    // tolerated in case a later version stores the serialized form.
    try {
      content = JSON.parse(content);
    } catch {
      return null;
    }
  }
  return isRecord(content) && Array.isArray(content.cells) ? content : null;
}

/** `metadata.ql.version` of a saved copy, or null when it has none. */
export function savedVersion(record: unknown): string | null {
  const metadata = notebookContent(record)?.metadata;
  const ql = isRecord(metadata) ? metadata.ql : null;
  return isRecord(ql) && typeof ql.version === "string" && ql.version !== "" ? ql.version : null;
}

/**
 * The exercises whose check passed in a saved copy, by number.
 *
 * Only a check cell counts, and only for its own exercise: the cell must open
 * with "# Check Exercise N" and its saved stdout must hold the pass line for
 * that same N. A print of the pass line from any other cell is ignored.
 */
export function passedExercises(record: unknown): Set<number> {
  const passed = new Set<number>();
  const cells = notebookContent(record)?.cells;
  if (!Array.isArray(cells)) return passed;
  for (const cell of cells) {
    if (!isRecord(cell) || cell.cell_type !== "code" || !Array.isArray(cell.outputs)) continue;
    const header = CHECK_HEADER.exec(text(cell.source));
    if (!header) continue;
    for (const output of cell.outputs) {
      if (!isRecord(output) || output.output_type !== "stream" || output.name !== "stdout") continue;
      const line = PASS_LINE.exec(text(output.text));
      if (line && line[1] === header[1]) passed.add(Number(header[1]));
    }
  }
  return passed;
}

/** What one notebook's card shows, from its index entry and its saved record (if any). */
export function notebookStatus(entry: LabIndexEntry, record: unknown): NotebookStatus {
  const none = Array.from({ length: entry.exercises }, () => false);
  if (record === undefined || record === null) {
    return { exercises: entry.exercises, copy: "none", passed: none };
  }
  if (savedVersion(record) !== entry.version) {
    // An older copy's results are not counted: its exercises may have changed.
    return { exercises: entry.exercises, copy: "older", passed: none };
  }
  const passed = passedExercises(record);
  return {
    exercises: entry.exercises,
    copy: "current",
    passed: none.map((_, i) => passed.has(i + 1)),
  };
}

/**
 * Open the lab's database without ever creating or changing it.
 *
 * `indexedDB.open(name)` creates the database when it does not exist. A learner
 * who has never opened the lab has none, and an empty one made here would be a
 * write to the lab's storage. `onupgradeneeded` fires exactly in that case, so
 * the upgrade is aborted there, which leaves no database behind. An existing
 * database is opened at its own version, so nothing is upgraded.
 */
function openLabDatabase(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null);
      return;
    }
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(LAB_DB_NAME);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      request.transaction?.abort();
    };
    request.onerror = (event) => {
      // The abort above surfaces here as an AbortError; keep it out of the console.
      event.preventDefault();
      resolve(null);
    };
    request.onblocked = () => resolve(null);
    request.onsuccess = () => {
      const db = request.result;
      // The lab adds stores by raising the version. Never hold that up.
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

/**
 * The saved record for each path that has one. A path with no saved copy is
 * absent from the map. Resolves to an empty map when the lab has never been
 * opened in this browser, or its storage cannot be read.
 */
export async function readSavedNotebooks(paths: string[]): Promise<Map<string, unknown>> {
  const saved = new Map<string, unknown>();
  const db = await openLabDatabase();
  if (!db) return saved;
  try {
    if (!db.objectStoreNames.contains(LAB_FILES_STORE)) return saved;
    const store = db.transaction(LAB_FILES_STORE, "readonly").objectStore(LAB_FILES_STORE);
    await Promise.all(
      paths.map(
        (path) =>
          new Promise<void>((resolve) => {
            const request = store.get(path);
            request.onsuccess = () => {
              if (request.result !== undefined) saved.set(path, request.result);
              resolve();
            };
            request.onerror = (event) => {
              event.preventDefault();
              resolve();
            };
          }),
      ),
    );
  } catch {
    // A store that vanished between the check and the read: report what was read.
  } finally {
    db.close();
  }
  return saved;
}

let indexRequest: Promise<LabIndex | null> | null = null;

/**
 * The published index, fetched once per page load. Null when the lab was not
 * built into this site (a local `next dev`), or the file is not readable.
 */
export function loadLabIndex(): Promise<LabIndex | null> {
  if (!indexRequest) {
    indexRequest = (async () => {
      if (typeof fetch === "undefined") return null;
      try {
        // Revalidated, never served stale: an index older than the lab's own
        // files would call every current copy old.
        const response = await fetch(LAB_INDEX_URL, { cache: "no-cache" });
        if (!response.ok) return null;
        return parseLabIndex(await response.json());
      } catch {
        return null;
      }
    })();
  }
  return indexRequest;
}

/** Tests only: forget the fetched index. */
export function resetLabIndexForTests(): void {
  indexRequest = null;
}

/** A notebook's path in the lab, which is also its key in the lab's storage. */
export function labPath(dirName: string, filename: string): string {
  return `${dirName}/notebooks/${filename}`;
}

/**
 * The status of each listed notebook, by filename. Null when there is no
 * published index: without it neither question can be answered, so the cards
 * say nothing. A notebook the index does not list is left out.
 */
export async function readNotebookStatuses(
  dirName: string,
  filenames: string[],
): Promise<Record<string, NotebookStatus> | null> {
  const index = await loadLabIndex();
  if (!index) return null;
  const listed = filenames.filter((f) => index[labPath(dirName, f)]);
  const saved = await readSavedNotebooks(listed.map((f) => labPath(dirName, f)));
  const statuses: Record<string, NotebookStatus> = {};
  for (const filename of listed) {
    const path = labPath(dirName, filename);
    statuses[filename] = notebookStatus(index[path], saved.get(path));
  }
  return statuses;
}
