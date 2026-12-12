"""A stand-in for the Braket Hybrid Jobs service, for learning and for testing a script.

What a real hybrid job is
-------------------------
``AwsQuantumJob.create(...)`` uploads an algorithm script, starts a classical
instance on AWS, and runs the script there with priority access to a quantum
device. The script reaches the job through a small contract:

* environment variables that say which job this is and where to read and write
  (``AMZN_BRAKET_JOB_NAME``, ``AMZN_BRAKET_DEVICE_ARN``,
  ``AMZN_BRAKET_JOB_RESULTS_DIR``, ``AMZN_BRAKET_CHECKPOINT_DIR``,
  ``AMZN_BRAKET_HP_FILE``);
* ``save_job_result`` and ``save_job_checkpoint``, which write JSON files to
  those directories;
* ``log_metric``, which prints a line the service later parses out of the logs.

What this module does
---------------------
``SimulatedJob`` provides that same contract in the current Python process:
it creates the directories, writes the hyperparameter file, sets the
environment variables, imports the entry point the way Braket resolves it,
runs it, captures what it prints, and reads back the files it wrote. A script
that runs here runs unchanged as a real job, and a script that would fail as a
real job (a hyperparameter read from the wrong place, an entry point Braket
cannot import) fails here the same way.

What it does NOT do
-------------------
There is no instance, no queue and no bill, and it cannot reach a device on
AWS: ``device`` must be a ``local:`` one. ``QUEUED`` and ``RUNNING`` are not
waited through; each ``state()`` call moves the job one step, so a polling
loop sees the real sequence without the real wait. The script runs to the end
in this process, so ``stopping_condition`` is recorded and not enforced.

It imports nothing from ``braket``, so it behaves the same under the real SDK
and under the browser stand-in.
"""

from __future__ import annotations

import contextlib
import importlib
import inspect
import io
import json
import os
import re
import runpy
import shutil
import sys
import tempfile
import time
import traceback
from dataclasses import asdict, dataclass, is_dataclass
from pathlib import Path
from typing import Any

__all__ = ["SimulatedJob", "run_entry_point", "parse_metrics"]

# Arguments AwsQuantumJob.create accepts that describe AWS resources. A
# simulated job has none of those resources, so they are kept in metadata()
# for the record and otherwise ignored, which lets a create(...) call be
# pasted between the two without editing.
_RECORDED_ONLY = (
    "image_uri",
    "code_location",
    "role_arn",
    "input_data",
    "instance_config",
    "distribution",
    "output_data_config",
    "aws_session",
    "tags",
    "logger",
    "quiet",
    "reservation_arn",
)

_METRIC_LINE = "Metrics - "
_METRIC_FIELD = re.compile(r"(\w+)\s*=\s*([^;]+)\s*;")


def parse_metrics(log_text: str) -> dict[str, list[Any]]:
    """Turn a job's log text into the table ``AwsQuantumJob.metrics()`` returns.

    ``log_metric`` only prints: a line such as
    ``Metrics - timestamp=1700000000.5; energy=-0.5; iteration_number=3;``.
    The service finds those lines in the job's logs and builds a table with one
    row per line and one column per name, ``None`` where a row has no value for
    a column. This does the same, so the result has the real shape::

        {"timestamp": [...], "energy": [...], "iteration_number": [...]}
    """
    rows: list[dict[str, float]] = []
    for line in log_text.splitlines():
        if _METRIC_LINE not in line:
            continue
        row: dict[str, float] = {}
        for name, raw in _METRIC_FIELD.findall(line.split(_METRIC_LINE, 1)[1]):
            try:
                row[name] = float(raw)
            except ValueError:
                continue  # not a number: not a metric
        if "timestamp" in row:
            rows.append(row)
    columns: dict[str, list[Any]] = {}
    for row in rows:
        for name in row:
            columns.setdefault(name, [])
    for row in rows:
        for name, values in columns.items():
            values.append(row.get(name))
    return columns


