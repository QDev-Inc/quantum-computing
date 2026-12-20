"""Turn the staged notebooks into the browser copies the lab serves.

Runs from ``web/jupyterlite-build/`` after build.sh has staged the curriculum
under ``files/`` and before ``jupyter lite build``. It changes only those staged
copies. The source notebooks keep working, unchanged, on a learner's own machine
and on GitHub.

What each staged notebook gets, and why:

1. **The bootstrap goes in the first code cell, in view.** It used to be a
   separate hidden cell above the H1, labelled "no-op under real Python", so a
   learner who started at the visible "# Setup" cell got
   ``No module named 'braket'``. Now the setup cell installs the course
   simulator itself, under a comment that says what it does.
2. **Every "# Check Exercise" cell can recover from a kernel restart.** A
   restart is the only way out of a runaway cell in the lab (Interrupt does
   nothing without cross-origin isolation), and it used to leave the next check
   cell failing with ``No module named 'lib'`` at the moment a correct answer
   should have been confirmed. The guard reloads the course library when this
   kernel has not loaded it yet, and says to run the notebook from the top. It
   defines no exercise name, so it cannot make an unsolved exercise pass: the
   check that follows reports "not attempted yet".
3. **"Requires: pip install ..." comments say where they apply.** Nobody can
   pip install in a browser tab.
4. **Links to the lesson open the lesson.** ``../GUIDE.md`` is not staged, so
   in the lab it was a dead link. Lesson links become absolute URLs on the
   site (``<origin>/learn/<section>``). They must be absolute: JupyterLab treats
   a root-relative ``/learn/...`` as a path inside the lab's own files. Links to
   other repo files that are not staged go to GitHub. ``assert_links_staged``
   then fails the build if any relative link still points at nothing.
5. **An orientation cell under the H1**: which lesson this belongs to, where it
   sits in the lesson, how to run a cell, what to do when one runs forever, and
   how to get the course version back after saving changes.
6. **The kernelspec the browser kernel writes.** The repo's notebooks say
   ``python3``; the Pyodide kernel rewrites that to its own spec on open, which
   marks an untouched notebook as changed, and autosave then stores a private
   copy in the browser that hides every later correction to the notebook.
   Writing the kernel's own values here keeps an untouched notebook clean.
7. **A version stamp**, ``metadata.ql.version``: a hash of the cells the course
   wrote, leaving out what this script injects (``authored_cells``), so only a
   change to the notebook itself moves it. The lab keeps that metadata when it saves a learner's copy in the
   browser, so the copy says which course version it was made from. After
   ``jupyter lite build``, ``--index`` writes ``ql-notebooks.json`` beside the
   lab: every served notebook's version and how many exercises it has. The
   lesson page reads that file and the learner's saved copies (read-only) to
   say "you have an older saved copy" and "exercises 2 of 3 passed".

The origin baked into lesson links is the canonical site (``SITE_URL`` in
``web/src/lib/site.ts``). A lab served anywhere else (an Amplify preview, a
local build) sends those links to its own origin at click time; finalize_lab.py
adds that and asserts it.
"""

from __future__ import annotations

import hashlib
import json
import posixpath
import re
import sys
from importlib import metadata
from pathlib import Path

import nbformat

DEFAULT_FILES_ROOT = Path("files")
DEFAULT_MANIFEST = Path("../src/lib/content-manifest.json")
DEFAULT_SITE_TS = Path("../src/lib/site.ts")

# ---------------------------------------------------------------- kernel metadata

#: What jupyterlite-pyodide-kernel writes into a notebook it opens, observed
#: against this exact version (the kernelspec from the extension's registration,
#: language_info from the kernel's kernel_info reply). If the staged notebook
#: already carries these, opening it changes nothing and it stays clean.
KERNEL_PACKAGE = "jupyterlite-pyodide-kernel"
KERNEL_PACKAGE_VERSION = "0.7.0"
PYODIDE_KERNELSPEC = {"display_name": "Python (Pyodide)", "language": "python", "name": "python"}
PYODIDE_LANGUAGE_INFO = {
    "codemirror_mode": {"name": "python", "version": 3},
    "file_extension": ".py",
    "mimetype": "text/x-python",
    "name": "python",
    "nbconvert_exporter": "python",
    "pygments_lexer": "ipython3",
    "version": "3.8",
}

