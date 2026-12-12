"""Tests for lib.jobs: the stand-in for the Braket Hybrid Jobs service.

The claim under test is that a script behaves in a SimulatedJob the way it
would in a real job container: same environment contract, same entry-point
rule, same result/metric/checkpoint shapes. These run against the real SDK's
``braket.jobs`` helpers; tests/test_notebook_contract.py runs the notebooks
that use SimulatedJob under the browser stand-in as well.
"""

from __future__ import annotations

import os
import textwrap
import time

import pytest

from lib.jobs import SimulatedJob, run_entry_point
from lib.jobs.simulated import parse_metrics

LOCAL = "local:braket/braket.local.qubit"

SCRIPT = """
import os
from braket.jobs import (
    get_hyperparameters, get_job_name, load_job_checkpoint,
    save_job_checkpoint, save_job_result,
)
from braket.jobs.metrics import log_metric


def main():
    hp = get_hyperparameters()
    total = int(hp.get("iterations", "3"))
    start = 0
    if hp.get("resume_from"):
        start = load_job_checkpoint(hp["resume_from"])["iteration"] + 1
        print("resumed at", start)
    for i in range(start, total):
        log_metric(metric_name="loss", value=1.0 / (i + 1), iteration_number=i)
        save_job_checkpoint({"iteration": i})
        if hp.get("fail_at") == str(i):
            raise RuntimeError("instance reclaimed")
    save_job_result({
        "iterations": total,
        "job": get_job_name(),
        "device": os.environ["AMZN_BRAKET_DEVICE_ARN"],
        "hyperparameter_types": sorted({type(v).__name__ for v in hp.values()}),
    })


if __name__ == "__main__":
    main()
"""


@pytest.fixture
def script(tmp_path):
    path = tmp_path / "algo.py"
    path.write_text(SCRIPT)
    return path


def _write(tmp_path, name, body):
    path = tmp_path / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(textwrap.dedent(body))
    return path


def _poll(job):
    seen = [job.state()]
    while seen[-1] not in job.TERMINAL_STATES:
        seen.append(job.state())
    return seen


# ---------------------------------------------------------------------------
# Lifecycle
# ---------------------------------------------------------------------------


def test_a_polling_loop_sees_queued_running_completed_in_order(script):
    job = SimulatedJob.create(device=LOCAL, source_module=script, entry_point="algo:main")
    assert _poll(job) == ["QUEUED", "RUNNING", "COMPLETED"]
    # A finished job stays finished.
    assert job.state() == "COMPLETED"


def test_the_script_does_not_run_until_the_job_is_polled_past_running(script):
    job = SimulatedJob.create(device=LOCAL, source_module=script, entry_point="algo:main")
    assert job.state() == "QUEUED"
    assert job.state() == "RUNNING"
    assert job.metrics() == {}  # nothing has executed yet
    assert job.state() == "COMPLETED"
    assert job.metrics()["loss"] == [1.0, 0.5, pytest.approx(1 / 3)]


def test_result_waits_for_the_job_like_the_real_one(script):
    job = SimulatedJob.create(device=LOCAL, source_module=script, entry_point="algo:main")
    assert job.result()["iterations"] == 3
    assert job.state() == "COMPLETED"


def test_wait_until_complete_runs_now_and_streams_the_logs(script, capsys):
    job = SimulatedJob.create(
        device=LOCAL, source_module=script, entry_point="algo:main", wait_until_complete=True
    )
    assert job.state() == "COMPLETED"
    assert capsys.readouterr().out.count("Metrics - ") == 3


def test_a_job_can_be_cancelled_before_it_runs(script):
    job = SimulatedJob.create(device=LOCAL, source_module=script, entry_point="algo:main")
    assert job.cancel() == "CANCELLED"
    assert job.state() == "CANCELLED"
    assert job.metrics() == {}
    with pytest.raises(RuntimeError, match="cancelled"):
        job.result()


def test_terminal_states_are_the_real_ones():
    from braket.aws import AwsQuantumJob

    assert set(SimulatedJob.TERMINAL_STATES) == set(AwsQuantumJob.TERMINAL_STATES)


def test_a_job_is_created_only_through_create():
    with pytest.raises(TypeError, match="SimulatedJob.create"):
        SimulatedJob()


# ---------------------------------------------------------------------------
# The contract the script sees
# ---------------------------------------------------------------------------


