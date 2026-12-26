"""Count a script's quantum tasks on the free simulator, and cut it off partway.

On hardware every ``device.run(...)`` is one task with its own fee, and a job
can die between any two of them. ``task_meter`` shows both on the local
simulator, without changing the script::

    with task_meter(stop_after=40) as meter:
        job = SimulatedJob.create(..., wait_until_complete=True)

    job.state()    # "FAILED": the 41st task raised
    meter.count    # 40

It works on any code that calls ``LocalSimulator().run(...)``, under the real
SDK and under the browser stand-in.
"""

from __future__ import annotations

import contextlib
from collections.abc import Iterator
from dataclasses import dataclass

__all__ = ["TaskMeter", "task_meter"]


@dataclass
class TaskMeter:
    """How many tasks have run since the meter started."""

    count: int = 0


@contextlib.contextmanager
def task_meter(stop_after: int | None = None) -> Iterator[TaskMeter]:
    """Count every ``LocalSimulator.run`` call inside the ``with`` block.

    Args:
        stop_after: Let this many tasks run, then make every later one raise
            ``RuntimeError``, as if the instance had been taken away. ``None``
            only counts.
    """
    if stop_after is not None and stop_after < 0:
        raise ValueError(f"stop_after must be zero or more (got {stop_after})")

    from braket.devices import LocalSimulator

    meter = TaskMeter()
    original = LocalSimulator.run

    def metered(self, *args, **kwargs):
        if stop_after is not None and meter.count >= stop_after:
            raise RuntimeError(f"instance lost after {stop_after} tasks")
        meter.count += 1
        return original(self, *args, **kwargs)

    LocalSimulator.run = metered
    try:
        yield meter
    finally:
        LocalSimulator.run = original