@contextlib.contextmanager
def _environment(values: dict[str, str]):
    """Set environment variables for the duration of a run, then restore them."""
    previous = {key: os.environ.get(key) for key in values}
    os.environ.update(values)
    try:
        yield
    finally:
        for key, old in previous.items():
            if old is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = old


class _Tee(io.TextIOBase):
    """Write to a buffer and, optionally, through to the real stream as well."""

    def __init__(self, buffer: io.StringIO, through: Any | None) -> None:
        self._buffer = buffer
        self._through = through

    def write(self, text: str) -> int:
        self._buffer.write(text)
        if self._through is not None:
            self._through.write(text)
        return len(text)

    def flush(self) -> None:
        if self._through is not None:
            self._through.flush()


def _forget_modules(top_level: str) -> None:
    """Drop a module and its submodules from the import cache.

    A learner edits the entry point and runs the job again; without this the
    second run would execute the first run's code.
    """
    for name in list(sys.modules):
        if name == top_level or name.startswith(top_level + "."):
            del sys.modules[name]


@dataclass
class EntryPointRun:
    """The outcome of ``run_entry_point``, shaped like ``subprocess.CompletedProcess``."""

    returncode: int
    stdout: str
    stderr: str


def run_entry_point(path: str | os.PathLike, env: dict[str, str] | None = None) -> EntryPointRun:
    """Run a script file as ``python <path>`` would, in this process.

    Use it to check an algorithm script before making it a job. It is the
    in-process equivalent of::

        subprocess.run([sys.executable, path], capture_output=True, text=True, env={...})

    which a browser kernel cannot do, because it has no second process to start.

    Args:
        path: The script to run. Its ``if __name__ == "__main__":`` block executes.
        env: Environment variables to set for the run. They are ADDED to the
            current environment and removed again afterwards.

    Returns:
        ``returncode`` (0 on success, 1 if the script raised, or the code it
        passed to ``sys.exit``), with everything it printed in ``stdout`` and
        any traceback in ``stderr``.
    """
    out, err = io.StringIO(), io.StringIO()
    code = 0
    with _environment(dict(env or {})):
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            try:
                runpy.run_path(str(path), run_name="__main__")
            except SystemExit as exit_:
                if exit_.code is None:
                    code = 0
                elif isinstance(exit_.code, int):
                    code = exit_.code
                else:
                    print(exit_.code, file=sys.stderr)
                    code = 1
            except Exception:
                traceback.print_exc()
                code = 1
    return EntryPointRun(code, out.getvalue(), err.getvalue())


def _plain(value: Any) -> Any:
    """A config object as plain data, for metadata()."""
    if is_dataclass(value) and not isinstance(value, type):
        return asdict(value)
    if hasattr(value, "dict") and callable(value.dict):  # the real SDK's pydantic configs
        return value.dict()
    return value


