"""Canonical solutions for 06-hybrid-jobs/notebooks/01-first-hybrid-job.ipynb.

Executed by tests/test_exercise_checks.py inside the notebook's namespace,
directly before each exercise's check cell. Every snippet assumes the local
setup the notebook has already run: ``device``, ``param_bell``, ``Circuit``,
``FreeParameter``, ``np``, ``os``, ``job_dir`` and ``SimulatedJob`` from the setup
and entry-point cells. Nothing here touches AWS.
"""

SOLUTIONS = {
    1: """
theta_grid = np.linspace(0.0, np.pi, 9)
p_corr = []
for _t in theta_grid:
    _counts = dict(
        device.run(param_bell, shots=2000, inputs={"theta": float(_t)})
        .result()
        .measurement_counts
    )
    _n = sum(_counts.values())
    p_corr.append((_counts.get("00", 0) + _counts.get("11", 0)) / _n)
""",
    2: """
_zz_circuit = Circuit().rx(0, FreeParameter("theta")).cnot(0, 1)


def expval_zz(angle, shots=4000):
    _c = dict(
        device.run(_zz_circuit, shots=shots, inputs={"theta": float(angle)})
        .result()
        .measurement_counts
    )
    _n = sum(_c.values())
    return (
        _c.get("00", 0) + _c.get("11", 0) - _c.get("01", 0) - _c.get("10", 0)
    ) / _n


_angle, _lr, _eps = 0.3, 0.6, 0.1
zz_history = []
for _step in range(12):
    _grad = (expval_zz(_angle + _eps) - expval_zz(_angle - _eps)) / (2 * _eps)
    zz_history.append(expval_zz(_angle))
    _angle = _angle - _lr * _grad
""",
    3: '''
_layered_entry = """
import os

from braket.circuits import Circuit
from braket.devices import LocalSimulator
from braket.jobs import get_hyperparameters, save_job_result


def get_device():
    arn = os.environ.get("AMZN_BRAKET_DEVICE_ARN", "local:none")
    if arn.startswith("local:"):
        return LocalSimulator()
    from braket.aws import AwsDevice

    return AwsDevice(arn)


def main():
    hp = get_hyperparameters()
    shots = int(hp.get("shots", "1000"))
    n_layers = int(hp.get("n_layers", "1"))
    device = get_device()

    circuit = Circuit()
    for _ in range(n_layers):
        circuit.h(0).cnot(0, 1)
    counts = dict(device.run(circuit, shots=shots).result().measurement_counts)

    p_correlated = (counts.get("00", 0) + counts.get("11", 0)) / shots
    save_job_result({"counts": counts, "p_correlated": p_correlated, "n_layers": n_layers})


if __name__ == "__main__":
    main()
"""

_layered_path = os.path.join(job_dir, "layered_entry.py")
with open(_layered_path, "w") as _f:
    _f.write(_layered_entry)

_layered_job = SimulatedJob.create(
    device="local:braket/braket.local.qubit",
    source_module=_layered_path,
    entry_point="layered_entry:main",
    hyperparameters={"shots": 800, "n_layers": 3},
)
layered_result = _layered_job.result()
''',
    4: """
def phase_durations(events):
    durations = {}
    for (start, state), (end, _next_state) in zip(events, events[1:]):
        durations[state] = durations.get(state, 0.0) + (end - start)
    return durations
""",
}
