"""scripts/check_notebook.py reports each exercise check as data.

The parsing tests run without a kernel. The execution tests run a real
notebook three ways: with the canonical answers inserted (every check must
come back correct, exit 0), unsolved (every check must come back
not_attempted, exit 1), and with a cell outside the checks that raises
(exit 2).

Each run works on a copy in a temporary folder, so these never write into
the notebook's own directory and need no xdist group.
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import check_notebook as cn  # noqa: E402

from lib.grading import check  # noqa: E402
from tests.test_exercise_checks import load_solutions, parse_exercises  # noqa: E402

NOTEBOOK = REPO_ROOT / "00-linear-algebra" / "notebooks" / "01-linear-equations.ipynb"


def _printed(capsys, body) -> str:
    with check("Exercise 3"):
        body()
    return capsys.readouterr().out


def test_correct_line_parses(capsys):
    out = _printed(capsys, lambda: None)
    assert cn.parse_check_output(3, out) == cn.CheckResult(3, "Exercise 3", "correct", "")


def test_not_yet_line_carries_the_guidance(capsys):
    def body():
        raise AssertionError("the state must be normalised")

    result = cn.parse_check_output(3, _printed(capsys, body))
    assert result.status == "not_yet"
    assert "normalised" in result.detail


def test_not_attempted_line_parses(capsys):
    def body():
        raise NameError("name 'psi' is not defined")

    assert cn.parse_check_output(3, _printed(capsys, body)).status == "not_attempted"


def test_other_exception_is_error(capsys):
    def body():
        raise ValueError("bad shape")

    result = cn.parse_check_output(3, _printed(capsys, body))
    assert result.status == "error"
    assert result.detail.startswith("ValueError")


def test_no_verdict_is_missing():
    assert cn.parse_check_output(1, "nothing here\n").status == "missing"


def test_exit_codes():
    ok = {"executed": True, "all_correct": True}
    assert cn.exit_code(ok) == 0
    assert cn.exit_code({**ok, "all_correct": False}) == 1
    assert cn.exit_code({**ok, "executed": False}) == 2


def test_missing_file_exits_2(tmp_path, capsys):
    assert cn.main([str(tmp_path / "absent.ipynb")]) == 2


@pytest.fixture(scope="module")
def kernel(install_notebook_kernel) -> str:
    return install_notebook_kernel("check-notebook")


def _copy_with(tmp_path: Path, mutate) -> Path:
    nbformat = pytest.importorskip("nbformat")
    nb = nbformat.read(str(NOTEBOOK), as_version=4)
    mutate(nbformat, nb)
    out = tmp_path / NOTEBOOK.name
    nbformat.write(nb, str(out))
    for sibling in NOTEBOOK.parent.iterdir():
        if sibling.is_file() and sibling.suffix != ".ipynb":
            shutil.copy(sibling, tmp_path / sibling.name)
    return out


def _inject_solutions(nbformat, nb):
    parsed = parse_exercises(NOTEBOOK)
    solutions = load_solutions(NOTEBOOK)
    for n in sorted(parsed["checks"], key=lambda n: parsed["checks"][n], reverse=True):
        nb.cells.insert(parsed["checks"][n], nbformat.v4.new_code_cell(solutions[n]))


@pytest.mark.slow
def test_solved_notebook_reports_all_correct(tmp_path, kernel):
    report = cn.run(_copy_with(tmp_path, _inject_solutions), timeout=600, kernel_name=kernel)
    assert report["executed"], report["execution_error"]
    statuses = {c["status"] for c in report["checks"]}
    assert statuses == {"correct"}, report["checks"]
    assert len(report["checks"]) == len(parse_exercises(NOTEBOOK)["checks"])
    assert cn.exit_code(report) == 0
    json.dumps(report)  # the --json output is serialisable


@pytest.mark.slow
def test_unsolved_notebook_reports_not_attempted(tmp_path, kernel):
    report = cn.run(_copy_with(tmp_path, lambda nbf, nb: None), timeout=600, kernel_name=kernel)
    assert report["executed"], report["execution_error"]
    assert report["checks"], "the notebook has exercise checks"
    assert {c["status"] for c in report["checks"]} == {"not_attempted"}
    assert cn.exit_code(report) == 1


@pytest.mark.slow
def test_a_raising_cell_is_an_execution_error(tmp_path, kernel):
    def add_raising_cell(nbformat, nb):
        nb.cells.insert(1, nbformat.v4.new_code_cell("raise RuntimeError('broken setup')"))

    report = cn.run(_copy_with(tmp_path, add_raising_cell), timeout=600, kernel_name=kernel)
    assert not report["executed"]
    assert "broken setup" in report["execution_error"]
    assert cn.exit_code(report) == 2