class SimulatedJob:
    """A hybrid job that runs in this process. See the module docstring.

    Create one with :meth:`create`, which takes ``AwsQuantumJob.create``'s
    arguments, and use it as you would the real job object: ``state()``,
    ``result()``, ``metrics()``, ``logs()``, ``cancel()``, ``metadata()``,
    ``arn`` and ``name``.
    """

    TERMINAL_STATES = frozenset({"COMPLETED", "FAILED", "CANCELLED"})

    # arn -> job, so a later job can copy an earlier one's checkpoints.
    _registry: dict[str, SimulatedJob] = {}

    def __init__(self) -> None:
        raise TypeError("create a job with SimulatedJob.create(...)")

    # ----- creation -----

    @classmethod
    def create(
        cls,
        device: str,
        source_module: str | os.PathLike,
        entry_point: str | None = None,
        job_name: str | None = None,
        wait_until_complete: bool = False,
        hyperparameters: dict[str, Any] | None = None,
        stopping_condition: Any = None,
        copy_checkpoints_from_job: str | None = None,
        checkpoint_config: Any = None,
        **aws_only: Any,
    ) -> SimulatedJob:
        """Create a simulated job. Arguments mean what they mean on ``AwsQuantumJob.create``.

        Args:
            device: The device the script should use. Must start with
                ``local:`` (for example ``"local:braket/braket.local.qubit"``):
                a simulated job cannot reach AWS. The script receives it in
                ``AMZN_BRAKET_DEVICE_ARN``.
            source_module: The script file, or a directory holding the code.
            entry_point: ``"module:function"`` to call a function, or
                ``"module"`` to run a module as a script. The module must be
                importable from the directory that CONTAINS ``source_module``,
                as Braket requires: ``"script:main"`` for a file
                ``script.py``, ``"pkg.script:main"`` for a directory ``pkg``.
                Defaults to running ``source_module`` as a script.
            job_name: A name for the job. Defaults to
                ``braket-job-default-<milliseconds>``, as on Braket.
            wait_until_complete: Run the script now and print its logs as it
                goes, returning a finished job. Otherwise the job starts
                ``QUEUED`` and advances as you poll it.
            hyperparameters: Passed to the script through the file named by
                ``AMZN_BRAKET_HP_FILE``; read them with
                ``braket.jobs.get_hyperparameters()``. Values arrive as
                strings, as on Braket.
            stopping_condition: Recorded in ``metadata()``. NOT enforced:
                nothing here is billed, and the script runs to its end.
            copy_checkpoints_from_job: The ``arn`` of an earlier simulated job.
                Its checkpoint files are copied into this job's checkpoint
                directory before the script starts, so the script can resume
                with ``load_job_checkpoint(<that job's name>)``.
            checkpoint_config: Recorded in ``metadata()``. Checkpoints are kept
                in a temporary directory, not in S3.
            **aws_only: Other ``AwsQuantumJob.create`` arguments (instance,
                role, tags and so on). Recorded and otherwise ignored.

        Raises:
            ValueError: If ``device`` is not a ``local:`` device, the source
                does not exist, the entry point cannot be found, or
                ``copy_checkpoints_from_job`` names no simulated job.
            TypeError: For an argument ``AwsQuantumJob.create`` does not have.
        """
        unknown = sorted(set(aws_only) - set(_RECORDED_ONLY))
        if unknown:
            raise TypeError(f"SimulatedJob.create() got unexpected arguments: {unknown}")
        if not isinstance(device, str) or not device.startswith("local:"):
            raise ValueError(
                f"A simulated job runs in this Python process and cannot reach {device!r}. "
                'Pass a local device such as "local:braket/braket.local.qubit". To use an '
                "AWS device, create the job with AwsQuantumJob.create and AWS credentials."
            )

        source = Path(source_module).resolve()
        if not source.exists():
            raise ValueError(f"Source module not found: {source_module}")
        module_name, _, function_name = (entry_point or source.stem).partition(":")
        cls._check_importable(source, module_name)

        previous = None
        if copy_checkpoints_from_job is not None:
            previous = cls._registry.get(copy_checkpoints_from_job)
            if previous is None:
                raise ValueError(
                    f"No simulated job has the arn {copy_checkpoints_from_job!r}. Pass the "
                    ".arn of an earlier SimulatedJob from this session."
                )

        job = object.__new__(cls)
        job._name = job_name or f"braket-job-default-{int(time.time() * 1000)}"
        job._device = device
        job._source = source
        job._module_name = module_name
        job._function_name = function_name or None
        job._hyperparameters = {str(k): str(v) for k, v in (hyperparameters or {}).items()}
        job._recorded = {
            "stoppingCondition": _plain(stopping_condition),
            "checkpointConfig": _plain(checkpoint_config),
            **{key: _plain(value) for key, value in aws_only.items() if key not in ("logger",)},
        }
        job._state = "QUEUED"
        job._queued_reported = False
        job._log = io.StringIO()
        job._failure: str | None = None
        job._created_at = time.time()
        job._started_at = job._ended_at = None

        job._workspace = Path(tempfile.mkdtemp(prefix="simulated-job-"))
        job._results_dir = job._workspace / "results"
        job._checkpoint_dir = job._workspace / "checkpoints"
        job._input_dir = job._workspace / "input"
        for directory in (job._results_dir, job._checkpoint_dir, job._input_dir):
            directory.mkdir()
        job._hp_file = job._workspace / "hyperparameters.json"
        job._hp_file.write_text(json.dumps(job._hyperparameters), encoding="utf-8")
        if previous is not None:
            for checkpoint in previous._checkpoint_dir.glob("*.json"):
                shutil.copy2(checkpoint, job._checkpoint_dir / checkpoint.name)

        cls._registry[job.arn] = job
        if wait_until_complete:
            job._run(echo=True)
        return job

    @staticmethod
    def _check_importable(source: Path, module_name: str) -> None:
        """Apply Braket's entry-point rule: importable from the source's parent."""
        relative = Path(*module_name.split("."))
        parent = source.parent
        as_file = parent / relative.with_suffix(".py")
        as_package = parent / relative / "__init__.py"
        inside = module_name.split(".")[0] == source.stem
        if not inside or not (as_file.is_file() or as_package.is_file()):
            expected = (
                f'"{source.stem}:<function>"'
                if source.is_file()
                else f'"{source.name}.<module>:<function>"'
            )
            raise ValueError(
                f"Entry point module was not found: {module_name}. Braket imports the entry "
                f"point from the directory that contains source_module, so for "
                f"{source.name!r} it looks like {expected}."
            )

    # ----- identity -----

    @property
    def name(self) -> str:
        """The job's name."""
        return self._name

    @property
    def arn(self) -> str:
        """An identifier for the job, in the form Braket uses for local jobs."""
        return f"local:job/{self._name}"

    # ----- lifecycle -----

    def state(self, use_cached_value: bool = False) -> str:
        """The job's state, advancing it one step per call.

        A real job sits in ``QUEUED`` and ``RUNNING`` for as long as they take.
        Here the first call reports ``QUEUED``, the next ``RUNNING``, and the
        one after that runs the script and reports how it ended, so a polling
        loop written for the real service sees every state in order.
        """
        if use_cached_value or self._state in self.TERMINAL_STATES:
            return self._state
        if self._state == "QUEUED":
            if not self._queued_reported:
                self._queued_reported = True
                return "QUEUED"
            self._state = "RUNNING"
            return "RUNNING"
        self._run(echo=False)  # RUNNING: do the work now
        return self._state

    def cancel(self) -> str:
        """Cancel a job that has not run yet. Returns the state, as Braket's does."""
        if self._state not in self.TERMINAL_STATES:
            self._state = "CANCELLED"
            self._ended_at = time.time()
        return self._state

    def result(self, *_poll_arguments: Any, **_poll_options: Any) -> dict[str, Any]:
        """What the script saved with ``save_job_result``, waiting for the job to finish.

        Raises:
            RuntimeError: If the job failed or was cancelled. The message
                carries the script's error; ``logs()`` has the full traceback.
        """
        if self._state not in self.TERMINAL_STATES:
            self._run(echo=False)
        if self._state == "FAILED":
            raise RuntimeError(f"Job {self._name} failed: {self._failure}")
        if self._state == "CANCELLED":
            raise RuntimeError(f"Job {self._name} was cancelled before it ran.")
        results_file = self._results_dir / "results.json"
        if not results_file.is_file():
            return {}  # the script never called save_job_result
        return json.loads(results_file.read_text(encoding="utf-8"))["dataDictionary"]

    def metrics(self, *_selection: Any, **_selection_options: Any) -> dict[str, list[Any]]:
        """The metrics the script logged so far, as a table of columns."""
        return parse_metrics(self._log.getvalue())

    def logs(self, wait: bool = False, poll_interval_seconds: int = 5) -> None:
        """Print everything the script has printed, as ``AwsQuantumJob.logs`` does."""
        if wait and self._state not in self.TERMINAL_STATES:
            self._run(echo=False)
        print(self._log.getvalue(), end="")

    def metadata(self, use_cached_value: bool = False) -> dict[str, Any]:
        """A description of the job, with the field names Braket uses where they apply."""
        return {
            "jobName": self._name,
            "jobArn": self.arn,
            "status": self._state,
            "simulated": True,
            "deviceConfig": {"device": self._device},
            "algorithmSpecification": {
                "sourceModule": str(self._source),
                "entryPoint": self._module_name
                + (f":{self._function_name}" if self._function_name else ""),
            },
            "hyperParameters": dict(self._hyperparameters),
            "failureReason": self._failure,
            "createdAt": self._created_at,
            "startedAt": self._started_at,
            "endedAt": self._ended_at,
            **self._recorded,
        }

    # ----- execution -----

    def _job_environment(self) -> dict[str, str]:
        """The variables a real job container sets for the script."""
        return {
            "AMZN_BRAKET_JOB_NAME": self._name,
            "AMZN_BRAKET_DEVICE_ARN": self._device,
            "AMZN_BRAKET_JOB_RESULTS_DIR": str(self._results_dir),
            "AMZN_BRAKET_CHECKPOINT_DIR": str(self._checkpoint_dir),
            "AMZN_BRAKET_INPUT_DIR": str(self._input_dir),
            "AMZN_BRAKET_HP_FILE": str(self._hp_file),
            "AMZN_BRAKET_SCRIPT_ENTRY_POINT": self._module_name
            + (f":{self._function_name}" if self._function_name else ""),
        }

    def _call_entry_point(self) -> None:
        top_level = self._module_name.split(".")[0]
        parent = str(self._source.parent)
        _forget_modules(top_level)
        importlib.invalidate_caches()
        sys.path.insert(0, parent)
        # No bytecode cache for the entry point. Python decides a cached .pyc is
        # current from the source's size and whole-second timestamp, so a quick
        # same-length edit ("lr = 0.1" to "lr = 0.5") would re-run the OLD code.
        # It also keeps __pycache__ out of the learner's folder.
        write_bytecode, sys.dont_write_bytecode = sys.dont_write_bytecode, True
        try:
            if self._function_name is None:
                runpy.run_module(self._module_name, run_name="__main__", alter_sys=False)
                return
            module = importlib.import_module(self._module_name)
            function = getattr(module, self._function_name, None)
            if not callable(function):
                raise AttributeError(
                    f"entry point {self._module_name}:{self._function_name} is not a function "
                    f"in {self._module_name}"
                )
            function(**self._bound_hyperparameters(function))
        finally:
            sys.dont_write_bytecode = write_bytecode
            with contextlib.suppress(ValueError):
                sys.path.remove(parent)
            _forget_modules(top_level)

    def _bound_hyperparameters(self, function: Any) -> dict[str, Any]:
        """Hyperparameters as keyword arguments, when the function declares them.

        A function with no parameters is called with none and reads its
        hyperparameters with ``get_hyperparameters()``. A function whose
        parameters match the hyperparameter names receives them, converted by
        its type annotations where it has any (they arrive as strings).
        """
        signature = inspect.signature(function)
        if not signature.parameters or not self._hyperparameters:
            return {}
        try:
            signature.bind(**self._hyperparameters)
        except TypeError:
            return {}
        converted: dict[str, Any] = {}
        for name, raw in self._hyperparameters.items():
            annotation = signature.parameters[name].annotation
            convert = annotation if annotation in (int, float, str) else str
            converted[name] = convert(raw)
        return converted

    def _run(self, echo: bool) -> None:
        """Run the entry point to the end and record how it went."""
        self._state = "RUNNING"
        self._started_at = time.time()
        stream = _Tee(self._log, sys.stdout if echo else None)
        try:
            with _environment(self._job_environment()), contextlib.redirect_stdout(stream):
                self._call_entry_point()
        except SystemExit as exit_:
            if exit_.code in (None, 0):
                self._state = "COMPLETED"
            else:
                self._failure = f"the script exited with code {exit_.code!r}"
                self._state = "FAILED"
        except Exception as error:
            self._failure = f"{type(error).__name__}: {error}"
            stream.write(traceback.format_exc())
            self._state = "FAILED"
        else:
            self._state = "COMPLETED"
        finally:
            self._ended_at = time.time()

    def __repr__(self) -> str:
        return f"SimulatedJob('arn':'{self.arn}')"