# ---------------------------------------------------------------- version stamp

#: Where the stamp lives in a notebook: ``metadata[QL_METADATA_KEY]["version"]``.
QL_METADATA_KEY = "ql"
#: ``ql-notebooks.json``'s shape. web/src/lib/lab-saves.ts reads this file and
#: refuses a format it does not know, so change the two together.
INDEX_FORMAT = 1
INDEX_FILENAME = "ql-notebooks.json"
#: The first line of a check cell, with the exercise's number captured.
CHECK_HEADER_RE = re.compile(r"^\s*# Check Exercise (\d+)\b")

# ---------------------------------------------------------------- bootstrap code

BOOTSTRAP_MARKER = "In the browser: installs the course simulator"

#: The lines that load the course in a browser kernel. Idempotent: a kernel that
#: already imported qcsim skips all of it, so Run All never pays for it twice.
_LOAD_COURSE = """\
    import piplite
    await piplite.install("qcsim")
    import qcsim  # lets the `from braket...` imports use the course simulator
    sys.path[:0] = [p for p in ("/drive",) if p not in sys.path]  # finds the course's lib/
"""

BOOTSTRAP_SOURCE = (
    "# In the browser: installs the course simulator (skipped on your own machine)\n"
    "import sys\n"
    'if "pyodide" in sys.modules and "qcsim" not in sys.modules:\n' + _LOAD_COURSE
)

RESTART_HINT = "Run the notebook from the top first (Run > Run All Cells)."
CHECK_GUARD_MARKER = "In the browser: loads the course after a kernel restart"
CHECK_GUARD_SOURCE = (
    f"# {CHECK_GUARD_MARKER} (skipped on your own machine)\n"
    "import sys\n"
    'if "pyodide" in sys.modules and "qcsim" not in sys.modules:\n'
    '    print("The cells above have not run since the kernel started.")\n'
    f'    print("{RESTART_HINT}")\n' + _LOAD_COURSE
)

CHECK_CELL_RE = re.compile(r"^\s*# Check Exercise\b")
_FUTURE_IMPORT_RE = re.compile(r"^[ \t]*from[ \t]+__future__[ \t]+import\b.*$", re.M)

# ---------------------------------------------------------------- install comments

#: "# Requires: pip install ...", "# Requires the ..." and "# In the browser
#: this needs nothing. Locally: ..." in code comments. In the browser nothing
#: gets installed by hand, and the last form would sit right under a bootstrap
#: that does install something, so all three say where they apply.
_REQUIRES_RULES = [
    (
        re.compile(r"^(\s*)# Requires: (pip install\b)", re.M),
        r"\1# On your own machine, install first: \2",
    ),
    (re.compile(r"^(\s*)# Requires (the\b)", re.M), r"\1# On your own machine, this needs \2"),
    (
        re.compile(r"^(\s*)# In the browser this needs nothing\. Locally: ", re.M),
        r"\1# On your own machine, install first: ",
    ),
]
STALE_REQUIRES_RE = re.compile(
    r"^\s*# (?:Requires(?::| the\b)|In the browser this needs nothing\b)", re.M
)

# ---------------------------------------------------------------- links

#: Link targets in rendered markdown: inline links and images, reference
#: definitions, and HTML href/src attributes. Group "t" is the target.
_LINK_RES = [
    re.compile(r"(?P<pre>\]\()(?P<t>[^)\s]+)(?P<post>(?:\s+\"[^\"]*\")?\))"),
    re.compile(r"(?P<pre>^[ \t]*\[[^\]]+\]:[ \t]*)(?P<t>\S+)(?P<post>)", re.M),
    re.compile(r"(?P<pre>\b(?:href|src)=\")(?P<t>[^\"]+)(?P<post>\")"),
]
_ABSOLUTE_RE = re.compile(r"^(?:[a-zA-Z][a-zA-Z0-9+.-]*:|//|#)")


def is_relative(target: str) -> bool:
    return not _ABSOLUTE_RE.match(target)


def link_targets(markdown: str) -> list[str]:
    return [m.group("t") for rx in _LINK_RES for m in rx.finditer(markdown)]


