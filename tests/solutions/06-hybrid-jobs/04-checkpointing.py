"""Canonical solutions for 06-hybrid-jobs/notebooks/04-checkpointing.ipynb.

Executed by tests/test_exercise_checks.py inside the notebook's namespace,
directly before each exercise's check cell.
"""

SOLUTIONS = {
    1: """
_MOMENTUM = 0.8
_MOM_LR = 0.3


def _momentum_run(n_iters, fail_at=None, ckpt=None):
    if ckpt is not None and os.path.exists(ckpt):
        with open(ckpt) as _f:
            _d = json.load(_f)
        _start = _d["iteration"] + 1
        _p = np.array(_d["params"])
        _v = np.array(_d["velocity"])
    else:
        _start, _p, _v = 0, INITIAL_PARAMS.copy(), np.zeros(2)
    for _it in range(_start, n_iters):
        _v = _MOMENTUM * _v - _MOM_LR * fd_gradient(_p)
        _p = _p + _v
        if ckpt is not None and _it % CHECKPOINT_EVERY == 0:
            with open(ckpt, "w") as _f:
                json.dump({"iteration": _it, "params": _p.tolist(), "velocity": _v.tolist()}, _f)
        if fail_at is not None and _it == fail_at:
            with open(ckpt, "w") as _f:
                json.dump({"iteration": _it, "params": _p.tolist(), "velocity": _v.tolist()}, _f)
            raise SimulatedFailure(f"instance reclaimed at iteration {_it}")
    return _p


momentum_ref_params = _momentum_run(N_ITERS)

_mom_ckpt = os.path.join(tempfile.mkdtemp(prefix="mom_ckpt_"), "checkpoint.json")
try:
    _momentum_run(N_ITERS, fail_at=12, ckpt=_mom_ckpt)
except SimulatedFailure:
    pass
momentum_resumed_params = _momentum_run(N_ITERS, ckpt=_mom_ckpt)
""",
    2: """
if os.path.exists(CKPT_PATH):
    os.remove(CKPT_PATH)

twofail_failures = 0
try:
    run_recoverable(N_ITERS, fail_at=8)
except SimulatedFailure:
    twofail_failures += 1
try:
    run_recoverable(N_ITERS, fail_at=15)
except SimulatedFailure:
    twofail_failures += 1
twofail_params, _twofail_best = run_recoverable(N_ITERS)
""",
    3: """
def _save_checkpoint_atomic(path, data):
    _tmp = path + ".tmp"
    with open(_tmp, "w") as _f:
        json.dump(data, _f)
    os.replace(_tmp, path)


atomic_ckpt = os.path.join(tempfile.mkdtemp(prefix="atomic_ckpt_"), "checkpoint.json")

# 1. Persist a known-good checkpoint atomically.
_save_checkpoint_atomic(
    atomic_ckpt, {"iteration": 9, "params": ref_params.tolist(), "best_cut": ref_final_cut}
)

# 2. Simulate a crash mid-write: partial bytes land in the .tmp file, and the
#    live file is never replaced -- so it stays the last good checkpoint.
with open(atomic_ckpt + ".tmp", "w") as _f:
    _f.write('{"iteration": 14, "par')

# 3. The live checkpoint still parses cleanly.
with open(atomic_ckpt) as _f:
    recovered_state = json.load(_f)
""",
    4: """
_mc_trials = 4000
_mc_totals = []
for _k in intervals:
    _fails = rng.integers(0, n, size=_mc_trials)
    _wasted = (_fails % _k) * iter_cost
    _io = np.ceil(n / _k) * ckpt_io_cost
    _mc_totals.append(_wasted.mean() + _io)
mc_overhead = np.array(_mc_totals)
mc_best = int(intervals[int(np.argmin(mc_overhead))])
""",
    5: """
spent_tasks = 61 * (1 + 2 * 4)  # steps 0 to 60; one energy, then two per angle
spent_dollars = spent_tasks * (0.30 + 1000 * 0.00145)

repaired_script = r'''
import os

import numpy as np
from braket.circuits import Circuit
from braket.devices import LocalSimulator
from braket.jobs import (
    get_hyperparameters,
    load_job_checkpoint,
    save_job_checkpoint,
    save_job_result,
)
from braket.jobs.metrics import log_metric

TASKS_PER_STEP = 1 + 2 * 4      # one energy, then two evaluations per angle


def get_device(arn):
    if arn.startswith("local:"):
        return LocalSimulator()
    from braket.aws import AwsDevice
    return AwsDevice(arn)


def main():
    hp = get_hyperparameters()                        # strings, so convert
    steps = int(hp["steps"])
    shots = int(hp["shots"])
    seed = int(hp["seed"])
    max_tasks = int(hp["max_tasks"])
    learning_rate = float(hp.get("learning_rate", "0.4"))
    resume_from = hp.get("resume_from")

    arn = os.environ["AMZN_BRAKET_DEVICE_ARN"]        # the device chosen at creation
    device = get_device(arn)

    if resume_from:
        state = load_job_checkpoint(resume_from)
        start, tasks = state["step"] + 1, state["tasks"]
        angles, energy_now = np.array(state["angles"]), state["energy"]
    else:
        start, tasks, energy_now = 0, 0, None
        angles = np.random.default_rng(seed).uniform(0, 2 * np.pi, 4)

    def energy(a):
        nonlocal tasks
        tasks += 1
        circuit = Circuit().ry(0, a[0]).ry(1, a[1]).cnot(0, 1).ry(0, a[2]).ry(1, a[3])
        counts = device.run(circuit, shots=shots).result().measurement_counts
        agree = counts.get("00", 0) + counts.get("11", 0)
        return 2 * agree / shots - 1

    for step in range(start, steps):
        if tasks + TASKS_PER_STEP > max_tasks:
            print(f"stopping before step {step}: {tasks} of {max_tasks} tasks used")
            break
        energy_now = energy(angles)
        gradient = np.zeros(4)
        for i in range(4):
            shift = np.zeros(4)
            shift[i] = np.pi / 2
            gradient[i] = (energy(angles + shift) - energy(angles - shift)) / 2
        angles = angles - learning_rate * gradient
        log_metric(metric_name="energy", value=energy_now, iteration_number=step)
        save_job_checkpoint({"step": step, "tasks": tasks, "angles": angles.tolist(),
                             "energy": energy_now})

    save_job_result({"energy": energy_now, "tasks": tasks, "device": arn,
                     "angles": angles.tolist()})


if __name__ == "__main__":
    main()
'''
""",
}
