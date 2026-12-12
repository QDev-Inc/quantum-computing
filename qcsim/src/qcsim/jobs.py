"""The part of ``braket.jobs`` an algorithm script uses, for the browser.

A Braket Hybrid Job runs an ordinary Python script inside a managed container.
The script talks to the job through a small contract: environment variables
that say where things are, and helper functions that write to those places.
This module is that contract, re-implemented so the same script runs under
Pyodide, where the real SDK cannot be installed.

Every function reads the same environment variables, writes the same files in
the same JSON format, and prints the same lines as the real SDK (checked in
``tests/test_qcsim_jobs_parity.py``). Outside a job the variables are unset
and the helpers fall back to the working directory, as the real ones do.

What is NOT here is the job service itself: ``AwsQuantumJob.create`` needs an
AWS account (see ``qcsim.aws``). ``lib.jobs.SimulatedJob`` plays that part,
in the browser and on a laptop alike.
"""

from __future__ import annotations

import json
import os
import time
from dataclasses import dataclass
from typing import Any

_SCHEMA_HEADER = {"name": "braket.jobs_data.persisted_job_data", "version": "1"}
_PLAINTEXT = "plaintext"


# ----- environment: where the job put things -----


def get_job_name() -> str:
    """The name of the running job, or ``""`` outside one."""
    return os.getenv("AMZN_BRAKET_JOB_NAME", "")


def get_job_device_arn() -> str:
    """The device the job was created with, or ``"local:none/none"`` outside one."""
    return os.getenv("AMZN_BRAKET_DEVICE_ARN", "local:none/none")


def get_input_data_dir(channel: str = "input") -> str:
    """The directory holding an input channel's data."""
    input_dir = os.getenv("AMZN_BRAKET_INPUT_DIR", ".")
    return f"{input_dir}/{channel}" if input_dir != "." else input_dir


def get_results_dir() -> str:
    """The directory ``save_job_result`` writes to."""
    return os.getenv("AMZN_BRAKET_JOB_RESULTS_DIR", ".")


def get_checkpoint_dir() -> str:
    """The directory checkpoints are written to and read from."""
    return os.getenv("AMZN_BRAKET_CHECKPOINT_DIR", ".")


def get_hyperparameters() -> dict[str, str]:
    """The job's hyperparameters. Values are strings, as Braket delivers them."""
    hp_file = os.getenv("AMZN_BRAKET_HP_FILE")
    if hp_file:
        with open(hp_file, encoding="utf-8") as f:
            return json.load(f)
    return {}


# ----- persistence: results and checkpoints -----


def _dump(data: dict[str, Any]) -> str:
    return json.dumps(
        {"braketSchemaHeader": _SCHEMA_HEADER, "dataDictionary": data, "dataFormat": _PLAINTEXT}
    )


def _load(path: str) -> dict[str, Any]:
    with open(path, encoding="utf-8") as f:
        persisted = json.load(f)
    if persisted.get("dataFormat", _PLAINTEXT) != _PLAINTEXT:
        raise RuntimeError(
            "qcsim reads plaintext job data only; this file was written with "
            f"dataFormat={persisted.get('dataFormat')!r}"
        )
    return persisted["dataDictionary"]


def _checkpoint_path(job_name: str, suffix: str) -> str:
    directory = get_checkpoint_dir()
    return f"{directory}/{job_name}_{suffix}.json" if suffix else f"{directory}/{job_name}.json"


def save_job_checkpoint(checkpoint_data: dict[str, Any], checkpoint_file_suffix: str = "") -> None:
    """Write a checkpoint for the running job.

    The file is ``<checkpoint dir>/<job name>.json`` (with ``_<suffix>`` before
    the extension when a suffix is given). Values must be JSON-serialisable:
    convert a numpy array with ``.tolist()`` first.

    Raises:
        ValueError: If ``checkpoint_data`` is empty.
    """
    if not checkpoint_data:
        raise ValueError("The checkpoint_data argument cannot be empty.")
    path = _checkpoint_path(get_job_name(), checkpoint_file_suffix)
    with open(path, "w", encoding="utf-8") as f:
        f.write(_dump(checkpoint_data))


def load_job_checkpoint(
    job_name: str | None = None, checkpoint_file_suffix: str = ""
) -> dict[str, Any]:
    """Read a checkpoint: the running job's own, or another job's by name.

    Raises:
        FileNotFoundError: If that job has saved no such checkpoint here.
    """
    return _load(_checkpoint_path(job_name or get_job_name(), checkpoint_file_suffix))


def load_job_result(filename: str | None = None) -> dict[str, Any]:
    """Read what ``save_job_result`` has written so far, or ``{}`` if nothing."""
    path = filename or f"{get_results_dir()}/results.json"
    try:
        return _load(str(path))
    except FileNotFoundError:
        return {}


def save_job_result(result_data: dict[str, Any] | Any) -> None:
    """Save the job's result to ``<results dir>/results.json``.

    A value that is not a dict is wrapped as ``{"result": value}``. Calling it
    again merges into what is already saved, as the real SDK does.
    """
    if not isinstance(result_data, dict):
        result_data = {"result": result_data}
    merged = {**load_job_result(), **result_data}
    with open(f"{get_results_dir()}/results.json", "w", encoding="utf-8") as f:
        f.write(_dump(merged))


# ----- metrics -----


def log_metric(
    metric_name: str,
    value: float,
    timestamp: float | None = None,
    iteration_number: int | None = None,
) -> None:
    """Record one metric value by printing it in the format Braket scans logs for.

    That is all the real function does too: a job's metrics are parsed back
    out of its log lines. Each line reads
    ``Metrics - timestamp=<t>; <name>=<value>; iteration_number=<i>;``.
    """
    logged_timestamp = timestamp or time.time()
    line = f"Metrics - timestamp={logged_timestamp}; {metric_name}={value};"
    if iteration_number is not None:
        line += f" iteration_number={iteration_number};"
    print(line)


# ----- configuration records -----


@dataclass
class CheckpointConfig:
    """Where a job keeps its checkpoints: a local path, synced to an S3 location."""

    localPath: str = "/opt/jobs/checkpoints"  # noqa: N815 - Braket's field name
    s3Uri: str | None = None  # noqa: N815


@dataclass
class InstanceConfig:
    """The classical instance a job runs on."""

    instanceType: str = "ml.m5.large"  # noqa: N815
    volumeSizeInGb: int = 30  # noqa: N815
    instanceCount: int = 1  # noqa: N815


@dataclass
class OutputDataConfig:
    """Where a job's results are stored."""

    s3Path: str | None = None  # noqa: N815
    kmsKeyId: str | None = None  # noqa: N815


@dataclass
class StoppingCondition:
    """The longest a job may run before Braket stops it."""

    maxRuntimeInSeconds: int = 5 * 24 * 60 * 60  # noqa: N815


@dataclass
class S3DataSourceConfig:
    """An input-data channel stored in S3."""

    s3_data: str = ""
    content_type: str | None = None


__all__ = [
    "CheckpointConfig",
    "InstanceConfig",
    "OutputDataConfig",
    "S3DataSourceConfig",
    "StoppingCondition",
    "get_checkpoint_dir",
    "get_hyperparameters",
    "get_input_data_dir",
    "get_job_device_arn",
    "get_job_name",
    "get_results_dir",
    "load_job_checkpoint",
    "load_job_result",
    "log_metric",
    "save_job_checkpoint",
    "save_job_result",
]
