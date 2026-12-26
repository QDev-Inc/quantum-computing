"""The browser copies of the notebooks that build.sh stages for the lab.

``web/jupyterlite-build/prepare_notebooks.py`` rewrites each staged notebook so
that it works when a learner opens it in the lab: the bootstrap sits in view at
the top of the first code cell, check cells survive a kernel restart, lesson
links open the lesson, an orientation cell sits under the H1, and the
kernelspec matches what the Pyodide kernel writes so an untouched notebook is
never saved as a private copy. ``finalize_lab.py`` makes the lesson links follow
whatever origin the lab is served from.

The fixtures are synthetic notebooks in ``tmp_path``. The last tests run the
staging over the real curriculum, the same way build.sh does, so a notebook that
gains a link to a file the lab does not serve fails here before it fails the
deploy.
"""

from __future__ import annotations

import asyncio
import ast
import contextlib
import io
import json
import re
import shutil
import sys
import types
from pathlib import Path

import nbformat
import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
BUILD_DIR = REPO_ROOT / "web" / "jupyterlite-build"
sys.path.insert(0, str(BUILD_DIR))

import finalize_lab  # noqa: E402
import prepare_notebooks as prep  # noqa: E402

ORIGIN = "https://learn.example.test"
MANIFEST = json.loads(
    (REPO_ROOT / "web" / "src" / "lib" / "content-manifest.json").read_text(encoding="utf-8")
)


# --------------------------------------------------------------- fixture builders


def make_manifest(
    sections: dict[str, list[tuple[str, bool]]], slugs: dict[str, str] | None = None
) -> dict:
    return {
        "repoUrl": "https://github.com/example/curriculum",
        "sections": [
            {
                "dirName": name,
                "slug": (slugs or {}).get(name, name),
                "title": f"Title of {name}",
                "notebooks": [{"filename": f, "runnable": r} for f, r in notebooks],
            }
            for name, notebooks in sections.items()
        ],
    }


def write_nb(path: Path, cells: list[tuple[str, str]], kernelspec: dict | None = None) -> Path:
    nb = nbformat.v4.new_notebook()
    for kind, source in cells:
        maker = nbformat.v4.new_markdown_cell if kind == "markdown" else nbformat.v4.new_code_cell
        nb.cells.append(maker(source))
    nb.metadata["kernelspec"] = kernelspec or {
        "display_name": "Python 3",
        "language": "python",
        "name": "python3",
    }
    nb.metadata["language_info"] = {"name": "python", "version": "3.10.0"}
    path.parent.mkdir(parents=True, exist_ok=True)
    nbformat.write(nb, path)
    return path


CHECK_SOURCE = (
    "# Check Exercise 1 -- run after your attempt.\n"
    "from lib.grading import check\n"
    "\n"
    'with check("Exercise 1"):\n'
    '    assert answer == 42, "the answer is 42"\n'
)

SETUP_SOURCE = (
    "# Setup: Run this cell first\n"
    "# Requires: pip install -e '.[dev]' from the project root (see `make setup`)\n"
    "\n"
    "from braket.circuits import Circuit\n"
)


@pytest.fixture
def staged(tmp_path):
    """A two-section staged tree: files/<section>/notebooks/*.ipynb plus lib/."""
    files = tmp_path / "files"
    (files / "lib").mkdir(parents=True)
    (files / "lib" / "__init__.py").write_text("")
    nb = write_nb(
        files / "01-intro" / "notebooks" / "02-second.ipynb",
        [
            (
                "markdown",
                "# The Second Notebook\n\nAn intro paragraph.\n\nSee the [guide](../GUIDE.md).",
            ),
            ("code", SETUP_SOURCE),
            (
                "markdown",
                "Next: [the third](03-third.ipynb), [the next lesson](../../02-next/GUIDE.md), "
                "[its folder](../../02-next/), [a script](../containers/build.sh), "
                "[docs](https://example.org/x) and [a section](#exercise-1).\n\n"
                '<a href="../GUIDE.md">guide again</a>\n\n[ref]: ../GUIDE.md',
            ),
            ("code", "answer = None  # Exercise 1: your answer\n"),
            ("code", CHECK_SOURCE),
        ],
    )
    write_nb(
        files / "01-intro" / "notebooks" / "03-third.ipynb",
        [("markdown", "# Third"), ("code", "x = 1")],
    )
    cur = prep.Curriculum(
        make_manifest(
            {
                "01-intro": [
                    ("01-first.ipynb", True),
                    ("02-second.ipynb", True),
                    ("03-third.ipynb", False),
                ],
                "02-next": [("01-a.ipynb", True)],
            }
        ),
        ORIGIN,
    )
    return files, nb, cur


def prepared(staged):
    files, nb_path, cur = staged
    assert prep.prepare_notebook(nb_path, files, cur) is True
    return nbformat.read(nb_path, as_version=4)


def code_cells(nb):
    return [c for c in nb.cells if c.cell_type == "code"]


# --------------------------------------------------------------- the bootstrap


def test_bootstrap_sits_in_view_at_the_top_of_the_first_code_cell(staged):
    nb = prepared(staged)
    first = code_cells(nb)[0]
    assert first.source.startswith(prep.BOOTSTRAP_SOURCE)
    assert "# Setup: Run this cell first" in first.source
    assert "from braket.circuits import Circuit" in first.source
    # No separate cell, and nothing hidden.
    assert sum(prep.BOOTSTRAP_MARKER in c.source for c in nb.cells) == 1
    assert not any(c.metadata.get("jupyter", {}).get("source_hidden") for c in nb.cells)
    assert first.source.splitlines()[0] == (
        "# In the browser: installs the course simulator (skipped on your own machine)"
    )


