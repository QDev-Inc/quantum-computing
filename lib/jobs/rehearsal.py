"""See which device a job script would open on hardware, without AWS.

A simulated job only accepts a ``local:`` device, so it cannot show what a
script does with a real one. That is the expensive half: a script that names
its own machine bills that machine, whatever the job was created with. ::

    seen = rehearse_on_hardware("job.py", device=qpu_arn, hyperparameters={...})

    seen.opened        # the ARNs the script asked for, in order
    seen.circuits      # the first circuit it tried to send, if it got that far
    seen.local_tasks   # tasks it ran on LocalSimulator instead

``braket.aws.AwsDevice`` is replaced by a stand-in for the length of the call.
The stand-in raises on the first ``run``, so the script always stops there.
"""

from __future__ import annotations

import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from unittest import mock

from lib.jobs.meter import task_meter
from lib.jobs.simulated import SimulatedJob

__all__ = ["HardwareRehearsal", "rehearse_on_hardware"]


@dataclass
class HardwareRehearsal:
    """What a script did when its job was created with a hardware device."""

    opened: list[str] = field(default_factory=list)
    circuits: list[Any] = field(default_factory=list)
    local_tasks: int = 0
    stopped_by: str | None = None


def rehearse_on_hardware(
    source_module: str | Path,
    device: str,
    hyperparameters: dict[str, Any] | None = None,
    entry_point: str | None = None,
) -> HardwareRehearsal:
    """Run a job script up to its first hardware task, and note what it opened.

    Args:
        source_module: The script file, as for ``SimulatedJob.create``.
        device: The ARN the script finds in ``AMZN_BRAKET_DEVICE_ARN``.
        hyperparameters: As for ``SimulatedJob.create``.
        entry_point: As for ``SimulatedJob.create``.

    Returns:
        What the script opened and tried to send. Nothing reaches AWS.
        ``stopped_by`` is the error that ended the script, or ``None``.
    """
    import braket.aws

    seen = HardwareRehearsal()

    class StandInDevice:
        def __init__(self, arn: str, *_args: Any, **_kwargs: Any) -> None:
            self.arn = str(arn)
            seen.opened.append(self.arn)

        def run(self, circuit: Any, *_args: Any, **_kwargs: Any) -> None:
            seen.circuits.append(circuit)
            raise RuntimeError(f"rehearsal: a task for {self.arn} was not sent")

    job = SimulatedJob.create(
        device="local:rehearsal",
        source_module=source_module,
        entry_point=entry_point,
        hyperparameters=hyperparameters,
    )
    job._device = device
    # The class is importable from both places under the real SDK.
    places = [braket.aws, sys.modules.get("braket.aws.aws_device")]
    patches = [mock.patch.object(m, "AwsDevice", StandInDevice) for m in places if m is not None]
    for patch in patches:
        patch.start()
    try:
        with task_meter() as meter:
            job._run(echo=False)
    finally:
        for patch in patches:
            patch.stop()
    seen.local_tasks = meter.count
    seen.stopped_by = job.metadata()["failureReason"]
    return seen