def rewrite_links(markdown: str, rewrite) -> str:
    """Apply ``rewrite(target) -> target`` to every relative link target."""

    def sub(m: re.Match) -> str:
        target = m.group("t")
        new = rewrite(target) if is_relative(target) else target
        return f"{m.group('pre')}{new}{m.group('post')}"

    for rx in _LINK_RES:
        markdown = rx.sub(sub, markdown)
    return markdown


def resolve(nb_rel_dir: str, target: str) -> str | None:
    """A relative target as a path from the curriculum root, or None if it escapes it."""
    path = target.split("#", 1)[0].split("?", 1)[0]
    joined = posixpath.normpath(posixpath.join(nb_rel_dir, path))
    if joined == ".." or joined.startswith("../"):
        return None
    return joined


# ---------------------------------------------------------------- site facts


def read_site_url(site_ts: Path = DEFAULT_SITE_TS) -> str:
    """SITE_URL from web/src/lib/site.ts, the one place the site's origin is written."""
    match = re.search(r'SITE_URL\s*=\s*"([^"]+)"', site_ts.read_text(encoding="utf-8"))
    if not match:
        raise SystemExit(f"  ERROR: could not parse SITE_URL from {site_ts}")
    return match.group(1).rstrip("/")


def lesson_url(origin: str, slug: str) -> str:
    """The lesson page. The site routes by the manifest's ``slug``, not its folder name."""
    return f"{origin}/learn/{slug}"


class Curriculum:
    """What the staging needs from the content manifest."""

    def __init__(self, manifest: dict, origin: str):
        self.origin = origin.rstrip("/")
        self.repo_url = manifest.get("repoUrl", "").rstrip("/")
        self.sections = {s["dirName"]: s for s in manifest["sections"]}

    def lesson_url(self, section: str) -> str:
        """The lesson page for a section folder (``dirName``)."""
        return lesson_url(self.origin, self.sections[section]["slug"])

    def position(self, section: str, filename: str) -> tuple[int, int, bool] | None:
        """(N, M, runnable) for a notebook listed in the manifest, else None."""
        sec = self.sections.get(section)
        if not sec:
            return None
        names = [n["filename"] for n in sec["notebooks"]]
        if filename not in names:
            return None
        entry = sec["notebooks"][names.index(filename)]
        return names.index(filename) + 1, len(names), bool(entry.get("runnable"))


# ---------------------------------------------------------------- the cells


def orientation_source(title: str, url: str, n: int, m: int, runnable: bool) -> str:
    lines = [
        f"Part of **{title}** · notebook {n} of {m} · [Back to the lesson]({url})",
        "",
        "Click a code cell and press **Shift+Enter** to run it, and run the cells from the top. "
        "If a cell runs forever, use **Kernel > Restart Kernel and Run All Cells**.",
    ]
    if not runnable:
        lines += [
            "",
            "This notebook does not run in the browser. You can read it here. "
            "To run it, use your own machine and install what the first code cell names.",
        ]
    lines += [
        "",
        "Your changes are saved in this browser. To get the course version back, close this "
        "notebook, then right-click it in the file browser and choose **Delete**. "
        "The course version takes its place.",
    ]
    return "\n".join(lines)


def _is_prepared(nb) -> bool:
    return any(BOOTSTRAP_MARKER in c.source for c in nb.cells if c.cell_type == "code")


def _merge_bootstrap(nb) -> None:
    code = [c for c in nb.cells if c.cell_type == "code"]
    if not code:
        nb.cells.insert(0, nbformat.v4.new_code_cell(BOOTSTRAP_SOURCE, id="ql-bootstrap"))
        return
    first = code[0]
    head = first.source.lstrip().splitlines()[0] if first.source.strip() else ""
    # A cell magic must be a cell's first line and __future__ imports must come
    # first in the module, so neither can sit below the bootstrap. Comments may
    # come before a __future__ import, so look for one anywhere in the cell.
    if head.startswith("%%"):
        raise SystemExit(
            f"  ERROR: first code cell starts with {head!r}; the bootstrap cannot go above it"
        )
    future = _FUTURE_IMPORT_RE.search(first.source)
    if future:
        raise SystemExit(
            f"  ERROR: first code cell has {future.group(0).strip()!r}; "
            "the bootstrap cannot go above it"
        )
    first.source = BOOTSTRAP_SOURCE + "\n" + first.source


