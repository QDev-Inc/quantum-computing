import {
  getManifestSections,
  isNotebookRunnable,
  getRepoUrl,
  humanizeNotebook,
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
