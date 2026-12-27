"""Run a Braket Hybrid Job's algorithm script without AWS.

``SimulatedJob`` takes the arguments ``AwsQuantumJob.create`` takes and runs
the entry point in this Python process, with the environment a real job
container provides. ``run_entry_point`` runs a script file the way
``python script.py`` would. ``task_meter`` counts the tasks a script submits
and can cut it off partway. ``rehearse_on_hardware`` shows which AWS device a
script would open, and sends nothing. All four work on a laptop and in the
browser lab.
"""

from lib.jobs.meter import task_meter
from lib.jobs.rehearsal import HardwareRehearsal, rehearse_on_hardware
from lib.jobs.simulated import SimulatedJob, run_entry_point

__all__ = [
    "HardwareRehearsal",
    "SimulatedJob",
    "rehearse_on_hardware",
    "run_entry_point",
    "task_meter",
]
