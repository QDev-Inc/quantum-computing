import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  LAB_DB_NAME,
  LAB_FILES_STORE,
  LAB_INDEX_RETRY_MS,
  LAB_INDEX_URL,
  labPath,
  loadLabIndex,
  notebookStatus,
  parseLabIndex,
  passedExercises,
  readNotebookStatuses,
  readSavedNotebooks,
  resetLabIndexForTests,
  savedVersion,
} from "@/lib/lab-saves";
// One record of the lab's `files` store, captured from the real lab (JupyterLite
// 0.7, Pyodide kernel) after passing Exercise 1 of 01-first-circuit and saving.
// Only the cell list was cut down. If a lab upgrade changes what it stores,
// e2e/lab-results.e2e.ts fails; capture a new record here when it does.
import savedRecord from "../_support/lab-saved-notebook.json";

const PATH = "01-foundations/notebooks/01-first-circuit.ipynb";
const VERSION = "dbb590ea44f80afe";

/** A copy of the captured record, free to change. */
function record(): typeof savedRecord {
  return JSON.parse(JSON.stringify(savedRecord));
}

describe("the lab's stored notebook, as captured", () => {
  it("is keyed and shaped the way the reader expects", () => {
    expect(savedRecord.path).toBe(PATH);
    expect(savedRecord.type).toBe("notebook");
    expect(savedRecord.format).toBe("json");
    expect(typeof savedRecord.content).toBe("object");
    expect(Array.isArray(savedRecord.content.cells)).toBe(true);
  });

  it("keeps the version stamp the course wrote", () => {
    expect(savedVersion(savedRecord)).toBe(VERSION);
  });

  it("holds the pass line under the check cell that passed, and only there", () => {
    expect([...passedExercises(savedRecord)]).toEqual([1]);
  });
});

describe("passedExercises", () => {
  const cell = (source: unknown, text: unknown, extra: object = {}) => ({
    cell_type: "code",
    source,
    outputs: [{ output_type: "stream", name: "stdout", text, ...extra }],
  });
  const nb = (...cells: unknown[]) => ({ type: "notebook", content: { cells, metadata: {} } });

  it("counts a check cell whose saved output says correct", () => {
    const saved = nb(
      cell("# Check Exercise 1 -- run after your attempt.\n", "[check] Exercise 1: correct.\n"),
      cell("# Check Exercise 2 -- run after your attempt.\n", "[check] Exercise 2: correct.\n"),
    );
    expect([...passedExercises(saved)]).toEqual([1, 2]);
  });

  it("reads text stored as a list of lines", () => {
    const saved = nb(
      cell(
        ["# Check Exercise 3 -- run after your attempt.\n", "with check('Exercise 3'):\n"],
        ["The cells above have not run since the kernel started.\n", "[check] Exercise 3: correct.\n"],
      ),
    );
    expect([...passedExercises(saved)]).toEqual([3]);
  });

  it("does not count 'not yet', 'not attempted yet' or a raised error", () => {
    const saved = nb(
      cell("# Check Exercise 1", "[check] Exercise 1: not yet - only two outcomes. Revisit the hints and try again.\n"),
      cell("# Check Exercise 2", "[check] Exercise 2: not attempted yet (name 'x' is not defined). Complete the exercise cell above, run it, then re-run this check.\n"),
      cell("# Check Exercise 3", "[check] Exercise 3: your attempt raised ValueError: correct.\n"),
    );
    expect(passedExercises(saved).size).toBe(0);
  });

  it("ignores the pass line printed by any cell that is not that exercise's check", () => {
    const saved = nb(
      cell("print('[check] Exercise 1: correct.')", "[check] Exercise 1: correct.\n"),
      cell("# Check Exercise 2 -- run after your attempt.", "[check] Exercise 1: correct.\n"),
      { cell_type: "markdown", source: "[check] Exercise 3: correct." },
    );
    expect(passedExercises(saved).size).toBe(0);
  });

  it("ignores stderr and outputs that are not streams", () => {
    const saved = nb(
      cell("# Check Exercise 1", "[check] Exercise 1: correct.\n", { name: "stderr" }),
      cell("# Check Exercise 2", "[check] Exercise 2: correct.\n", { output_type: "display_data" }),
    );
    expect(passedExercises(saved).size).toBe(0);
  });

  it("returns nothing for a record that is not a notebook", () => {
    for (const junk of [undefined, null, "x", 3, [], {}, { type: "file", content: "text" }, { type: "notebook", content: "{not json" }]) {
      expect(passedExercises(junk).size).toBe(0);
      expect(savedVersion(junk)).toBeNull();
    }
  });

  it("reads a notebook stored as a JSON string", () => {
    const stored = { type: "notebook", content: JSON.stringify(savedRecord.content) };
    expect(savedVersion(stored)).toBe(VERSION);
    expect([...passedExercises(stored)]).toEqual([1]);
  });
});

