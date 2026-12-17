"""The three job scripts in 06-hybrid-jobs/algorithms run as real jobs would.

The section's notebooks teach a contract: hyperparameters arrive as strings
through get_hyperparameters(), the device comes from AMZN_BRAKET_DEVICE_ARN, and
a resumed job loads the EARLIER job's checkpoint by name. These scripts are what
the lesson calls "production scripts", and until 2026-12 none of them followed
it: they read a variable Braket never sets (so every hyperparameter was ignored),
two of them raised on any fresh job, and one failed on a local device.

Each test runs a script as a SimulatedJob, which enforces that contract the way
the Braket container does.
"""

from __future__ import annotations

import io
import re
from contextlib import redirect_stdout
from pathlib import Path

import pytest

from lib.jobs import SimulatedJob

REPO_ROOT = Path(__file__).resolve().parent.parent
ALGORITHMS = REPO_ROOT / "06-hybrid-jobs" / "algorithms"
SCRIPTS = sorted(ALGORITHMS.glob("*_job.py"))
LOCAL = "local:braket/braket.local.qubit"


def run_job(script: str, hyperparameters: dict[str, str], **create) -> tuple[SimulatedJob, str]:
    """Run a script to completion as a simulated job. Returns the job and its log."""
    log = io.StringIO()
    with redirect_stdout(log):
        job = SimulatedJob.create(
            device=LOCAL,
            source_module=str(ALGORITHMS / script),
            hyperparameters=hyperparameters,
            wait_until_complete=True,
            **create,
        )
    return job, log.getvalue()


def logged(job: SimulatedJob, metric: str) -> list[float]:
    """A metric's values. The table has one row per log line, so a metric's
    column holds None on the rows that logged a different metric."""
    return [v for v in job.metrics()[metric] if v is not None]


def test_there_are_three_scripts():
    assert [p.name for p in SCRIPTS] == [
        "qaoa_maxcut_job.py",
        "qml_training_job.py",
        "vqe_chemistry_job.py",
    ]


@pytest.mark.parametrize("script", SCRIPTS, ids=lambda p: p.name)
def test_script_reads_hyperparameters_the_way_braket_delivers_them(script: Path):
    source = script.read_text(encoding="utf-8")
    assert "get_hyperparameters()" in source
    # AMZN_BRAKET_HP is not a variable Braket sets (AMZN_BRAKET_HP_FILE is). A
    # script that reads it gets {} and silently runs on its defaults.
    assert not re.search(r"AMZN_BRAKET_HP[\"']", source), "reads a variable Braket never sets"
    # load_job_checkpoint() with no job name raises on a fresh job.
    assert "load_job_checkpoint()" not in source


def test_qaoa_runs_fresh_and_honours_its_hyperparameters():
    small, _ = run_job(
        "qaoa_maxcut_job.py",
        {"n_layers": "1", "n_shots": "200", "maxiter": "6", "seed": "7"},
    )
    assert small.state() == "COMPLETED", small.metadata()
    result = small.result()
    assert len(result["optimal_params"]) == 2, "n_layers=1 means one gamma and one beta"
    assert 1 <= result["evaluations"] <= 6, "maxiter caps the optimizer's evaluations"
    assert 0 <= result["best_cut_value"] <= result["n_edges"]
    assert len(logged(small, "maxcut_value")) == result["evaluations"]

    deeper, _ = run_job(
        "qaoa_maxcut_job.py",
        {"n_layers": "2", "n_shots": "200", "maxiter": "6", "seed": "7"},
    )
    assert len(deeper.result()["optimal_params"]) == 4, "n_layers was ignored"


def test_qaoa_resumes_from_an_earlier_job():
    first, _ = run_job(
        "qaoa_maxcut_job.py",
        {"n_layers": "1", "n_shots": "200", "maxiter": "6", "checkpoint_every": "3", "seed": "7"},
        job_name="qaoa-first",
    )
    assert first.state() == "COMPLETED", first.metadata()

    second, log = run_job(
        "qaoa_maxcut_job.py",
        {"n_layers": "1", "n_shots": "200", "maxiter": "10", "resume_from": "qaoa-first"},
        job_name="qaoa-second",
        copy_checkpoints_from_job=first.arn,
    )
    assert second.state() == "COMPLETED", second.metadata()
    assert "Resumed from qaoa-first" in log
    assert second.result()["evaluations"] > 3, "the resumed job should continue the count"


def test_qml_runs_fresh_then_resumes():
    hp = {
        "n_layers": "1",
        "epochs": "2",
        "n_shots": "50",
        "n_samples": "8",
        "checkpoint_every": "1",
        "seed": "3",
    }
    first, log = run_job("qml_training_job.py", hp, job_name="qml-first")
    assert first.state() == "COMPLETED", first.metadata()
    assert "starting fresh" in log
    result = first.result()
    assert result["epochs_completed"] == 2
    assert len(result["optimal_params"]) == 1, "n_layers=1 means one layer of weights"
    assert len(logged(first, "loss")) == 2, "one loss per epoch"

    second, log = run_job(
        "qml_training_job.py",
        {**hp, "epochs": "3", "resume_from": "qml-first"},
        job_name="qml-second",
        copy_checkpoints_from_job=first.arn,
    )
    assert second.state() == "COMPLETED", second.metadata()
    assert "Resumed from qml-first at epoch 1" in log
    assert len(logged(second, "loss")) == 2, "epochs 1 and 2 ran; epoch 0 was not repeated"


def test_vqe_runs_and_honours_its_hyperparameters():
    pytest.importorskip("openfermionpyscf", reason="the chemistry extras build the Hamiltonian")
    # One layer on H2's four qubits is 8 angles. COBYLA needs at least n + 2 = 10
    # evaluations to build its first model whatever maxiter says, so the two budgets
    # below sit above that floor and far below the script's default of 100.
    hp = {"molecule": "H2", "n_layers": "1", "n_shots": "100", "seed": "1"}
    short, _ = run_job("vqe_chemistry_job.py", {**hp, "maxiter": "12"})
    assert short.state() == "COMPLETED", short.metadata()
    result = short.result()
    assert result["n_qubits"] == 4
    assert len(result["optimal_params"]) == 1 * 4 * 2, "n_layers was ignored"
    short_evaluations = len(logged(short, "energy"))
    assert 10 <= short_evaluations <= 12, "maxiter was ignored"

    longer, _ = run_job("vqe_chemistry_job.py", {**hp, "maxiter": "20"})
    assert longer.state() == "COMPLETED", longer.metadata()
    assert short_evaluations < len(logged(longer, "energy")) <= 20, "maxiter was ignored"


def test_vqe_rejects_a_bad_hyperparameter_before_doing_any_work():
    job, _ = run_job("vqe_chemistry_job.py", {"n_layers": "0"})
    assert job.state() == "FAILED"
    assert "n_layers must be >= 1" in str(job.metadata())
