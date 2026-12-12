"""Pure-NumPy LocalSimulator that runs qcsim Circuit instances."""

from __future__ import annotations

import warnings
from collections import Counter
from collections.abc import Mapping
from typing import TYPE_CHECKING

import numpy as np

from .circuits import _apply_single
from .observables import _BASIS_ROTATION, _MATRICES

if TYPE_CHECKING:
    from .circuits import Circuit


# qcsim's OWN sampler stream. Real Braket's LocalSimulator neither reads nor
# advances numpy's global legacy RNG: `np.random.seed(n)` does not make its
# histogram reproducible, and a run leaves every later `np.random.*` draw
# untouched. qcsim used `np.random.choice` (the global legacy stream) and so
# diverged on BOTH counts — a seeded notebook froze in the browser while the
# same notebook varied on the real SDK, and a run silently desynchronised every
# classical draw after it. A module-private Generator matches Braket exactly.
# tests/test_qcsim_parity.py seeds this via _seed_sampler for determinism.
#
# Constructed LAZILY, on the first run. `numpy.random` is a lazily-imported
# numpy submodule costing ~7ms locally (more under Pyodide, where qcsim is
# imported in a browser tab), and building the Generator at module scope would
# drag that whole cost into every `import braket.circuits` — including the many
# notebook cells that only build circuits and never sample. The previous
# `np.random.choice` call site deferred it the same way; keep that property.
_RNG: np.random.Generator | None = None

# Backend names real Braket's LocalSimulator accepts (verified by executing the
# installed SDK). qcsim implements exactly ONE engine — noiseless state vector —
# so it accepts the same names Braket does rather than inventing a narrower set,
# but warns loudly for the two that mean genuinely different physics.
_BRAKET_BACKENDS = ("braket_ahs", "braket_dm", "braket_sv", "default")

# Backends whose real-Braket semantics qcsim does NOT implement. Answering a
# density-matrix (noise) request with a clean noiseless distribution, silently,
# is the dishonest case this warning exists to remove.
_UNIMPLEMENTED_BACKENDS = {
    "braket_dm": "a density-matrix (noise) simulator",
    "braket_ahs": "an analog Hamiltonian (Rydberg) simulator",
}


def _sampler() -> np.random.Generator:
    """qcsim's private shot sampler, built on first use."""
    global _RNG
    if _RNG is None:
        _RNG = np.random.default_rng()
    return _RNG


def _seed_sampler(seed: int | None = None) -> None:
    """Reseed qcsim's private sampler.

    Test-only hook. There is deliberately no public seeding API: real Braket
    offers none either, and honouring ``np.random.seed`` is the exact divergence
    the private generator exists to remove.
    """
    global _RNG
    _RNG = np.random.default_rng(seed)


class _Result:
    """Subset-compatible stand-in for braket.tasks.GateModelQuantumTaskResult."""

    def __init__(
        self,
        measurements: np.ndarray | None,
        measured_qubits: list[int] | None,
        values: list | None = None,
    ) -> None:
        # None for an analytic (shots=0) run, exactly as on real Braket: there
        # were no shots, so there are no measurements to report.
        self.measurements = measurements  # shape (shots, n_qubits), dtype int8
        # One entry per requested result type, in request order: a float for an
        # expectation value, an ndarray for a probability vector.
        self.values = values if values is not None else []
        # The qubits each measurement column corresponds to, in their ORIGINAL
        # labels (Braket sets this too). For a compacted register these are the
        # distinct used qubits ascending — e.g. [0, 2] for h(0).cnot(0, 2). Lets
        # lib/utils/results.parse_counts validate its positional bitstring
        # assumption instead of silently trusting it.
        self.measured_qubits = measured_qubits

    @property
    def measurement_counts(self) -> Counter[str] | None:
        if self.measurements is None:
            return None
        return Counter("".join(str(int(b)) for b in row) for row in self.measurements)

    @property
    def measurement_probabilities(self) -> dict[str, float] | None:
        counts = self.measurement_counts
        if counts is None:
            return None
        total = sum(counts.values()) or 1
        return {k: v / total for k, v in counts.items()}


class _Task:
    """Subset-compatible stand-in for braket.tasks.QuantumTask."""

    def __init__(self, result: _Result) -> None:
        self._result = result

    def result(self) -> _Result:
        return self._result