describe("notebookStatus", () => {
  const entry = { version: VERSION, exercises: 2 };

  it("with nothing saved: no copy, nothing passed", () => {
    expect(notebookStatus(entry, undefined)).toEqual({
      exercises: 2,
      copy: "none",
      passed: [false, false],
    });
  });

  it("with a copy of the served version: its passes, in exercise order", () => {
    expect(notebookStatus(entry, savedRecord)).toEqual({
      exercises: 2,
      copy: "current",
      passed: [true, false],
    });
  });

  it("with a copy of another version: older, and its passes are not counted", () => {
    expect(notebookStatus({ version: "0000000000000000", exercises: 2 }, savedRecord)).toEqual({
      exercises: 2,
      copy: "older",
      passed: [false, false],
    });
  });

  it("with a copy that has no stamp (saved before stamps existed): older", () => {
    const unstamped = record();
    delete (unstamped.content.metadata as { ql?: unknown }).ql;
    expect(notebookStatus(entry, unstamped).copy).toBe("older");
  });

  it("does not show a pass for an exercise number the notebook does not have", () => {
    expect(notebookStatus({ version: VERSION, exercises: 0 }, savedRecord).passed).toEqual([]);
  });
});

describe("parseLabIndex", () => {
  const good = { format: 1, notebooks: { [PATH]: { version: VERSION, exercises: 2 } } };

  it("reads the file prepare_notebooks.py --index writes", () => {
    expect(parseLabIndex(good)).toEqual({ [PATH]: { version: VERSION, exercises: 2 } });
  });

  it("refuses a format it does not know, and anything malformed", () => {
    expect(parseLabIndex({ ...good, format: 2 })).toBeNull();
    expect(parseLabIndex({ format: 1 })).toBeNull();
    expect(parseLabIndex(null)).toBeNull();
    expect(parseLabIndex("<!doctype html>")).toBeNull();
    expect(parseLabIndex({ format: 1, notebooks: { [PATH]: { version: "", exercises: 2 } } })).toBeNull();
    expect(parseLabIndex({ format: 1, notebooks: { [PATH]: { version: VERSION, exercises: "2" } } })).toBeNull();
    expect(parseLabIndex({ format: 1, notebooks: { [PATH]: { version: VERSION, exercises: -1 } } })).toBeNull();
  });
});

// ---------------------------------------------------------------- reading storage

interface FakeLab {
  /** null: the lab has never run in this browser, so there is no database. */
  stores: Record<string, Record<string, unknown>> | null;
  opened: string[];
  transactions: Array<{ store: string; mode: string | undefined }>;
  aborted: number;
  closed: number;
}

/** The slice of IndexedDB the reader uses. Anything else it called would throw. */
function installFakeIndexedDB(stores: FakeLab["stores"]): FakeLab {
  const lab: FakeLab = { stores, opened: [], transactions: [], aborted: 0, closed: 0 };
  const later = (fn: () => void) => void Promise.resolve().then(fn);
  (globalThis as { indexedDB?: unknown }).indexedDB = {
    open(name: string, version?: number) {
      if (version !== undefined) throw new Error("the reader must not ask for a version");
      lab.opened.push(name);
      const request: Record<string, unknown> = {};
      later(() => {
        if (lab.stores === null) {
          // What a browser does for a database that does not exist yet.
          let abortedHere = false;
          request.transaction = {
            abort() {
              abortedHere = true;
              lab.aborted += 1;
            },
          };
          (request.onupgradeneeded as (() => void) | undefined)?.();
          if (!abortedHere) throw new Error("the reader let the lab's database be created");
          (request.onerror as ((e: { preventDefault(): void }) => void) | undefined)?.({
            preventDefault() {},
          });
          return;
        }
        const data = lab.stores;
        request.result = {
          objectStoreNames: { contains: (store: string) => store in data },
          transaction(store: string, mode?: string) {
            lab.transactions.push({ store, mode });
            if (mode !== "readonly") throw new Error("the reader must open read-only");
            return {
              objectStore: () => ({
                get(key: string) {
                  const get: Record<string, unknown> = {};
                  later(() => {
                    get.result = data[store][key];
                    (get.onsuccess as (() => void) | undefined)?.();
                  });
                  return get;
                },
              }),
            };
          },
          close() {
            lab.closed += 1;
          },
        };
        (request.onsuccess as (() => void) | undefined)?.();
      });
      return request;
    },
  };
  return lab;
}