def test_the_script_sees_the_job_name_device_and_string_hyperparameters(script):
    job = SimulatedJob.create(
        device=LOCAL,
        source_module=script,
        entry_point="algo:main",
        job_name="contract-check",
        hyperparameters={"iterations": 2, "lr": 0.5, "label": "x"},
    )
    result = job.result()
    assert result["job"] == "contract-check" == job.name
    assert result["device"] == LOCAL
    # Braket delivers every hyperparameter as a string, whatever was passed.
    assert result["hyperparameter_types"] == ["str"]
    assert result["iterations"] == 2
    assert job.arn == "local:job/contract-check"


def test_a_default_job_name_follows_brakets_pattern(script):
    job = SimulatedJob.create(device=LOCAL, source_module=script, entry_point="algo:main")
    assert job.name.startswith("braket-job-default-")


def test_the_environment_is_restored_after_the_run(script, monkeypatch):
    monkeypatch.setenv("AMZN_BRAKET_JOB_NAME", "outer")
    monkeypatch.delenv("AMZN_BRAKET_HP_FILE", raising=False)
    SimulatedJob.create(device=LOCAL, source_module=script, entry_point="algo:main").result()
    assert os.environ["AMZN_BRAKET_JOB_NAME"] == "outer"
    assert "AMZN_BRAKET_HP_FILE" not in os.environ


def test_results_and_checkpoints_land_in_the_jobs_own_directories_not_the_cwd(
    script, tmp_path, monkeypatch
):
    monkeypatch.chdir(tmp_path)
    before = set(os.listdir(tmp_path))
    SimulatedJob.create(device=LOCAL, source_module=script, entry_point="algo:main").result()
    assert set(os.listdir(tmp_path)) == before


def test_a_script_that_never_saves_a_result_returns_an_empty_dict(tmp_path):
    path = _write(tmp_path, "quiet.py", "def main():\n    print('no result saved')\n")
    job = SimulatedJob.create(device=LOCAL, source_module=path, entry_point="quiet:main")
    assert job.result() == {}


def test_a_function_entry_point_receives_matching_hyperparameters_converted(tmp_path):
    path = _write(
        tmp_path,
        "typed.py",
        """
        from braket.jobs import save_job_result

        def main(iterations: int, lr: float, label):
            save_job_result({"iterations": iterations, "lr": lr, "label": label})
        """,
    )
    job = SimulatedJob.create(
        device=LOCAL,
        source_module=path,
        entry_point="typed:main",
        hyperparameters={"iterations": 7, "lr": 0.25, "label": "a"},
    )
    assert job.result() == {"iterations": 7, "lr": 0.25, "label": "a"}


# ---------------------------------------------------------------------------
# Entry points: Braket's rule
# ---------------------------------------------------------------------------


def test_a_file_runs_as_a_script_when_no_entry_point_is_given(script):
    job = SimulatedJob.create(device=LOCAL, source_module=script)
    assert job.result()["iterations"] == 3


def test_a_directory_source_needs_the_package_qualified_entry_point(tmp_path):
    package = tmp_path / "qaoa_job"
    _write(tmp_path, "qaoa_job/__init__.py", "")
    _write(
        tmp_path,
        "qaoa_job/train.py",
        """
        from braket.jobs import save_job_result
        from qaoa_job.helpers import answer

        def main():
            save_job_result({"answer": answer()})
        """,
    )
    _write(tmp_path, "qaoa_job/helpers.py", "def answer():\n    return 42\n")

    job = SimulatedJob.create(
        device=LOCAL, source_module=package, entry_point="qaoa_job.train:main"
    )
    assert job.result() == {"answer": 42}

    # The unqualified form is what Braket rejects for a directory source.
    with pytest.raises(ValueError, match="Entry point module was not found: train"):
        SimulatedJob.create(device=LOCAL, source_module=package, entry_point="train:main")


def test_an_entry_point_outside_the_source_is_refused(script):
    with pytest.raises(ValueError, match="Entry point module was not found: other"):
        SimulatedJob.create(device=LOCAL, source_module=script, entry_point="other:main")


def test_a_missing_function_fails_the_job_not_create(script):
    job = SimulatedJob.create(device=LOCAL, source_module=script, entry_point="algo:nope")
    assert _poll(job)[-1] == "FAILED"
    assert "not a function" in job.metadata()["failureReason"]


def test_editing_the_script_and_running_again_runs_the_new_code(tmp_path):
    path = _write(
        tmp_path,
        "edit.py",
        "from braket.jobs import save_job_result\ndef main():\n    save_job_result({'v': 1})\n",
    )
    first = SimulatedJob.create(device=LOCAL, source_module=path, entry_point="edit:main")
    assert first.result() == {"v": 1}
    path.write_text(path.read_text().replace("'v': 1", "'v': 2"))
    second = SimulatedJob.create(device=LOCAL, source_module=path, entry_point="edit:main")
    assert second.result() == {"v": 2}


