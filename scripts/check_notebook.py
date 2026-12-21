"""Run one curriculum notebook and report each exercise check as data.

A learner reads "[check] Exercise 2: correct." in the notebook. An agent
working through the course needs the same verdict without parsing a
notebook by eye, so this runs the notebook headlessly and prints one line
per check, or a JSON document with --json:

    python scripts/check_notebook.py 01-foundations/notebooks/01-first-circuit.ipynb
    python scripts/check_notebook.py path/to/notebook.ipynb --json
    make check-notebook NB=path/to/notebook.ipynb

Statuses come from the markers ``lib.grading.check`` prints, imported from
there so the two cannot drift:

- ``correct``        every assert in the check cell held
- ``not_yet``        an assert failed; ``detail`` carries its guidance
- ``not_attempted``  a name the check needs is not defined yet
- ``error``          the attempt raised something else
- ``missing``        the check cell produced no verdict at all

Exit status: 0 when every check is correct, 1 when any is not, 2 when the
notebook itself failed to execute (a cell outside a check raised, or the
kernel died) or could not be read.

Runs on the local simulator only, like everything else in this repo. A
notebook marked browser-runnable is run against ``qcsim``, the same
stand-in the browser lab uses.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

sys.path.insert(0, str(REPO_ROOT / "scripts"))

import validate_runnable as vr  # noqa: E402

from lib.grading import CORRECT_MARKER, NOT_ATTEMPTED_MARKER, NOT_YET_MARKER  # noqa: E402

CHECK_CELL_RE = re.compile(r"^# Check Exercise (\d+)")
VERDICT_RE = re.compile(r"^\[check\] (?P<label>[^:]+): (?P<rest>.*)$")
RAISED_PREFIX = "your attempt raised"

EXIT_ALL_CORRECT = 0
EXIT_NOT_ALL_CORRECT = 1
EXIT_EXECUTION_ERROR = 2


@dataclass
class CheckResult:
    exercise: int
    label: str
    status: str
    detail: str


def classify(rest: str) -> tuple[str, str]:
    """Map the text after ``[check] <label>: `` to a status and a detail."""
    if rest.startswith(CORRECT_MARKER):
        return "correct", ""
    if rest.startswith(NOT_ATTEMPTED_MARKER):
        tail = rest[len(NOT_ATTEMPTED_MARKER) :].strip()
        m = re.match(r"\((.*?)\)", tail)
        return "not_attempted", m.group(1) if m else tail
    if rest.startswith(NOT_YET_MARKER):
        tail = rest[len(NOT_YET_MARKER) :].lstrip(" -").strip()
        return "not_yet", tail.removesuffix(". Revisit the hints and try again.")
    if rest.startswith(RAISED_PREFIX):
        return "error", rest[len(RAISED_PREFIX) :].strip()
    return "error", rest.strip()


def parse_check_output(exercise: int, stdout: str) -> CheckResult:
    """Read the verdict a check cell printed. The last verdict line wins."""
    found: CheckResult | None = None
    for line in stdout.splitlines():
        m = VERDICT_RE.match(line.strip())
        if not m:
            continue
        status, detail = classify(m.group("rest"))
        found = CheckResult(exercise, m.group("label").strip(), status, detail)
    if found is None:
        return CheckResult(exercise, f"Exercise {exercise}", "missing", "no verdict printed")
    return found


def _stream_text(cell) -> str:
    return "".join(
        "".join(out.get("text", ""))
        for out in cell.get("outputs", [])
        if out.get("output_type") == "stream"
    )


def results_from_executed(nb) -> list[CheckResult]:
    results: list[CheckResult] = []
    for cell in nb.cells:
        if cell.cell_type != "code":
            continue
        first = (cell.source or "").split("\n", 1)[0]
        m = CHECK_CELL_RE.match(first)
        if m:
            results.append(parse_check_output(int(m.group(1)), _stream_text(cell)))
    return results


def bootstrap_source(browser_runnable: bool) -> str:
    lines = ["import sys", f"sys.path.insert(0, {str(REPO_ROOT)!r})"]
    if browser_runnable:
        lines.append("import qcsim  # registers braket.* aliases before any braket import")
    return "\n".join(lines) + "\n"


def run(nb_path: Path, timeout: int, kernel_name: str = "python3") -> dict:
    import nbformat
    from nbclient import NotebookClient
    from nbclient.exceptions import CellExecutionError

    nb = nbformat.read(str(nb_path), as_version=4)
    nb.cells.insert(0, nbformat.v4.new_code_cell(bootstrap_source(vr.is_marked_runnable(nb))))
    client = NotebookClient(
        nb,
        timeout=timeout,
        kernel_name=kernel_name,
        resources={"metadata": {"path": str(nb_path.parent)}},
    )
    execution_error = ""
    try:
        client.execute()
    except CellExecutionError as exc:
        execution_error = str(exc).strip().splitlines()[-1] if str(exc).strip() else "cell raised"
    except Exception as exc:  # kernel death, timeout
        execution_error = f"{type(exc).__name__}: {exc}"

    checks = results_from_executed(nb)
    return {
        "notebook": _display_path(nb_path),
        "executed": not execution_error,
        "execution_error": execution_error,
        "checks": [asdict(c) for c in checks],
        "all_correct": bool(checks) and all(c.status == "correct" for c in checks),
    }


def _display_path(nb_path: Path) -> str:
    try:
        return nb_path.resolve().relative_to(REPO_ROOT).as_posix()
    except ValueError:
        return str(nb_path)


def exit_code(report: dict) -> int:
    if not report["executed"]:
        return EXIT_EXECUTION_ERROR
    return EXIT_ALL_CORRECT if report["all_correct"] else EXIT_NOT_ALL_CORRECT


def format_text(report: dict) -> str:
    lines = [report["notebook"]]
    for c in report["checks"]:
        tail = f"  {c['detail']}" if c["detail"] else ""
        lines.append(f"  Exercise {c['exercise']}: {c['status']}{tail}")
    if not report["checks"]:
        lines.append("  no exercise checks found")
    if report["execution_error"]:
        lines.append(f"  execution stopped: {report['execution_error']}")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n", 1)[0])
    parser.add_argument("notebook", type=Path, help="path to a curriculum .ipynb")
    parser.add_argument("--json", action="store_true", help="print a JSON report")
    parser.add_argument("--timeout", type=int, default=600, help="seconds per cell")
    parser.add_argument("--kernel", default="python3", help="Jupyter kernel name")
    args = parser.parse_args(argv)

    if not args.notebook.is_file():
        print(f"no such notebook: {args.notebook}", file=sys.stderr)
        return EXIT_EXECUTION_ERROR
    report = run(args.notebook, args.timeout, args.kernel)
    print(json.dumps(report, indent=2) if args.json else format_text(report))
    return exit_code(report)


if __name__ == "__main__":
    sys.exit(main())