def _guard_check_cells(nb) -> int:
    guarded = 0
    for cell in nb.cells:
        if cell.cell_type != "code" or not CHECK_CELL_RE.match(cell.source):
            continue
        header, _, rest = cell.source.lstrip().partition("\n")
        cell.source = f"{header}\n{CHECK_GUARD_SOURCE}\n{rest}"
        guarded += 1
    return guarded


def _rewrite_requires(nb) -> None:
    for cell in nb.cells:
        if cell.cell_type == "code":
            for rx, repl in _REQUIRES_RULES:
                cell.source = rx.sub(repl, cell.source)


def _rewrite_links(nb, nb_rel_dir: str, files_root: Path, cur: Curriculum) -> None:
    def rewrite(target: str) -> str:
        path = resolve(nb_rel_dir, target)
        if path is None:
            return target
        parts = path.split("/")
        if parts[0] in cur.sections and (
            len(parts) == 1 or (len(parts) == 2 and parts[1] in ("GUIDE.md", "GUIDE.es.md", ""))
        ):
            return cur.lesson_url(parts[0])
        if (files_root / path).exists():
            return target  # staged beside it: the lab opens it
        if cur.repo_url:
            return f"{cur.repo_url}/blob/main/{path}"
        return target

    for cell in nb.cells:
        if cell.cell_type == "markdown":
            cell.source = rewrite_links(cell.source, rewrite)


def _insert_orientation(nb, section: str, filename: str, cur: Curriculum) -> bool:
    pos = cur.position(section, filename)
    if pos is None:
        return False
    n, m, runnable = pos
    title = cur.sections[section]["title"]
    cell = nbformat.v4.new_markdown_cell(
        orientation_source(title, cur.lesson_url(section), n, m, runnable),
        id="ql-orientation",
    )
    first = nb.cells[0] if nb.cells else None
    lines = first.source.split("\n") if first is not None and first.cell_type == "markdown" else []
    h1_at = next((i for i, line in enumerate(lines) if line.startswith("# ")), None)
    if h1_at is not None:
        # The H1 and anything above it (a "<!-- browser-runnable -->" marker).
        h1 = "\n".join(lines[: h1_at + 1])
        rest = "\n".join(lines[h1_at + 1 :]).lstrip("\n")
        if rest:
            # Under the H1 itself, not under the whole intro: split the cell.
            # The intro keeps the original cell id; the title gets a new one.
            first.source = rest
            nb.cells[0:0] = [nbformat.v4.new_markdown_cell(h1, id="ql-title"), cell]
        else:
            nb.cells.insert(1, cell)
    else:
        nb.cells.insert(0, cell)
    return True


#: Cells the staging adds whole. They are the build's words, not the course's.
INJECTED_CELL_IDS = frozenset({"ql-orientation", "ql-bootstrap"})

#: Mixed into every version. Raise it when a change to what the staging injects
#: (the bootstrap, the check guard) must reach learners who already saved a
#: copy: every saved copy is then marked older, once.
VERSION_EPOCH = 1


def authored_cells(nb) -> list[list[str]]:
    """The notebook's cells as the course wrote them: ``[kind, source]`` pairs.

    A staged notebook also holds text the build put there: the orientation cell
    (which names the section's title and how many notebooks it has), the
    bootstrap at the top of the first code cell, and the guard in every check
    cell. None of that is the notebook, so none of it is returned. The same
    source therefore reads the same before and after staging, whatever the
    injected wording is, with two normalizations that depend only on the source:
    the H1 the orientation cell splits off is joined back to the intro below it
    with one blank line, and a check cell starts at its header.
    """
    cells: list[list[str]] = []
    title = None
    seen_code = False
    for cell in nb.cells:
        cell_id = cell.get("id")
        if cell_id in INJECTED_CELL_IDS:
            continue
        source = cell.source
        if cell.cell_type == "code":
            if not seen_code and source.startswith(BOOTSTRAP_SOURCE + "\n"):
                source = source[len(BOOTSTRAP_SOURCE) + 1 :]
            seen_code = True
            if CHECK_CELL_RE.match(source):
                header, _, rest = source.lstrip().partition("\n")
                guard = CHECK_GUARD_SOURCE + "\n"
                if rest.startswith(guard):
                    rest = rest[len(guard) :]
                source = f"{header}\n{rest}"
        if cell_id == "ql-title":
            title = source
            continue
        if title is not None:
            source = f"{title}\n\n{source}"
            title = None
        elif not cells and cell.cell_type == "markdown":
            source = _normalize_title(source)
        cells.append([cell.cell_type, source])
    if title is not None:
        cells.append(["markdown", title])
    return cells