class LocalSimulator:
    """In-process state-vector simulator.

    qcsim has exactly one engine: a noiseless state-vector simulator. It has no
    noise channels and no analog-Hamiltonian support, and does not claim to.

    Args:
        backend: A Braket backend name. Validated against the same set real
            Braket accepts, so a typo fails here the way it would on the real
            SDK instead of running silently. Naming a backend qcsim does not
            implement (``braket_dm``, ``braket_ahs``) is accepted for
            call-site compatibility but warns, because the answer you get back
            is a noiseless state-vector one regardless of the name.

    Raises:
        ValueError: If ``backend`` is not one of the names real Braket accepts.
    """

    def __init__(self, backend: str | None = None) -> None:
        name = backend if backend is not None else "default"
        if name not in _BRAKET_BACKENDS:
            raise ValueError(f"Only the following devices are available {_BRAKET_BACKENDS}")
        if name in _UNIMPLEMENTED_BACKENDS:
            warnings.warn(
                f"qcsim has no {_UNIMPLEMENTED_BACKENDS[name]}: the browser simulator "
                f"answers a {name!r} request with its ONLY engine, a noiseless "
                "state-vector simulation. Results will differ from real Braket. "
                "Run this notebook locally against the real SDK for that backend.",
                RuntimeWarning,
                stacklevel=2,
            )
        self._backend = name

    def run(
        self,
        circuit: Circuit,
        shots: int = 0,
        inputs: Mapping[str, float] | None = None,
    ) -> _Task:
        """Run a circuit and return a task whose ``.result()`` holds the outcome.

        Args:
            circuit: The circuit to run.
            shots: How many times to sample it. ``0`` is the analytic mode real
                Braket offers: no sampling, and the circuit's result types
                (``.expectation(...)``, ``.probability()``) come back exact in
                ``result.values``. It needs at least one result type.
            inputs: A value for each free parameter in the circuit, by name.
                Extra names are ignored, as on real Braket.

        Raises:
            ValueError: If ``shots`` is negative, if ``shots=0`` and the circuit
                requests no result type, if the circuit has no gates, or if two
                result types need the same qubit measured in different bases.
            NameError: If a free parameter has no value in ``inputs``.
        """
        if shots < 0:
            raise ValueError(f"shots must be 0 or a positive integer, got {shots}")

        if circuit.qubit_count == 0:
            # Match Braket, which refuses to run a gate-less circuit on a device.
            raise ValueError("Circuit must have at least one non-zero-qubit gate to run")

        result_types = circuit._result_types
        if shots == 0 and not result_types:
            # Real Braket's wording, so the same slip reads the same in both places.
            raise ValueError(
                "No result types specified for circuit and shots=0. "
                "See `braket.circuits.result_types`"
            )

        n = circuit.qubit_count
        cmap = circuit._compaction_map()
        for kind, *rest in result_types:
            for q in rest[-1] or ():
                if q not in cmap:
                    raise ValueError(
                        f"a result type targets qubit {q}, which no gate in the circuit uses"
                    )
        state = circuit._state(inputs)

        if shots == 0:
            values = [_exact_value(rt, state, cmap, n) for rt in result_types]
            return _Task(_Result(None, None, values))

        # Sampled run. An X or Y expectation is measured by rotating that
        # qubit's eigenbasis onto the computational basis first, as Braket does.
        bases = _measurement_bases(result_types)
        for q, basis in bases.items():
            rotation = _BASIS_ROTATION[basis]
            if rotation is not None:
                state = _apply_single(state, rotation, cmap[q], n)

        probs = np.abs(state) ** 2

        # Numerical-stability re-normalization (gate ops can accumulate tiny drift)
        total = probs.sum()
        if total > 0:
            probs = probs / total

        indices = _sampler().choice(2**n, size=shots, p=probs)

        # Convert each sampled basis-state index into a bit vector.
        # Qubit 0 is the most-significant bit (big-endian).
        measurements = np.zeros((shots, n), dtype=np.int8)
        for j in range(n):
            shift = n - 1 - j
            measurements[:, j] = ((indices >> shift) & 1).astype(np.int8)

        # The measured register, in original qubit labels: the distinct used
        # qubits (e.g. [0, 2] for h(0).cnot(0, 2)). Guaranteed non-empty by the
        # zero-qubit guard above.
        measured_qubits = circuit._used_qubits()
        values = [_sampled_value(rt, measurements, cmap) for rt in result_types]
        return _Task(_Result(measurements, measured_qubits, values))