afterEach(() => {
  delete (globalThis as { indexedDB?: unknown }).indexedDB;
  delete (globalThis as { fetch?: unknown }).fetch;
  resetLabIndexForTests();
});

describe("readSavedNotebooks", () => {
  it("reads the lab's own database and store, by path", async () => {
    const lab = installFakeIndexedDB({ files: { [PATH]: savedRecord }, settings: {} });
    const saved = await readSavedNotebooks([PATH, "01-foundations/notebooks/02-single-qubit-gates.ipynb"]);
    expect(LAB_DB_NAME).toBe("JupyterLite Storage - /lab/");
    expect(LAB_FILES_STORE).toBe("files");
    expect(lab.opened).toEqual([LAB_DB_NAME]);
    expect(lab.transactions).toEqual([{ store: "files", mode: "readonly" }]);
    expect([...saved.keys()]).toEqual([PATH]);
    expect(saved.get(PATH)).toBe(savedRecord);
    expect(lab.closed).toBe(1);
  });

  it("does not create the database for a learner who has never opened the lab", async () => {
    const lab = installFakeIndexedDB(null);
    expect((await readSavedNotebooks([PATH])).size).toBe(0);
    expect(lab.aborted).toBe(1);
    expect(lab.transactions).toEqual([]);
  });

  it("reads nothing from a database that has no files store", async () => {
    const lab = installFakeIndexedDB({ settings: {} });
    expect((await readSavedNotebooks([PATH])).size).toBe(0);
    expect(lab.transactions).toEqual([]);
    expect(lab.closed).toBe(1);
  });

  it("reads nothing where there is no IndexedDB", async () => {
    expect((await readSavedNotebooks([PATH])).size).toBe(0);
  });

  it("has no code path that writes to the lab's storage", () => {
    const source = readFileSync(join(__dirname, "../../src/lib/lab-saves.ts"), "utf8");
    const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    expect(code).not.toMatch(
      /readwrite|versionchange"|\.put\(|\.delete\(|\.clear\(|createObjectStore|deleteObjectStore|deleteDatabase|localforage/,
    );
    // The one `.add(` is a Set of exercise numbers, never an object store.
    expect(code.match(/\.add\(/g)).toEqual([".add("]);
    expect(code).toContain("passed.add(Number(header[1]))");
    expect(code.match(/indexedDB\.open\(/g)).toHaveLength(1);
    expect(code).toContain("indexedDB.open(LAB_DB_NAME)");
  });
});

describe("readNotebookStatuses", () => {
  const serveIndex = (body: unknown, ok = true) => {
    const fetchMock = jest.fn<Promise<{ ok: boolean; json(): Promise<unknown> }>, [string, RequestInit?]>(
      async () => ({ ok, json: async () => body }),
    );
    (globalThis as { fetch?: unknown }).fetch = fetchMock;
    return fetchMock;
  };
  const second = "02-single-qubit-gates.ipynb";
  const index = {
    format: 1,
    notebooks: {
      [PATH]: { version: VERSION, exercises: 2 },
      [labPath("01-foundations", second)]: { version: "1111111111111111", exercises: 3 },
    },
  };

  it("joins the published index with the saved copies", async () => {
    const fetchMock = serveIndex(index);
    installFakeIndexedDB({ files: { [PATH]: savedRecord } });
    const statuses = await readNotebookStatuses("01-foundations", [
      "01-first-circuit.ipynb",
      second,
      "99-not-in-the-index.ipynb",
    ]);
    expect(fetchMock).toHaveBeenCalledWith(LAB_INDEX_URL, { cache: "no-cache" });
    expect(LAB_INDEX_URL).toBe("/lab/ql-notebooks.json");
    expect(statuses).toEqual({
      "01-first-circuit.ipynb": { exercises: 2, copy: "current", passed: [true, false] },
      [second]: { exercises: 3, copy: "none", passed: [false, false, false] },
    });
  });

  it("fetches the index once, however often the cards are read again in view", async () => {
    const fetchMock = serveIndex(index);
    installFakeIndexedDB({ files: {} });
    await readNotebookStatuses("01-foundations", [second]);
    await readNotebookStatuses("01-foundations", [second]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  describe("when the index cannot be fetched", () => {
    const failThenServe = () => {
      const fetchMock = jest
        .fn<Promise<{ ok: boolean; json(): Promise<unknown> }>, [string, RequestInit?]>()
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValue({ ok: true, json: async () => index });
      (globalThis as { fetch?: unknown }).fetch = fetchMock;
      return fetchMock;
    };
    afterEach(() => jest.restoreAllMocks());

    it("asks again when the tab comes back, so one dropped request does not blank the cards", async () => {
      const fetchMock = failThenServe();
      installFakeIndexedDB({ files: { [PATH]: savedRecord } });
      expect(await readNotebookStatuses("01-foundations", ["01-first-circuit.ipynb"])).toBeNull();
      const statuses = await readNotebookStatuses("01-foundations", ["01-first-circuit.ipynb"], {
        refresh: true,
      });
      expect(statuses).toEqual({
        "01-first-circuit.ipynb": { exercises: 2, copy: "current", passed: [true, false] },
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("asks again on a routine read once the retry wait has passed, and not before", async () => {
      const fetchMock = failThenServe();
      installFakeIndexedDB({ files: {} });
      const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
      expect(await readNotebookStatuses("01-foundations", [second])).toBeNull();
      now.mockReturnValue(1_000_000 + LAB_INDEX_RETRY_MS - 1);
      expect(await readNotebookStatuses("01-foundations", [second])).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      now.mockReturnValue(1_000_000 + LAB_INDEX_RETRY_MS);
      expect(await readNotebookStatuses("01-foundations", [second])).not.toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      // Good from here on: no more requests.
      now.mockReturnValue(1_000_000 + LAB_INDEX_RETRY_MS * 10);
      await readNotebookStatuses("01-foundations", [second]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe("when the tab comes back into view", () => {
    it("fetches the index again, so a deploy while the tab was open is picked up", async () => {
      const fetchMock = serveIndex(index);
      installFakeIndexedDB({ files: { [PATH]: savedRecord } });
      const before = await readNotebookStatuses("01-foundations", ["01-first-circuit.ipynb"]);
      expect(before?.["01-first-circuit.ipynb"].copy).toBe("current");
      // The site is redeployed with a corrected notebook.
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({ format: 1, notebooks: { [PATH]: { version: "2222222222222222", exercises: 2 } } }),
      });
      const after = await readNotebookStatuses("01-foundations", ["01-first-circuit.ipynb"], {
        refresh: true,
      });
      expect(after?.["01-first-circuit.ipynb"].copy).toBe("older");
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("keeps the index it has when the new request fails", async () => {
      const fetchMock = serveIndex(index);
      installFakeIndexedDB({ files: { [PATH]: savedRecord } });
      await readNotebookStatuses("01-foundations", ["01-first-circuit.ipynb"]);
      fetchMock.mockRejectedValue(new Error("offline"));
      const after = await readNotebookStatuses("01-foundations", ["01-first-circuit.ipynb"], {
        refresh: true,
      });
      expect(after).toEqual({
        "01-first-circuit.ipynb": { exercises: 2, copy: "current", passed: [true, false] },
      });
    });
  });

  it("says nothing when the site has no index (the lab was not built in)", async () => {
    serveIndex(null, false);
    const lab = installFakeIndexedDB({ files: { [PATH]: savedRecord } });
    expect(await readNotebookStatuses("01-foundations", ["01-first-circuit.ipynb"])).toBeNull();
    // Without an index the storage is not even opened.
    expect(lab.opened).toEqual([]);
  });

  it("says nothing when the index is unreadable", async () => {
    (globalThis as { fetch?: unknown }).fetch = jest.fn(async () => {
      throw new Error("offline");
    });
    expect(await loadLabIndex()).toBeNull();
  });
});