def _normalize_title(source: str) -> str:
    """A first markdown cell with its H1 set off from the intro by one blank line.

    This is the form ``authored_cells`` gives a cell the orientation split, so
    a notebook reads the same whether or not the split happened.
    """
    lines = source.split("\n")
    h1_at = next((i for i, line in enumerate(lines) if line.startswith("# ")), None)
    if h1_at is None:
        return source
    rest = "\n".join(lines[h1_at + 1 :]).lstrip("\n")
    h1 = "\n".join(lines[: h1_at + 1])
    return f"{h1}\n\n{rest}" if rest else source


def content_version(nb) -> str:
    """A hash of what the course wrote: every authored cell's kind and source, in order.

    Outputs, execution counts and metadata are left out, so running a notebook
    does not change it. Text the build injects is left out too
    (``authored_cells``): a section that gains a notebook or changes its title
    re-words every orientation cell in it, and that must not tell a learner
    their saved copy is out of date. Any edit to a cell the course ships does
    change it.
    """
    blob = json.dumps(
        [VERSION_EPOCH, authored_cells(nb)], ensure_ascii=False, separators=(",", ":")
    ).encode("utf-8")
    return hashlib.sha256(blob).hexdigest()[:16]


def exercise_numbers(nb) -> list[str]:
    """The number of every "# Check Exercise N" cell, in notebook order."""
    found = []
    for cell in nb.cells:
        match = CHECK_HEADER_RE.match(cell.source) if cell.cell_type == "code" else None
        if match:
            found.append(match.group(1))
    return found


def prepare_notebook(nb_path: Path, files_root: Path, cur: Curriculum) -> bool:
    """Make one staged notebook into its browser copy. False if it already is one."""
    nb = nbformat.read(nb_path, as_version=4)
    if _is_prepared(nb):
        return False
    rel = nb_path.relative_to(files_root).as_posix()
    section = rel.split("/", 1)[0]
    nb_rel_dir = posixpath.dirname(rel)

    _rewrite_links(nb, nb_rel_dir, files_root, cur)
    _rewrite_requires(nb)
    _guard_check_cells(nb)
    _merge_bootstrap(nb)
    _insert_orientation(nb, section, nb_path.name, cur)
    nb.metadata["kernelspec"] = dict(PYODIDE_KERNELSPEC)
    nb.metadata["language_info"] = json.loads(json.dumps(PYODIDE_LANGUAGE_INFO))
    # Read back from the staged cells, the way --index verifies it.
    nb.metadata[QL_METADATA_KEY] = {"version": content_version(nb)}

    nbformat.validate(nb)
    nbformat.write(nb, nb_path)
    return True


# ---------------------------------------------------------------- build guards


def dangling_links(files_root: Path) -> list[str]:
    """Every relative link in a staged notebook that points at nothing staged."""
    problems = []
    for nb_path in sorted(files_root.rglob("*.ipynb")):
        rel_dir = posixpath.dirname(nb_path.relative_to(files_root).as_posix())
        nb = nbformat.read(nb_path, as_version=4)
        for cell in nb.cells:
            if cell.cell_type != "markdown":
                continue
            for target in link_targets(cell.source):
                if not is_relative(target):
                    continue
                path = resolve(rel_dir, target)
                if path is None or not (files_root / path).exists():
                    problems.append(f"{nb_path.relative_to(files_root)}: {target}")
    return problems


def assert_links_staged(files_root: Path) -> None:
    problems = dangling_links(files_root)
    if problems:
        detail = "\n".join(f"    {p}" for p in problems)
        raise SystemExit(
            "  ERROR: staged notebooks link to files the lab does not serve:\n"
            f"{detail}\n"
            "  Stage the file, or teach prepare_notebooks._rewrite_links where it lives."
        )