# ---------------------------------------------------------------------------
# Failure, and resuming from a checkpoint
# ---------------------------------------------------------------------------


def test_a_script_that_raises_fails_the_job_and_keeps_its_logs(script, capsys):
    job = SimulatedJob.create(
        device=LOCAL,
        source_module=script,
        entry_point="algo:main",
        job_name="reclaimed",
        hyperparameters={"iterations": 6, "fail_at": 2},
    )
    assert _poll(job) == ["QUEUED", "RUNNING", "FAILED"]
    assert job.metadata()["failureReason"] == "RuntimeError: instance reclaimed"
    with pytest.raises(RuntimeError, match="instance reclaimed"):
        job.result()
    # Metrics logged before the failure survive it, as CloudWatch's would.
    assert job.metrics()["iteration_number"] == [0.0, 1.0, 2.0]
    capsys.readouterr()
    job.logs()
    logs = capsys.readouterr().out
    assert "Traceback (most recent call last)" in logs and "instance reclaimed" in logs


def test_a_new_job_resumes_from_an_earlier_jobs_checkpoint(script):
    failed = SimulatedJob.create(
        device=LOCAL,
        source_module=script,
        entry_point="algo:main",
        job_name="attempt-1",
        hyperparameters={"iterations": 6, "fail_at": 2},
    )
    assert _poll(failed)[-1] == "FAILED"

    resumed = SimulatedJob.create(
        device=LOCAL,
        source_module=script,
        entry_point="algo:main",
        job_name="attempt-2",
        hyperparameters={"iterations": 6, "resume_from": "attempt-1"},
        copy_checkpoints_from_job=failed.arn,
    )
    assert resumed.result()["iterations"] == 6
    # It did iterations 3, 4 and 5 only: the first three were not repeated.
    assert resumed.metrics()["iteration_number"] == [3.0, 4.0, 5.0]


def test_without_copying_checkpoints_the_earlier_jobs_state_is_not_there(script):
    failed = SimulatedJob.create(
        device=LOCAL,
        source_module=script,
        entry_point="algo:main",
        job_name="alone-1",
        hyperparameters={"fail_at": 0},
    )
    assert _poll(failed)[-1] == "FAILED"
    fresh = SimulatedJob.create(
        device=LOCAL,
        source_module=script,
        entry_point="algo:main",
        job_name="alone-2",
        hyperparameters={"resume_from": "alone-1"},
    )
    assert _poll(fresh)[-1] == "FAILED"
    assert "FileNotFoundError" in fresh.metadata()["failureReason"]


def test_copying_checkpoints_from_an_unknown_job_is_refused(script):
    with pytest.raises(ValueError, match="No simulated job has the arn"):
        SimulatedJob.create(
            device=LOCAL, source_module=script, copy_checkpoints_from_job="local:job/never"
        )


def test_sys_exit_zero_completes_and_nonzero_fails(tmp_path):
    ok = _write(tmp_path, "exit0.py", "import sys\ndef main():\n    sys.exit(0)\n")
    bad = _write(tmp_path, "exit3.py", "import sys\ndef main():\n    sys.exit(3)\n")
    assert (
        _poll(SimulatedJob.create(device=LOCAL, source_module=ok, entry_point="exit0:main"))[-1]
        == "COMPLETED"
    )
    job = SimulatedJob.create(device=LOCAL, source_module=bad, entry_point="exit3:main")
    assert _poll(job)[-1] == "FAILED"
    assert "exited with code 3" in job.metadata()["failureReason"]


# ---------------------------------------------------------------------------
# What a simulated job refuses, and what it only records
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "device",
    [
        "arn:aws:braket:::device/quantum-simulator/amazon/sv1",
        "arn:aws:braket:eu-north-1::device/qpu/iqm/Garnet",
    ],
)
def test_an_aws_device_is_refused_with_a_reason(script, device):
    with pytest.raises(ValueError, match="cannot reach"):
        SimulatedJob.create(device=device, source_module=script)


def test_a_missing_source_is_refused(tmp_path):
    with pytest.raises(ValueError, match="Source module not found"):
        SimulatedJob.create(device=LOCAL, source_module=tmp_path / "missing.py")


def test_an_argument_the_real_create_does_not_have_is_a_type_error(script):
    with pytest.raises(TypeError, match="unexpected arguments"):
        SimulatedJob.create(device=LOCAL, source_module=script, retries=3)