def test_preparing_twice_changes_nothing(staged):
    files, nb_path, cur = staged
    prep.prepare_notebook(nb_path, files, cur)
    once = nb_path.read_text(encoding="utf-8")
    assert prep.prepare_notebook(nb_path, files, cur) is False
    assert nb_path.read_text(encoding="utf-8") == once


def test_a_notebook_without_code_gets_the_bootstrap_as_its_own_cell(tmp_path):
    files = tmp_path / "files"
    nb_path = write_nb(
        files / "01-intro" / "notebooks" / "01-first.ipynb", [("markdown", "# Only prose")]
    )
    cur = prep.Curriculum(make_manifest({"01-intro": [("01-first.ipynb", True)]}), ORIGIN)
    prep.prepare_notebook(nb_path, files, cur)
    nb = nbformat.read(nb_path, as_version=4)
    assert code_cells(nb)[0].source == prep.BOOTSTRAP_SOURCE


@pytest.mark.parametrize(
    "head",
    [
        "%%time\nx = 1",
        "from __future__ import annotations\nx = 1",
        # Comments may come before a __future__ import; the bootstrap may not.
        "# Setup: Run this cell first\nfrom __future__ import annotations\nx = 1",
    ],
)
def test_a_first_cell_that_must_stay_first_fails_the_build(tmp_path, head):
    files = tmp_path / "files"
    nb_path = write_nb(
        files / "01-intro" / "notebooks" / "01-first.ipynb", [("markdown", "# T"), ("code", head)]
    )
    cur = prep.Curriculum(make_manifest({"01-intro": [("01-first.ipynb", True)]}), ORIGIN)
    with pytest.raises(SystemExit, match="cannot go above it"):
        prep.prepare_notebook(nb_path, files, cur)


def test_requires_comments_say_where_they_apply(staged):
    nb = prepared(staged)
    first = code_cells(nb)[0].source
    assert "# Requires" not in first
    assert (
        "# On your own machine, install first: pip install -e '.[dev]' from the project root"
        in first
    )


def test_requires_the_extra_form_is_rewritten_too():
    nb = nbformat.v4.new_notebook()
    nb.cells.append(
        nbformat.v4.new_code_cell(
            "# Requires the [full] extra (PennyLane):\n#   pip install -e '.[full]'\n"
            "# COST: Requires AWS credentials.\nprint('Requires: nothing')\n"
        )
    )
    prep._rewrite_requires(nb)
    src = nb.cells[0].source
    assert src.startswith("# On your own machine, this needs the [full] extra (PennyLane):")
    # Only the install comments: a cost note and code are left alone.
    assert "# COST: Requires AWS credentials." in src
    assert "print('Requires: nothing')" in src
    assert not prep.STALE_REQUIRES_RE.search(src)


def test_the_in_the_browser_needs_nothing_form_is_rewritten_too():
    # It would otherwise sit right under a bootstrap that does install something.
    nb = nbformat.v4.new_notebook()
    nb.cells.append(
        nbformat.v4.new_code_cell(
            "# Setup: Run this cell first\n"
            "# In the browser this needs nothing. Locally: pip install -e '.[dev]' from the\n"
            "# project root (see `make setup`).\n"
        )
    )
    prep._rewrite_requires(nb)
    src = nb.cells[0].source
    assert "In the browser this needs nothing" not in src
    assert "# On your own machine, install first: pip install -e '.[dev]' from the\n" in src
    assert not prep.STALE_REQUIRES_RE.search(src)


def test_stale_requires_re_catches_the_in_the_browser_form():
    assert prep.STALE_REQUIRES_RE.search("# In the browser this needs nothing. Locally: x")


# --------------------------------------------------------------- check cells


def test_every_check_cell_gets_the_guard_below_its_heading(staged):
    nb = prepared(staged)
    check = next(c for c in code_cells(nb) if c.source.startswith("# Check Exercise 1"))
    lines = check.source.splitlines()
    # The heading stays the first line: it is how the convention finds check cells.
    assert lines[0] == "# Check Exercise 1 -- run after your attempt."
    assert prep.CHECK_GUARD_SOURCE in check.source
    assert check.source.index(prep.CHECK_GUARD_SOURCE) < check.source.index(
        "from lib.grading import check"
    )