def assert_kernel_version() -> None:
    """The kernel metadata above was observed against one kernel version; hold it to that."""
    try:
        installed = metadata.version(KERNEL_PACKAGE)
    except metadata.PackageNotFoundError:
        return
    if installed != KERNEL_PACKAGE_VERSION:
        raise SystemExit(
            f"  ERROR: {KERNEL_PACKAGE} is {installed}, but the staged kernelspec and "
            f"language_info were taken from {KERNEL_PACKAGE_VERSION}.\n"
            "  Open an untouched notebook in the built lab, read the kernelspec and "
            "language_info the kernel writes, and update PYODIDE_KERNELSPEC, "
            "PYODIDE_LANGUAGE_INFO and KERNEL_PACKAGE_VERSION in prepare_notebooks.py. "
            "If they no longer match, every notebook a learner opens gets saved as a "
            "private copy that hides later corrections."
        )


def notebook_index(files_root: Path) -> dict:
    """Every notebook under ``files_root``: its version stamp and exercise count.

    Fails on a notebook with no stamp, or with a stamp that is not the hash of
    its own authored cells. Either would make the lesson page call a current
    copy old, or an old copy current. Fails too unless the check cells are
    numbered 1 to m in order, which is how the lesson page maps a pass to a
    square.
    """
    notebooks = {}
    problems = []
    for nb_path in sorted(files_root.rglob("*.ipynb")):
        rel = nb_path.relative_to(files_root).as_posix()
        nb = nbformat.read(nb_path, as_version=4)
        stamp = nb.metadata.get(QL_METADATA_KEY, {}).get("version")
        if not stamp:
            problems.append(f"{rel}: no metadata.{QL_METADATA_KEY}.version")
            continue
        if stamp != content_version(nb):
            problems.append(
                f"{rel}: metadata.{QL_METADATA_KEY}.version is not the hash of its cells"
            )
            continue
        numbers = exercise_numbers(nb)
        if numbers != [str(i) for i in range(1, len(numbers) + 1)]:
            # The lesson page draws square i for exercise i, so a gap or a
            # repeat would leave a pass with no square to fill.
            problems.append(
                f"{rel}: check cells are numbered {', '.join(numbers)}; "
                f"they must run 1 to {len(numbers)} in order"
            )
            continue
        notebooks[rel] = {"version": stamp, "exercises": len(numbers)}
    if problems:
        detail = "\n".join(f"    {p}" for p in problems)
        raise SystemExit(
            f"  ERROR: cannot index the served notebooks:\n{detail}\n"
            "  Every served notebook must have been through prepare_notebooks.py."
        )
    if not notebooks:
        raise SystemExit(f"  ERROR: no notebooks under {files_root}; nothing to index")
    return {"format": INDEX_FORMAT, "notebooks": notebooks}


def write_index(files_root: Path, out_path: Path) -> dict:
    index = notebook_index(files_root)
    out_path.write_text(json.dumps(index, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    return index


def main(argv: list[str]) -> int:
    if argv and argv[0] == "--index":
        # After `jupyter lite build`: index the notebooks the lab SERVES, so the
        # published versions are the ones a learner's browser is given.
        if len(argv) != 3:
            print("usage: prepare_notebooks.py --index <served files dir> <out.json>")
            return 1
        index = write_index(Path(argv[1]), Path(argv[2]))
        print(f"  OK: indexed {len(index['notebooks'])} notebooks -> {argv[2]}")
        return 0
    files_root = Path(argv[0]) if argv else DEFAULT_FILES_ROOT
    if not files_root.exists():
        print(
            f"error: {files_root}/ does not exist (run from web/jupyterlite-build)", file=sys.stderr
        )
        return 1
    assert_kernel_version()
    manifest = json.loads(DEFAULT_MANIFEST.read_text(encoding="utf-8"))
    cur = Curriculum(manifest, read_site_url())

    prepared = skipped = 0
    for nb_path in sorted(files_root.rglob("*.ipynb")):
        if prepare_notebook(nb_path, files_root, cur):
            prepared += 1
            print(f"  + {nb_path}")
        else:
            skipped += 1
    print(f"Prepared: {prepared}, already prepared: {skipped}")

    assert_links_staged(files_root)
    print("  OK: every relative link in a staged notebook points at a staged file")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