def test_every_real_create_argument_is_accepted(script):
    """A create(...) call can be pasted between AwsQuantumJob and SimulatedJob."""
    import inspect

    from braket.aws import AwsQuantumJob

    real = set(inspect.signature(AwsQuantumJob.create).parameters)
    ours = set(inspect.signature(SimulatedJob.create).parameters) - {"aws_only"}
    from lib.jobs.simulated import _RECORDED_ONLY

    assert real == ours | set(_RECORDED_ONLY)


def test_aws_only_arguments_are_recorded_not_enforced(script):
    from braket.jobs.config import CheckpointConfig, InstanceConfig, StoppingCondition

    job = SimulatedJob.create(
        device=LOCAL,
        source_module=script,
        entry_point="algo:main",
        instance_config=InstanceConfig(instanceType="ml.m5.large"),
        stopping_condition=StoppingCondition(maxRuntimeInSeconds=1),
        checkpoint_config=CheckpointConfig(s3Uri="s3://bucket/ckpt"),
        tags={"team": "learn"},
    )
    meta = job.metadata()
    assert meta["simulated"] is True
    assert meta["stoppingCondition"]["maxRuntimeInSeconds"] == 1
    assert meta["checkpointConfig"]["s3Uri"] == "s3://bucket/ckpt"
    assert meta["instance_config"]["instanceType"] == "ml.m5.large"
    assert meta["tags"] == {"team": "learn"}
    assert job.result()["iterations"] == 3  # ran to the end regardless


def test_metadata_describes_the_job(script):
    before = time.time()
    job = SimulatedJob.create(
        device=LOCAL,
        source_module=script,
        entry_point="algo:main",
        job_name="described",
        hyperparameters={"iterations": 1},
    )
    job.result()
    meta = job.metadata()
    assert meta["jobName"] == "described" and meta["jobArn"] == job.arn
    assert meta["status"] == "COMPLETED" and meta["failureReason"] is None
    assert meta["deviceConfig"] == {"device": LOCAL}
    assert meta["algorithmSpecification"]["entryPoint"] == "algo:main"
    assert meta["hyperParameters"] == {"iterations": "1"}
    assert before <= meta["createdAt"] <= meta["startedAt"] <= meta["endedAt"]


# ---------------------------------------------------------------------------
# Metrics parsing: the shape the real service returns
# ---------------------------------------------------------------------------


def test_parse_metrics_matches_the_real_parser():
    from braket.jobs.metrics_data.definitions import MetricStatistic, MetricType
    from braket.jobs.metrics_data.log_metrics_parser import LogMetricsParser

    lines = [
        "Metrics - timestamp=1700000000.5; energy=-0.5; iteration_number=0;",
        "an ordinary log line",
        "Metrics - timestamp=1700000001.5; energy=-0.7; iteration_number=1;",
        "Metrics - timestamp=1700000002.5; stopped_early=1.0; iteration_number=1;",
        "Metrics - timestamp=1700000003.5; p11=0.25;",
    ]
    real = LogMetricsParser()
    for i, line in enumerate(lines):
        real.parse_log_message(float(i), line)
    expected = real.get_parsed_metrics(MetricType.TIMESTAMP, MetricStatistic.MAX)
    assert parse_metrics("\n".join(lines)) == expected


def test_parse_metrics_ignores_everything_that_is_not_a_metric_line():
    assert parse_metrics("") == {}
    assert parse_metrics("energy=-0.5;\nresumed at 3\n") == {}


# ---------------------------------------------------------------------------
# run_entry_point: `python script.py`, in this process
# ---------------------------------------------------------------------------


def test_run_entry_point_reports_like_a_subprocess(tmp_path):
    path = _write(
        tmp_path,
        "hello.py",
        """
        import os
        if __name__ == "__main__":
            print("shots:", os.environ.get("SHOTS", "unset"))
        """,
    )
    run = run_entry_point(path, env={"SHOTS": "500"})
    assert (run.returncode, run.stdout, run.stderr) == (0, "shots: 500\n", "")
    assert "SHOTS" not in os.environ  # the variable did not leak


def test_run_entry_point_reports_a_crash_with_its_traceback(tmp_path):
    path = _write(tmp_path, "boom.py", "raise ValueError('bad angle')\n")
    run = run_entry_point(path)
    assert run.returncode == 1
    assert "ValueError: bad angle" in run.stderr


@pytest.mark.parametrize("code,expected", [("0", 0), ("3", 3), ("None", 0), ("'fatal'", 1)])
def test_run_entry_point_honours_sys_exit(tmp_path, code, expected):
    path = _write(tmp_path, "exits.py", f"import sys\nsys.exit({code})\n")
    assert run_entry_point(path).returncode == expected