def _exact_value(result_type: tuple, state: np.ndarray, cmap: dict[int, int], n: int):
    """One result type's exact value from the final state vector."""
    kind, *rest = result_type
    if kind == "probability":
        probs = np.abs(state) ** 2
        targets = rest[0]
        if targets is None:
            return probs
        return _marginal(probs.reshape([2] * n), [cmap[q] for q in targets])
    factors, targets = rest
    transformed = state
    for factor, q in zip(factors, targets):
        if factor.name != "I":
            transformed = _apply_single(transformed, _MATRICES[factor.name], cmap[q], n)
    # <psi| O |psi> is real for a Hermitian observable; drop float noise.
    return float(np.real(np.vdot(state, transformed)))


def _target_order(targets: list[int]) -> list[int]:
    """The rank of each target among the targets: Braket's marginal-ordering key.

    The real Braket local simulator orders a marginal so that the axis of the
    j-th SMALLEST target reads output bit ``rank[j]``, where ``rank`` is this
    list. For one or two targets, and for any ascending list, that is simply
    "the order you asked for". For three or more targets in a cyclic order
    (``[2, 0, 1]``) it is the INVERSE permutation. qcsim follows Braket's rule
    in every case, so a notebook prints the same vector in the browser and on a
    laptop. tests/test_qcsim_hybrid_parity.py pins this against the real SDK.
    """
    return list(np.argsort(np.argsort(targets)))


def _marginal(tensor: np.ndarray, axes: list[int]) -> np.ndarray:
    """Sum a probability tensor down to ``axes``, ordered as Braket orders them."""
    drop = tuple(i for i in range(tensor.ndim) if i not in axes)
    reduced = tensor.sum(axis=drop) if drop else tensor  # axes now sorted ascending
    # Output index bits b[0..k-1]; sorted axis j reads bit b[rank[j]].
    return np.transpose(reduced, np.argsort(_target_order(axes))).reshape(-1)


def _measurement_bases(result_types: list[tuple]) -> dict[int, str]:
    """The basis each qubit must be measured in for a sampled run.

    Raises:
        ValueError: If two result types need one qubit in different bases. No
            single set of shots can serve both; real Braket refuses the same way.
    """
    bases: dict[int, str] = {}
    for kind, *rest in result_types:
        if kind == "probability":
            factors_targets = [("Z", q) for q in rest[0] or ()]
        else:
            factors, targets = rest
            factors_targets = [(f.name, q) for f, q in zip(factors, targets) if f.name != "I"]
        for basis, q in factors_targets:
            if bases.setdefault(q, basis) != basis:
                raise ValueError("Observables cannot be sampled simultaneously")
    return bases


def _sampled_value(result_type: tuple, measurements: np.ndarray, cmap: dict[int, int]):
    """One result type's value estimated from the sampled measurements."""
    kind, *rest = result_type
    shots, n = measurements.shape
    if kind == "probability":
        if rest[0] is None:
            columns = list(range(n))
        else:
            # Same bit order as the exact marginal (see _target_order).
            axes = [cmap[q] for q in rest[0]]
            ascending = sorted(axes)
            columns = [ascending[j] for j in np.argsort(_target_order(axes))]
        index = np.zeros(shots, dtype=np.int64)
        for col in columns:
            index = (index << 1) | measurements[:, col].astype(np.int64)
        return np.bincount(index, minlength=2 ** len(columns)) / shots
    factors, targets = rest
    # Each shot contributes the product of +1/-1 eigenvalues over the
    # non-identity factors: +1 for a 0 bit, -1 for a 1 bit.
    sign = np.ones(shots)
    for factor, q in zip(factors, targets):
        if factor.name != "I":
            sign *= 1 - 2 * measurements[:, cmap[q]].astype(np.float64)
    return float(sign.mean())


__all__ = ["LocalSimulator"]
