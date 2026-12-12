"""qcsim — pure-NumPy state-vector simulator that mirrors the Braket API
subset used by this curriculum's notebooks.

When imported, qcsim registers itself in ``sys.modules`` as ``braket`` and
the submodules the curriculum imports (``braket.circuits``, ``braket.devices``,
``braket.parametric``, ``braket.jobs`` and ``braket.aws``) IF real Braket is
not already imported. This lets notebooks written ``from braket.circuits import Circuit``
run unchanged inside a Pyodide kernel where ``amazon-braket-sdk`` is not
installable.

In a local environment where ``amazon-braket-sdk`` IS installed, the alias
is a no-op (because ``braket`` is already in ``sys.modules`` by the time
qcsim is imported by the parity test suite).
"""

from __future__ import annotations

import sys
import types

from . import aws as _aws
from . import jobs as _jobs
from .circuits import Circuit
from .devices import LocalSimulator
from .observables import Observable
from .parametric import FreeParameter, FreeParameterExpression

__all__ = ["Circuit", "FreeParameter", "LocalSimulator", "Observable"]
# 0.2.0: Braket-faithful qubit compaction (qubit_count/state-vector width =
# distinct used qubits), Gate-like Instruction.operator (.name matches Braket
# capitalization, e.g. "CNot"), and measured_qubits on results. The version bump
# changes the wheel filename so returning browsers fetch fresh, not a stale cache.
# 0.3.0: Category F parity pass. Browser-visible: print(circuit) now lays out one
# column per MOMENT (matching .depth and real Braket, where it previously printed
# one per gate and contradicted its own depth line in 12 notebooks) and renders
# Rx/Ry/Rz distinctly; sampling moved off numpy's global legacy RNG; an empty
# circuit's state_vector() raises like Braket's; unknown LocalSimulator backends
# are rejected as Braket rejects them; a float qubit index is a TypeError instead
# of silently building a different circuit. Bumped for the same cache reason.
# 0.4.0: hybrid-jobs support, so the section 06 notebooks run in the browser.
# Free parameters (FreeParameter, linear expressions, device.run(inputs=...)),
# result types (.expectation() of Pauli observables, .probability()) with the
# analytic shots=0 mode, the ZZ gate, and the algorithm-script half of
# braket.jobs (results, checkpoints, log_metric, the environment contract).
# braket.aws imports but refuses every use: there is no AWS in a browser tab.
__version__ = "0.4.0"


def _register_braket_aliases() -> None:
    """Make qcsim discoverable under the ``braket.*`` namespace when the
    real ``amazon-braket-sdk`` is not present.
    """

    if "braket" in sys.modules:
        return

    def module(name: str, **attrs: object) -> types.ModuleType:
        mod = types.ModuleType(name)
        for key, value in attrs.items():
            setattr(mod, key, value)
        sys.modules[name] = mod
        return mod

    pkg = module("braket")
    pkg.__path__ = []  # mark as a namespace-style package

    pkg.circuits = module(  # type: ignore[attr-defined]
        "braket.circuits", Circuit=Circuit, FreeParameter=FreeParameter, Observable=Observable
    )
    pkg.devices = module("braket.devices", LocalSimulator=LocalSimulator)  # type: ignore[attr-defined]
    pkg.parametric = module(  # type: ignore[attr-defined]
        "braket.parametric",
        FreeParameter=FreeParameter,
        FreeParameterExpression=FreeParameterExpression,
    )

    # braket.jobs: the helpers an algorithm script calls, under the paths the
    # real SDK exposes them at.
    job_api = {name: getattr(_jobs, name) for name in _jobs.__all__}
    jobs_mod = module("braket.jobs", **job_api)
    jobs_mod.__path__ = []  # type: ignore[attr-defined]
    jobs_mod.metrics = module("braket.jobs.metrics", log_metric=_jobs.log_metric)  # type: ignore[attr-defined]
    jobs_mod.config = module(  # type: ignore[attr-defined]
        "braket.jobs.config",
        **{n: v for n, v in job_api.items() if n.endswith("Config") or n == "StoppingCondition"},
    )
    jobs_mod.environment_variables = module(  # type: ignore[attr-defined]
        "braket.jobs.environment_variables",
        **{n: v for n, v in job_api.items() if n.startswith("get_")},
    )
    jobs_mod.data_persistence = module(  # type: ignore[attr-defined]
        "braket.jobs.data_persistence",
        **{n: v for n, v in job_api.items() if n.startswith(("save_", "load_"))},
    )
    pkg.jobs = jobs_mod  # type: ignore[attr-defined]

    # braket.aws: importable, and refuses on use.
    pkg.aws = module(  # type: ignore[attr-defined]
        "braket.aws", **{name: getattr(_aws, name) for name in _aws.__all__}
    )


_register_braket_aliases()
