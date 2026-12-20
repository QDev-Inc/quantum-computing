import {
  getManifestSections,
  isNotebookRunnable,
  getRepoUrl,
  humanizeNotebook,
  LAB_INDEX_HREF,
  NOTEBOOK_APP_HREF,
  notebookAppHref,
  notebookLinkHref,
  notebookPathFilename,
  notebookTitle,
} from "@/lib/manifest";

describe("manifest", () => {
  it("exposes every section from the generated content manifest", () => {
    const sections = getManifestSections();
    expect(sections).toHaveLength(8);
    expect(sections[0].slug).toBe("00-linear-algebra");
    expect(sections[1].slug).toBe("00-prereqs");
    expect(sections[7].slug).toBe("06-hybrid-jobs");
  });

  it("marks a contract-passing notebook runnable", () => {
    expect(isNotebookRunnable("00-prereqs", "01-python-numpy-warmup.ipynb")).toBe(
      true
    );
  });

  it("does NOT mark a non-runnable section's notebook runnable", () => {
    // 02-hardware notebooks are not browser-runnable (no marker / hardware APIs).
    expect(isNotebookRunnable("02-hardware", "01-device-discovery.ipynb")).toBe(
      false
    );
  });

  it("returns false for an unknown notebook", () => {
    expect(isNotebookRunnable("00-prereqs", "does-not-exist.ipynb")).toBe(false);
  });

  it("exposes the canonical repo URL", () => {
    expect(getRepoUrl()).toBe(
      "https://github.com/QDev-Inc/quantum-computing"
    );
  });

  it("reads a notebook's number and name from its filename", () => {
    expect(humanizeNotebook("03-multi-qubit-gates.ipynb")).toEqual({
      index: "03",
      label: "multi qubit gates",
    });
  });

  it("accepts a letter after the number, for a notebook added between two others", () => {
    // 03b-complex-numbers sits between 03 and 04 so that no shipped notebook
    // had to be renamed. Its label must not keep the "03b-" prefix.
    expect(humanizeNotebook("03b-complex-numbers.ipynb")).toEqual({
      index: "03b",
      label: "complex numbers",
    });
    expect(isNotebookRunnable("00-prereqs", "03b-complex-numbers.ipynb")).toBe(true);
  });
});

describe("notebook titles and links", () => {
  it("reads a notebook's title from the manifest (its own H1)", () => {
    expect(notebookTitle("03-algorithms", "03-qft.ipynb")).toBe("Quantum Fourier Transform");
    expect(notebookTitle("03-algorithms", "nope.ipynb")).toBeUndefined();
  });

  it("gives every notebook in the manifest a non-empty title", () => {
    for (const section of getManifestSections()) {
      for (const nb of section.notebooks) {
        expect(nb.title.trim()).not.toBe("");
        // A real title, not the filename label it replaced.
        expect(nb.title).not.toBe(humanizeNotebook(nb.filename).label);
      }
    }
  });

  it("recognises the way a lesson names one of its own notebooks", () => {
    expect(notebookPathFilename("notebooks/03-qft.ipynb", "03-algorithms")).toBe("03-qft.ipynb");
    expect(notebookPathFilename("./notebooks/03b-complex-numbers.ipynb", "00-prereqs")).toBe(
      "03b-complex-numbers.ipynb"
    );
    expect(notebookPathFilename("03-algorithms/notebooks/03-qft.ipynb", "03-algorithms")).toBe(
      "03-qft.ipynb"
    );
    // Another section's notebook, a bare filename and other code are not links.
    expect(notebookPathFilename("01-foundations/notebooks/01-first-circuit.ipynb", "03-algorithms")).toBeNull();
    expect(notebookPathFilename("04-pennylane-braket.ipynb", "04-quantum-ml")).toBeNull();
    expect(notebookPathFilename("scripts/variational_utils.py", "03-algorithms")).toBeNull();
  });

  it("points a notebook link at the lab when it runs here, and GitHub when it does not", () => {
    delete process.env.NEXT_PUBLIC_GITHUB_REPO;
    expect(notebookLinkHref("03-algorithms", "03-qft.ipynb", true)).toBe(
      `/lab/lab/index.html?path=${encodeURIComponent("03-algorithms/notebooks/03-qft.ipynb")}`
    );
    expect(notebookLinkHref("02-hardware", "04-quera-analog.ipynb", false)).toBe(
      "https://github.com/QDev-Inc/quantum-computing/blob/main/02-hardware/notebooks/04-quera-analog.ipynb"
    );
  });

  it("switches a notebook link between the lab and the single-document app, and leaves other links alone", () => {
    const lab = `${LAB_INDEX_HREF}?path=a%2Fnotebooks%2Fb.ipynb`;
    const single = `${NOTEBOOK_APP_HREF}?path=a%2Fnotebooks%2Fb.ipynb`;
    expect(NOTEBOOK_APP_HREF).toBe("/lab/notebooks/index.html");
    expect(notebookAppHref(lab, true)).toBe(single);
    expect(notebookAppHref(single, false)).toBe(lab);
    // Already where it should be: unchanged, so a second click is a no-op.
    expect(notebookAppHref(single, true)).toBe(single);
    expect(notebookAppHref(lab, false)).toBe(lab);
    const github = "https://github.com/QDev-Inc/quantum-computing/blob/main/x.ipynb";
    expect(notebookAppHref(github, true)).toBe(github);
  });
});
