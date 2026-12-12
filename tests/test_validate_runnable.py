"""Unit tests for scripts/validate_runnable.py's magic-stripping and scan gate.

Regression source (2026-08-18 audit): ``_strip_magics`` deleted ANY line whose
first non-space character was ``%`` — including the continuation line of a
multi-line ``print("... %.6f" % (values))`` — which made the cell unparseable,
and ``scan_notebook`` then swallowed the SyntaxError as a stderr warning and
``continue``d, silently exempting the whole cell from the qcsim contract scan
while ``--check`` still exited 0. The fix strips only genuine magics (sigil
followed by an identifier character) and treats an unparseable cell as a
violation, so it can never clear the scan.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import validate_runnable as vr  # noqa: E402


# ---------------------------------------------------------------------------
# _strip_magics
# ---------------------------------------------------------------------------


def test_printf_continuation_line_is_preserved():
    """The exact shape from 05-quantum-chemistry/notebooks/07-excited-states.ipynb."""
    source = 'print("spectral gap = %.6f   (exact %.6f)"\n      % (1.0 - 0.5, 0.5))\n'
    stripped = vr._strip_magics(source)
    assert "% (1.0 - 0.5, 0.5))" in stripped
    import ast

    ast.parse(stripped)  # must stay parseable — this used to raise


def test_line_magics_and_shell_escapes_are_stripped():
    source = "%matplotlib inline\n!pip install foo\nx = 1\n%timeit x + 1\n"
    stripped = vr._strip_magics(source)
    assert stripped.strip() == "x = 1"


def test_cell_magic_skips_the_whole_cell():
    assert vr._strip_magics("%%bash\necho hi\n") is None


def test_modulo_arithmetic_continuation_is_preserved():
    source = "total = (a\n         % 7)\n"
    assert vr._strip_magics(source) == source.rstrip("\n")


# ---------------------------------------------------------------------------
# scan_notebook: unparseable == violation, never a silent exemption
# ---------------------------------------------------------------------------


def _notebook_with_code(source: str) -> dict:
    return {
        "cells": [
            {"cell_type": "markdown", "source": ["<!-- browser-runnable -->"]},
            {"cell_type": "code", "source": [source]},
        ],
        "metadata": {},
        "nbformat": 4,
        "nbformat_minor": 5,
    }


def test_unparseable_cell_is_a_violation_not_a_warning(tmp_path):
    nb_path = tmp_path / "broken.ipynb"
    nb_path.write_text(json.dumps(_notebook_with_code("def broken(:\n")), encoding="utf-8")
    violations = vr.scan_notebook(nb_path)
    assert len(violations) == 1
    assert "does not parse" in violations[0]


def test_previously_exempt_cell_is_now_scanned(tmp_path):
    """A forbidden import behind a printf continuation used to escape the scan."""
    source = 'import pennylane\nprint("gap = %.6f"\n      % (1.0,))\n'
    nb_path = tmp_path / "hidden.ipynb"
    nb_path.write_text(json.dumps(_notebook_with_code(source)), encoding="utf-8")
    violations = vr.scan_notebook(nb_path)
    assert any("pennylane" in v for v in violations), violations


# ---------------------------------------------------------------------------
# Hybrid jobs: what a browser-runnable notebook may import and may call
# ---------------------------------------------------------------------------


def _scan(tmp_path, source: str) -> list[str]:
    nb_path = tmp_path / "nb.ipynb"
    nb_path.write_text(json.dumps(_notebook_with_code(source)), encoding="utf-8")
    return vr.scan_notebook(nb_path)


def test_the_job_modules_qcsim_provides_are_importable(tmp_path):
    source = (
        "from braket.circuits import Circuit, FreeParameter, Observable\n"
        "from braket.aws import AwsQuantumJob, AwsDevice\n"
        "from braket.jobs import save_job_result, get_hyperparameters\n"
        "from braket.jobs.metrics import log_metric\n"
        "from braket.jobs.config import CheckpointConfig\n"
        "from lib.jobs import SimulatedJob, run_entry_point\n"
    )
    assert _scan(tmp_path, source) == []


def test_result_types_qcsim_implements_are_allowed_and_the_rest_are_not(tmp_path):
    assert _scan(tmp_path, "c.expectation(observable=o, target=0)\nc.probability()\n") == []
    violations = _scan(tmp_path, "c.amplitude(state=['00'])\nc.density_matrix()\n")
    assert len(violations) == 2 and all("result type" in v for v in violations)


def test_an_aws_call_is_allowed_only_inside_the_run_on_aws_guard(tmp_path):
    guarded = (
        "RUN_ON_AWS = False\n"
        "if RUN_ON_AWS:\n"
        "    job = AwsQuantumJob.create(device='x', source_module='m.py')\n"
        "    dev = AwsDevice('arn')\n"
        "else:\n"
        "    print('skipped')\n"
    )
    assert _scan(tmp_path, guarded) == []


@pytest.mark.parametrize(
    "source",
    [
        "job = AwsQuantumJob.create(device='x', source_module='m.py')\n",
        "dev = AwsDevice('arn')\n",
        # The else branch is the one that runs by default.
        "if RUN_ON_AWS:\n    pass\nelse:\n    AwsQuantumJob.create(device='x')\n",
        # Only the bare flag is the guard.
        "if not RUN_ON_AWS:\n    AwsQuantumJob.create(device='x')\n",
        "if RUN_ON_AWS or True:\n    AwsQuantumJob.create(device='x')\n",
        "if SOMETHING_ELSE:\n    AwsQuantumJob.create(device='x')\n",
    ],
)
def test_an_aws_call_that_could_run_in_the_browser_is_a_violation(tmp_path, source):
    violations = _scan(tmp_path, source)
    assert violations and all("needs AWS" in v for v in violations), violations


@pytest.mark.parametrize("module", ["subprocess", "multiprocessing"])
def test_starting_another_process_is_forbidden(tmp_path, module):
    """A browser kernel is one process; lib.jobs.run_entry_point is the way."""
    assert any(module in v for v in _scan(tmp_path, f"import {module}\n"))


def test_a_braket_module_qcsim_does_not_provide_is_still_forbidden(tmp_path):
    for source in ("from braket.tracking import Tracker\n", "import braket.ahs\n"):
        assert _scan(tmp_path, source), source