def _run_cell(source: str, namespace: dict) -> str:
    """Run a cell the way IPython does (top-level await allowed) and return stdout."""
    code = compile(source, "<cell>", "exec", flags=ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        result = eval(code, namespace)
        if asyncio.iscoroutine(result):
            asyncio.run(result)
    return out.getvalue()


@pytest.fixture
def browser_kernel(monkeypatch, tmp_path):
    """Fake the parts of a fresh Pyodide kernel the guard touches.

    ``pyodide`` present marks the browser, ``piplite.install`` records its
    calls, and an empty ``qcsim`` stands in for the course simulator. ``lib``
    is the real curriculum library, found once the repo root (standing in for
    /drive, which the guard adds) is on sys.path.
    """
    installs: list[str] = []
    piplite = types.ModuleType("piplite")

    async def install(name):
        installs.append(name)

    piplite.install = install
    fake = tmp_path / "fake-site"
    fake.mkdir()
    (fake / "qcsim.py").write_text("")
    monkeypatch.setitem(sys.modules, "pyodide", types.ModuleType("pyodide"))
    monkeypatch.setitem(sys.modules, "piplite", piplite)
    monkeypatch.setattr(
        sys, "path", [str(fake), str(REPO_ROOT)] + [p for p in sys.path if p != str(REPO_ROOT)]
    )
    monkeypatch.delenv("QL_GRADING_STRICT", raising=False)
    saved = sys.modules.pop("qcsim", None)
    yield installs
    sys.modules.pop("qcsim", None)
    if saved is not None:
        sys.modules["qcsim"] = saved


def test_on_a_fresh_browser_kernel_the_check_loads_the_course_and_says_run_from_the_top(
    staged, browser_kernel
):
    nb = prepared(staged)
    check = next(c for c in code_cells(nb) if c.source.startswith("# Check Exercise"))
    out = _run_cell(check.source, {})
    assert prep.RESTART_HINT in out
    assert browser_kernel == ["qcsim"]
    assert "Traceback" not in out
    # The guard defines no exercise name, so the check cannot pass on a fresh kernel.
    assert "not attempted yet" in out
    assert "correct." not in out


def test_the_guard_cannot_make_a_wrong_answer_pass(staged, browser_kernel):
    nb = prepared(staged)
    check = next(c for c in code_cells(nb) if c.source.startswith("# Check Exercise"))
    out = _run_cell(check.source, {"answer": 41})
    assert "not yet - the answer is 42" in out
    assert "correct." not in out


def test_after_run_all_the_guard_is_silent_and_a_right_answer_passes(staged, browser_kernel):
    nb = prepared(staged)
    ns: dict = {}
    _run_cell(code_cells(nb)[0].source.split("# Setup")[0], ns)  # the bootstrap, as Run All runs it
    assert browser_kernel == ["qcsim"]
    check = next(c for c in code_cells(nb) if c.source.startswith("# Check Exercise"))
    ns["answer"] = 42
    out = _run_cell(check.source, ns)
    assert prep.RESTART_HINT not in out
    assert browser_kernel == ["qcsim"]  # not installed a second time
    assert "[check] Exercise 1: correct." in out


def test_on_your_own_machine_the_guard_does_nothing(staged, monkeypatch):
    monkeypatch.delitem(sys.modules, "pyodide", raising=False)
    monkeypatch.delenv("QL_GRADING_STRICT", raising=False)
    monkeypatch.syspath_prepend(str(REPO_ROOT))
    nb = prepared(staged)
    check = next(c for c in code_cells(nb) if c.source.startswith("# Check Exercise"))
    out = _run_cell(check.source, {"answer": 42})
    assert prep.RESTART_HINT not in out
    assert "[check] Exercise 1: correct." in out


# --------------------------------------------------------------- links


def test_lesson_links_become_absolute_site_urls(staged):
    nb = prepared(staged)
    text = "\n".join(c.source for c in nb.cells if c.cell_type == "markdown")
    assert f"[guide]({ORIGIN}/learn/01-intro)" in text
    assert f"[the next lesson]({ORIGIN}/learn/02-next)" in text
    assert f"[its folder]({ORIGIN}/learn/02-next)" in text
    assert f'<a href="{ORIGIN}/learn/01-intro">' in text
    assert f"[ref]: {ORIGIN}/learn/01-intro" in text
    assert "GUIDE.md" not in text


def test_lesson_links_use_the_section_slug_not_its_folder_name(tmp_path):
    # The site routes /learn/<slug>; a folder name that differs from it is a dead link.
    files = tmp_path / "files"
    nb_path = write_nb(
        files / "01-intro" / "notebooks" / "01-first.ipynb",
        [("markdown", "# T\n\nSee the [guide](../GUIDE.md)."), ("code", "x = 1")],
    )
    cur = prep.Curriculum(
        make_manifest({"01-intro": [("01-first.ipynb", True)]}, slugs={"01-intro": "intro"}),
        ORIGIN,
    )
    prep.prepare_notebook(nb_path, files, cur)
    nb = nbformat.read(nb_path, as_version=4)
    text = "\n".join(c.source for c in nb.cells if c.cell_type == "markdown")
    assert f"[guide]({ORIGIN}/learn/intro)" in text
    assert f"[Back to the lesson]({ORIGIN}/learn/intro)" in text
    assert "/learn/01-intro" not in text


def test_staged_links_stay_and_unstaged_repo_files_go_to_github(staged):
    nb = prepared(staged)
    text = "\n".join(c.source for c in nb.cells if c.cell_type == "markdown")
    assert "[the third](03-third.ipynb)" in text
    assert (
        "[a script](https://github.com/example/curriculum/blob/main/01-intro/containers/build.sh)"
        in text
    )
    assert "[docs](https://example.org/x)" in text
    assert "[a section](#exercise-1)" in text


def test_no_staged_link_is_left_dangling(staged):
    files, nb_path, cur = staged
    assert prep.dangling_links(files)  # before: ../GUIDE.md and friends point at nothing
    for path in files.rglob("*.ipynb"):
        prep.prepare_notebook(path, files, cur)
    assert prep.dangling_links(files) == []
    prep.assert_links_staged(files)


def test_the_build_fails_on_a_relative_link_to_nothing(tmp_path):
    files = tmp_path / "files"
    write_nb(
        files / "01-intro" / "notebooks" / "01-first.ipynb",
        [("markdown", "[gone](../../nowhere/file.txt)")],
    )
    assert prep.dangling_links(files) == [
        "01-intro/notebooks/01-first.ipynb: ../../nowhere/file.txt"
    ]
    with pytest.raises(SystemExit, match="does not serve"):
        prep.assert_links_staged(files)


def test_a_root_relative_link_counts_as_dangling(tmp_path):
    # JupyterLab opens "/learn/..." as a file inside the lab, so it is not a way out.
    files = tmp_path / "files"
    write_nb(
        files / "01-intro" / "notebooks" / "01-first.ipynb",
        [("markdown", "[lesson](/learn/01-intro)")],
    )
    assert prep.dangling_links(files)


# --------------------------------------------------------------- orientation


def test_orientation_cell_sits_directly_under_the_h1(staged):
    nb = prepared(staged)
    assert nb.cells[0].cell_type == "markdown" and nb.cells[0].source == "# The Second Notebook"
    orient = nb.cells[1]
    assert orient.cell_type == "markdown"
    assert orient.source.splitlines()[0] == (
        f"Part of **Title of 01-intro** · notebook 2 of 3 · [Back to the lesson]({ORIGIN}/learn/01-intro)"
    )
    assert "Shift+Enter" in orient.source
    assert "Kernel > Restart Kernel and Run All Cells" in orient.source
    # How to get the course version back, which the lab does by deleting the saved copy.
    assert "right-click it in the file browser and choose **Delete**" in orient.source
    # The intro that shared the H1's cell follows, whole.
    assert nb.cells[2].source.startswith("An intro paragraph.")
    nbformat.validate(nb)
    ids = [c.id for c in nb.cells]
    assert len(ids) == len(set(ids))


def test_a_marker_above_the_h1_stays_with_the_title(tmp_path):
    files = tmp_path / "files"
    nb_path = write_nb(
        files / "01-intro" / "notebooks" / "01-first.ipynb",
        [("markdown", "<!-- browser-runnable -->\n# Title\n\nIntro."), ("code", "x = 1")],
    )
    cur = prep.Curriculum(make_manifest({"01-intro": [("01-first.ipynb", True)]}), ORIGIN)
    prep.prepare_notebook(nb_path, files, cur)
    nb = nbformat.read(nb_path, as_version=4)
    assert nb.cells[0].source == "<!-- browser-runnable -->\n# Title"
    assert nb.cells[1].source.startswith("Part of **")
    assert nb.cells[2].source == "Intro."


def test_a_notebook_that_cannot_run_in_the_browser_says_so(staged):
    files, _, cur = staged
    third = files / "01-intro" / "notebooks" / "03-third.ipynb"
    prep.prepare_notebook(third, files, cur)
    nb = nbformat.read(third, as_version=4)
    assert "notebook 3 of 3" in nb.cells[1].source
    assert "This notebook does not run in the browser." in nb.cells[1].source


def test_a_runnable_notebook_does_not_say_it_cannot_run(staged):
    nb = prepared(staged)
    assert "does not run in the browser" not in nb.cells[1].source


def test_a_notebook_missing_from_the_manifest_gets_no_orientation(tmp_path):
    files = tmp_path / "files"
    nb_path = write_nb(
        files / "01-intro" / "notebooks" / "09-extra.ipynb",
        [("markdown", "# Extra"), ("code", "x=1")],
    )
    cur = prep.Curriculum(make_manifest({"01-intro": [("01-first.ipynb", True)]}), ORIGIN)
    prep.prepare_notebook(nb_path, files, cur)
    nb = nbformat.read(nb_path, as_version=4)
    assert not any("Back to the lesson" in c.source for c in nb.cells)


# --------------------------------------------------------------- kernel metadata


def test_kernelspec_and_language_info_are_what_the_pyodide_kernel_writes(staged):
    nb = prepared(staged)
    assert nb.metadata["kernelspec"] == prep.PYODIDE_KERNELSPEC
    assert nb.metadata["language_info"] == prep.PYODIDE_LANGUAGE_INFO


def test_the_observed_kernel_version_is_the_one_build_sh_installs():
    pins = (BUILD_DIR / "requirements.txt").read_text(encoding="utf-8")
    pinned = re.search(r"^jupyterlite-pyodide-kernel==(\S+)$", pins, re.M)
    assert pinned, "requirements.txt must pin jupyterlite-pyodide-kernel exactly"
    assert pinned.group(1) == prep.KERNEL_PACKAGE_VERSION, (
        "the kernel changed: re-read the kernelspec and language_info it writes and update prepare_notebooks.py"
    )


def test_a_different_installed_kernel_fails_the_build(monkeypatch):
    monkeypatch.setattr(prep.metadata, "version", lambda name: "9.9.9")
    with pytest.raises(SystemExit, match="were taken from"):
        prep.assert_kernel_version()


# --------------------------------------------------------------- finalize_lab


def test_every_app_page_gets_the_lesson_link_script(tmp_path):
    for app in ("lab", "notebooks"):
        (tmp_path / app).mkdir()
        (tmp_path / app / "index.html").write_text(
            "<html><head><title>JupyterLite</title></head><body></body></html>", encoding="utf-8"
        )
    finalize_lab.brand_app_html(tmp_path, "Lab", ORIGIN)
    finalize_lab.brand_app_html(tmp_path, "Lab", ORIGIN)  # a re-run adds nothing
    finalize_lab.assert_lesson_links(tmp_path, ORIGIN)
    html = (tmp_path / "lab" / "index.html").read_text(encoding="utf-8")
    assert html.count(f'id="{finalize_lab.LESSON_LINKS_ID}"') == 1
    assert html.index(finalize_lab.LESSON_LINKS_ID) < html.index("</head>")
    assert f'var canonical = "{ORIGIN}";' in html


def test_a_page_without_the_script_fails_the_build(tmp_path):
    (tmp_path / "lab").mkdir()
    (tmp_path / "lab" / "index.html").write_text("<html><head></head></html>", encoding="utf-8")
    with pytest.raises(SystemExit, match="lesson-link script"):
        finalize_lab.assert_lesson_links(tmp_path, ORIGIN)


def _emitted_lab(out: Path, build_js: str) -> Path:
    """The few emitted files the run-when-ready step reads."""
    (out / "build").mkdir()
    (out / "build" / "1.js").write_text(build_js, encoding="utf-8")
    config = {"jupyter-config-data": {"federated_extensions": [{"name": "kernel", "load": "k.js"}]}}
    (out / "jupyter-lite.json").write_text(json.dumps(config), encoding="utf-8")
    return out


def test_the_lab_loads_the_run_when_ready_extension(tmp_path):
    lab = _emitted_lab(
        tmp_path, 'i("@jupyterlab/notebook");new T("@jupyterlab/notebook:INotebookCellExecutor")'
    )
    served = finalize_lab.install_run_when_ready(lab)
    finalize_lab.install_run_when_ready(lab)  # a re-run lists it once
    finalize_lab.assert_run_when_ready(lab)

    config = json.loads((lab / "jupyter-lite.json").read_text(encoding="utf-8"))
    names = [e["name"] for e in config["jupyter-config-data"]["federated_extensions"]]
    assert names == ["kernel", finalize_lab.RUN_WHEN_READY_NAME]
    # JupyterLite asks for /extensions/<name>/<load>, then for the container
    # registered under <name>.
    entry = config["jupyter-config-data"]["federated_extensions"][-1]
    assert served == lab / "extensions" / entry["name"] / entry["load"]
    assert f'var NAME = "{entry["name"]}";' in served.read_text(encoding="utf-8")


def test_a_lab_without_the_cell_executor_fails_the_build(tmp_path):
    """A jupyterlite bump that dropped the seam would leave the extension idle."""
    lab = _emitted_lab(tmp_path, 'i("@jupyterlab/notebook")')
    finalize_lab.install_run_when_ready(lab)
    with pytest.raises(SystemExit, match="INotebookCellExecutor"):
        finalize_lab.assert_run_when_ready(lab)


def test_both_scripts_read_the_same_origin_from_site_ts():
    site_ts = REPO_ROOT / "web" / "src" / "lib" / "site.ts"
    assert prep.read_site_url(site_ts) == finalize_lab.site_url(site_ts)
    assert prep.read_site_url(site_ts).startswith("https://")


# --------------------------------------------------------------- the real curriculum


@pytest.fixture(scope="module")
def staged_curriculum(tmp_path_factory):
    """Stage every curriculum notebook and lib/ exactly as build.sh steps 3-5 do."""
    files = tmp_path_factory.mktemp("lab") / "files"
    for section in MANIFEST["sections"]:
        dest = files / section["dirName"] / "notebooks"
        dest.mkdir(parents=True)
        for nb in (REPO_ROOT / section["dirName"] / "notebooks").glob("*.ipynb"):
            shutil.copy(nb, dest / nb.name)
    shutil.copytree(REPO_ROOT / "lib", files / "lib", ignore=shutil.ignore_patterns("__pycache__"))
    cur = prep.Curriculum(
        MANIFEST, prep.read_site_url(REPO_ROOT / "web" / "src" / "lib" / "site.ts")
    )
    for path in sorted(files.rglob("*.ipynb")):
        prep.prepare_notebook(path, files, cur)
    return files


def test_no_curriculum_notebook_links_to_an_unstaged_path(staged_curriculum):
    assert prep.dangling_links(staged_curriculum) == []


def test_every_curriculum_notebook_is_oriented_bootstrapped_and_clean(staged_curriculum):
    paths = sorted(staged_curriculum.rglob("*.ipynb"))
    slugs = {s["dirName"]: s["slug"] for s in MANIFEST["sections"]}
    assert len(paths) == sum(len(s["notebooks"]) for s in MANIFEST["sections"])
    for path in paths:
        nb = nbformat.read(path, as_version=4)
        where = path.relative_to(staged_curriculum)
        assert nb.metadata["kernelspec"] == prep.PYODIDE_KERNELSPEC, where
        assert nb.cells[0].source.splitlines()[-1].startswith("# "), where
        assert nb.cells[1].source.startswith("Part of **"), where
        assert "/learn/" + slugs[where.parts[0]] + ")" in nb.cells[1].source, where
        assert code_cells(nb)[0].source.startswith(prep.BOOTSTRAP_SOURCE), where
        # The bootstrap installs something; no comment below it may say otherwise.
        assert "In the browser this needs nothing" not in code_cells(nb)[0].source, where
        for cell in code_cells(nb):
            assert not prep.STALE_REQUIRES_RE.search(cell.source), where
            if prep.CHECK_CELL_RE.match(cell.source):
                assert prep.CHECK_GUARD_SOURCE in cell.source, where


# --------------------------------------------------------------- check cells after a restart


def _is_check_block(stmt: ast.stmt) -> bool:
    return isinstance(stmt, ast.With) and any(
        isinstance(item.context_expr, ast.Call)
        and isinstance(item.context_expr.func, ast.Name)
        and item.context_expr.func.id == "check"
        for item in stmt.items
    )


def _evaluated_now(node: ast.AST):
    """The nodes Python evaluates when ``node`` runs, not the bodies it defers."""
    if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
        args = node.args
        yield from node.decorator_list
        yield from args.defaults
        yield from (d for d in args.kw_defaults if d is not None)
        return
    if isinstance(node, ast.Lambda):
        yield from node.args.defaults
        yield from (d for d in node.args.kw_defaults if d is not None)
        return
    if isinstance(node, ast.ClassDef):
        yield from node.decorator_list
        yield from node.bases
        yield from (k.value for k in node.keywords)
        yield from node.body
        return
    yield from ast.iter_child_nodes(node)


def _walk_now(node: ast.AST):
    yield node
    for child in _evaluated_now(node):
        yield from _walk_now(child)


def _bound_by(stmt: ast.stmt) -> set[str]:
    names: set[str] = set()
    for node in _walk_now(stmt):
        if isinstance(node, ast.Name) and isinstance(node.ctx, (ast.Store, ast.Del)):
            names.add(node.id)
        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            names.update((a.asname or a.name).split(".")[0] for a in node.names)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            names.add(node.name)
    for node in ast.walk(stmt):  # what a def or class binds is bound once it runs
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            names.add(node.name)
    return names


def names_used_before_check(source: str) -> set[str]:
    """Names a check cell reads outside ``with check(...)`` that it never binds itself.

    On a fresh kernel (after a restart) every such name is a NameError that
    lib.grading.check never sees, so the learner gets a traceback instead of
    "not attempted yet". Function bodies are skipped: they run inside the block.
    """
    lines = [ln for ln in source.splitlines() if not ln.lstrip().startswith(("%", "!"))]
    tree = compile(
        "\n".join(lines), "<cell>", "exec", flags=ast.PyCF_ONLY_AST | ast.PyCF_ALLOW_TOP_LEVEL_AWAIT
    )
    builtin = set(dir(__builtins__) if isinstance(__builtins__, types.ModuleType) else __builtins__)
    bound: set[str] = set()
    missing: set[str] = set()
    for stmt in tree.body:
        if _is_check_block(stmt):
            continue
        for node in _walk_now(stmt):
            if (
                isinstance(node, ast.Name)
                and isinstance(node.ctx, ast.Load)
                and node.id not in bound
                and node.id not in builtin
            ):
                missing.add(node.id)
        bound |= _bound_by(stmt)
    return missing - bound


def test_the_unbound_name_finder_sees_what_a_restart_would_break():
    src = (
        "# Check Exercise 3\n"
        "import numpy as np\n"
        "from lib.grading import check\n"
        "def _helper(x=np.pi):\n"
        "    return device.run(x)\n"  # a body: runs inside the check block
        "_c = Circuit().ry(0, 1)\n"  # outside the block, from the setup cell
        "with check('Exercise 3'):\n"
        "    assert answer == _helper()\n"
    )
    assert names_used_before_check(src) == {"Circuit"}
    assert names_used_before_check(src.replace("_c = Circuit().ry(0, 1)\n", "")) == set()


def test_no_curriculum_check_cell_reads_a_setup_name_outside_its_check_block(staged_curriculum):
    """After a restart a check cell reports "not attempted yet", never a traceback.

    The guard reloads the course; everything else a check cell needs from the
    cells above must be read inside ``with check(...)``, where a NameError
    becomes guidance.
    """
    offenders = []
    for path in sorted(staged_curriculum.rglob("*.ipynb")):
        nb = nbformat.read(path, as_version=4)
        for cell in code_cells(nb):
            if prep.CHECK_CELL_RE.match(cell.source):
                missing = names_used_before_check(cell.source)
                if missing:
                    heading = cell.source.splitlines()[0]
                    where = path.relative_to(staged_curriculum)
                    offenders.append(f"{where}: {heading}: {sorted(missing)}")
    assert offenders == [], "\n".join(offenders)


def test_the_parametric_compilation_check_after_a_restart_says_not_attempted(
    staged_curriculum, browser_kernel
):
    # The one cell that used to build circuits from setup-cell names outside its block.
    nb = nbformat.read(
        staged_curriculum / "06-hybrid-jobs" / "notebooks" / "02-parametric-compilation.ipynb",
        as_version=4,
    )
    check = next(c for c in code_cells(nb) if c.source.startswith("# Check Exercise 3"))
    out = _run_cell(check.source, {})
    assert prep.RESTART_HINT in out
    assert "[check] Exercise 3: not attempted yet" in out
    assert "correct." not in out


# --------------------------------------------------------------- version stamps and the index


def test_a_prepared_notebook_carries_the_hash_of_its_own_cells(staged):
    nb = prepared(staged)
    stamp = nb.metadata["ql"]["version"]
    assert re.fullmatch(r"[0-9a-f]{16}", stamp)
    assert stamp == prep.content_version(nb)


def test_the_version_follows_the_cells_and_nothing_else(staged):
    nb = prepared(staged)
    before = prep.content_version(nb)
    # Running a notebook adds outputs and counts. The version must not move, or
    # a copy a learner saved after running a cell would never match.
    cell = code_cells(nb)[0]
    cell.execution_count = 7
    cell.outputs = [nbformat.v4.new_output("stream", name="stdout", text="hello\n")]
    nb.metadata["widgets"] = {"anything": 1}
    assert prep.content_version(nb) == before
    # A correction to any cell the course ships does move it.
    nb.cells[-1].source += "\n# corrected"
    assert prep.content_version(nb) != before


def test_the_same_source_always_gets_the_same_version(tmp_path, staged):
    files, nb_path, cur = staged
    twin_root = tmp_path / "twin" / "files"
    shutil.copytree(files, twin_root)
    twin = twin_root / nb_path.relative_to(files)
    prep.prepare_notebook(nb_path, files, cur)
    prep.prepare_notebook(twin, twin_root, cur)
    first = nbformat.read(nb_path, as_version=4).metadata["ql"]["version"]
    assert nbformat.read(twin, as_version=4).metadata["ql"]["version"] == first


def _stamp_of(tmp_path, name, cur, cells=None):
    """Stage a fresh copy of the fixture notebook under ``cur`` and return its stamp."""
    files = tmp_path / name / "files"
    path = write_nb(
        files / "01-intro" / "notebooks" / "02-second.ipynb",
        cells
        or [
            ("markdown", "# The Second Notebook\n\nAn intro paragraph."),
            ("code", SETUP_SOURCE),
            ("code", "answer = None  # Exercise 1: your answer\n"),
            ("code", CHECK_SOURCE),
        ],
    )
    assert prep.prepare_notebook(path, files, cur) is True
    nb = nbformat.read(path, as_version=4)
    assert nb.metadata["ql"]["version"] == prep.content_version(nb)
    return nb.metadata["ql"]["version"]


def _curriculum(notebooks, title="Title of 01-intro"):
    manifest = make_manifest({"01-intro": notebooks})
    manifest["sections"][0]["title"] = title
    return prep.Curriculum(manifest, ORIGIN)


def test_the_version_does_not_move_when_the_section_around_the_notebook_changes(tmp_path):
    """The orientation cell names the section's title and its notebook count.

    Neither is the notebook. A stamp that followed them would mark every saved
    copy in a section as older, and hide its passed exercises, the day the
    section gained a notebook.
    """
    two = [("02-second.ipynb", True), ("03-third.ipynb", True)]
    base = _stamp_of(tmp_path, "base", _curriculum(two))
    grown = _stamp_of(tmp_path, "grown", _curriculum([*two, ("04-fourth.ipynb", True)]))
    renamed = _stamp_of(tmp_path, "renamed", _curriculum(two, title="A reworded title"))
    moved = _stamp_of(tmp_path, "moved", _curriculum([("01-new-first.ipynb", True), *two]))
    local = _stamp_of(
        tmp_path, "local", _curriculum([("02-second.ipynb", False), ("03-third.ipynb", True)])
    )
    # Not listed at all: no orientation cell, and the H1 is not split off.
    unlisted = _stamp_of(tmp_path, "unlisted", _curriculum([("03-third.ipynb", True)]))
    assert grown == renamed == moved == local == unlisted == base


def test_the_version_does_not_move_when_the_injected_wording_changes(tmp_path, monkeypatch):
    cur = _curriculum([("02-second.ipynb", True)])
    base = _stamp_of(tmp_path, "base", cur)

    monkeypatch.setattr(
        prep, "orientation_source", lambda title, url, n, m, runnable: f"Reworded. {title} {n}/{m}"
    )
    assert _stamp_of(tmp_path, "orientation", cur) == base

    monkeypatch.setattr(
        prep, "BOOTSTRAP_SOURCE", prep.BOOTSTRAP_SOURCE + "\n# one more line of setup"
    )
    assert _stamp_of(tmp_path, "bootstrap", cur) == base

    monkeypatch.setattr(prep, "CHECK_GUARD_SOURCE", "# a reworded guard\npass")
    assert _stamp_of(tmp_path, "guard", cur) == base


def test_the_version_is_the_same_before_and_after_staging(tmp_path):
    """Only the notebook's own cells are hashed, so what staging adds does not count.

    (Staging also rewrites links and "Requires:" comments inside the course's
    own cells. Those are part of the cell a learner is given, and are hashed.)
    """
    files = tmp_path / "files"
    path = write_nb(
        files / "01-intro" / "notebooks" / "02-second.ipynb",
        [
            ("markdown", "# The Second Notebook\n\nAn intro paragraph."),
            ("code", "# Setup: Run this cell first\nfrom braket.circuits import Circuit\n"),
            ("code", CHECK_SOURCE),
        ],
    )
    before = prep.content_version(nbformat.read(path, as_version=4))
    prep.prepare_notebook(path, files, _curriculum([("02-second.ipynb", True)]))
    after = nbformat.read(path, as_version=4)
    assert {c.get("id") for c in after.cells} >= {"ql-title", "ql-orientation"}
    assert prep.CHECK_GUARD_SOURCE in after.cells[-1].source
    assert after.metadata["ql"]["version"] == before


def test_the_version_still_follows_every_cell_the_course_wrote(tmp_path):
    cur = _curriculum([("02-second.ipynb", True)])
    cells = [
        ("markdown", "# The Second Notebook\n\nAn intro paragraph."),
        ("code", SETUP_SOURCE),
        ("code", "answer = None  # Exercise 1: your answer\n"),
        ("code", CHECK_SOURCE),
    ]
    base = _stamp_of(tmp_path, "base", cur, cells)
    seen = {base}
    edits = [
        (0, "# The Second Notebook, retitled\n\nAn intro paragraph."),
        (0, "# The Second Notebook\n\nA corrected intro paragraph."),
        (1, SETUP_SOURCE + "import numpy as np\n"),
        (2, "answer = None  # Exercise 1: a clearer scaffold\n"),
        (3, CHECK_SOURCE.replace("== 42", "== 43")),
    ]
    for n, (at, source) in enumerate(edits):
        changed = list(cells)
        changed[at] = (cells[at][0], source)
        seen.add(_stamp_of(tmp_path, f"edit{n}", cur, changed))
    assert len(seen) == len(edits) + 1


def test_raising_the_epoch_moves_every_version(tmp_path, monkeypatch):
    """The one deliberate way to tell saved copies that the injected text changed."""
    cur = _curriculum([("02-second.ipynb", True)])
    base = _stamp_of(tmp_path, "base", cur)
    monkeypatch.setattr(prep, "VERSION_EPOCH", prep.VERSION_EPOCH + 1)
    assert _stamp_of(tmp_path, "bumped", cur) != base


@pytest.mark.parametrize(
    ("numbers", "listed"),
    [([1, 3], "1, 3"), ([2, 1], "2, 1"), ([1, 1], "1, 1"), ([2], "2")],
)
def test_check_cells_not_numbered_one_to_m_in_order_fail_the_index(tmp_path, numbers, listed):
    """The lesson page fills square i for exercise i; a gap would drop a pass."""
    files = tmp_path / "files"
    path = write_nb(
        files / "01-intro" / "notebooks" / "02-second.ipynb",
        [("markdown", "# Second"), ("code", SETUP_SOURCE)]
        + [("code", CHECK_SOURCE.replace("Exercise 1", f"Exercise {n}")) for n in numbers],
    )
    prep.prepare_notebook(path, files, _curriculum([("02-second.ipynb", True)]))
    with pytest.raises(SystemExit, match=rf"numbered {listed}; they must run 1 to {len(numbers)}"):
        prep.notebook_index(files)


def test_the_index_lists_every_notebook_with_its_version_and_exercise_count(staged, tmp_path):
    files, nb_path, cur = staged
    for path in sorted(files.rglob("*.ipynb")):
        prep.prepare_notebook(path, files, cur)
    out = tmp_path / "ql-notebooks.json"
    assert prep.main(["--index", str(files), str(out)]) == 0
    index = json.loads(out.read_text(encoding="utf-8"))
    second = nbformat.read(nb_path, as_version=4)
    # The shape web/src/lib/lab-saves.ts reads. Change the two together.
    assert index == {
        "format": 1,
        "notebooks": {
            "01-intro/notebooks/02-second.ipynb": {
                "version": second.metadata["ql"]["version"],
                "exercises": 1,
            },
            "01-intro/notebooks/03-third.ipynb": {
                "version": nbformat.read(
                    files / "01-intro" / "notebooks" / "03-third.ipynb", as_version=4
                ).metadata["ql"]["version"],
                "exercises": 0,
            },
        },
    }


def test_an_unstamped_notebook_fails_the_index(staged):
    files, nb_path, cur = staged
    prep.prepare_notebook(nb_path, files, cur)  # 03-third.ipynb is left as copied
    with pytest.raises(SystemExit, match=r"03-third\.ipynb: no metadata\.ql\.version"):
        prep.notebook_index(files)


def test_a_stamp_that_is_not_the_hash_of_its_cells_fails_the_index(staged):
    files, nb_path, cur = staged
    for path in sorted(files.rglob("*.ipynb")):
        prep.prepare_notebook(path, files, cur)
    nb = nbformat.read(nb_path, as_version=4)
    nb.cells[-1].source += "\n# edited after staging"
    nbformat.write(nb, nb_path)
    with pytest.raises(SystemExit, match="not the hash of its cells"):
        prep.notebook_index(files)


def test_build_sh_publishes_the_index_from_the_built_lab():
    build_sh = (BUILD_DIR / "build.sh").read_text(encoding="utf-8")
    publish = (
        "python prepare_notebooks.py --index ../public/lab/files ../public/lab/ql-notebooks.json"
    )
    assert publish in build_sh
    # After the lab is built (it reads the served files) and never before.
    assert build_sh.index("\njupyter lite build\n") < build_sh.index(publish)


def test_every_curriculum_notebook_is_stamped_and_indexed(staged_curriculum):
    index = prep.notebook_index(staged_curriculum)
    listed = {
        f"{s['dirName']}/notebooks/{n['filename']}"
        for s in MANIFEST["sections"]
        for n in s["notebooks"]
    }
    assert set(index["notebooks"]) == listed
    # Every notebook has exercises, and the count is the number of check cells.
    for rel, entry in index["notebooks"].items():
        nb = nbformat.read(staged_curriculum / rel, as_version=4)
        checks = [c for c in code_cells(nb) if prep.CHECK_CELL_RE.match(c.source)]
        assert entry["exercises"] == len(checks) > 0, rel


# --------------------------------------------------------------- what the lesson page counts


def test_the_pass_marker_is_the_text_the_lesson_page_counts(monkeypatch):
    """lib.grading prints it, the lab saves it, web/src/lib/lab-saves.ts counts it."""
    from lib.grading import check

    reader = (REPO_ROOT / "web" / "src" / "lib" / "lab-saves.ts").read_text(encoding="utf-8")
    pattern = re.search(r"PASS_LINE = (/.+/m);", reader)
    assert pattern, "lab-saves.ts no longer declares PASS_LINE"
    assert pattern.group(1) == r"/^\[check\] Exercise (\d+): correct\.\s*$/m"
    python_pattern = re.compile(r"^\[check\] Exercise (\d+): correct\.\s*$", re.M)

    for strict in ("0", "1"):
        # Strict mode (the solutions harness) changes what a failure does. A
        # pass prints the same line either way.
        monkeypatch.setenv("QL_GRADING_STRICT", strict)
        out = io.StringIO()
        with contextlib.redirect_stdout(out), check("Exercise 12"):
            assert True
        assert out.getvalue() == "[check] Exercise 12: correct.\n"
        assert python_pattern.search(out.getvalue()).group(1) == "12"

    monkeypatch.setenv("QL_GRADING_STRICT", "0")
    for wrong in (AssertionError("no"), NameError("answer"), ValueError("bad")):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), check("Exercise 1"):
            raise wrong
        assert out.getvalue().startswith("[check] Exercise 1: ")
        assert not python_pattern.search(out.getvalue())
