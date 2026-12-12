"""Run a Braket Hybrid Job's algorithm script without AWS.

``SimulatedJob`` takes the arguments ``AwsQuantumJob.create`` takes and runs
the entry point in this Python process, with the environment a real job
container provides. ``run_entry_point`` runs a script file the way
``python script.py`` would. Both work on a laptop and in the browser lab.
"""

from lib.jobs.simulated import SimulatedJob, run_entry_point

__all__ = ["SimulatedJob", "run_entry_point"]
