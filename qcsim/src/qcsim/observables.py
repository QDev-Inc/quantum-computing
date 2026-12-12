"""Observables for qcsim result types, mirroring ``braket.circuits.Observable``.

A variational algorithm does not want raw bitstrings; it wants a number such
as the energy ``<Z0 Z1>``. Braket lets a circuit ask for that number directly
with a result type::

    circuit.expectation(observable=Observable.Z() @ Observable.Z(), target=[0, 1])

This module supplies the four single-qubit Pauli observables (I, X, Y, Z) and
their tensor products, which is every observable the curriculum uses.
"""

from __future__ import annotations

import numpy as np

_MATRICES = {
    "I": np.eye(2, dtype=np.complex128),
    "X": np.array([[0, 1], [1, 0]], dtype=np.complex128),
    "Y": np.array([[0, -1j], [1j, 0]], dtype=np.complex128),
    "Z": np.array([[1, 0], [0, -1]], dtype=np.complex128),
}

# The gates that rotate each observable's eigenbasis onto the computational
# basis, applied before sampling when shots > 0: X is measured after H, Y after
# S-dagger then H. Z and I are already diagonal.
_H = np.array([[1, 1], [1, -1]], dtype=np.complex128) / np.sqrt(2)
_SDG = np.array([[1, 0], [0, -1j]], dtype=np.complex128)
_BASIS_ROTATION = {"I": None, "Z": None, "X": _H, "Y": _H @ _SDG}


class _Pauli:
    """One single-qubit Pauli observable."""

    qubit_count = 1
    name = ""

    @property
    def _factors(self) -> tuple[_Pauli, ...]:
        return (self,)

    def to_matrix(self) -> np.ndarray:
        """The observable's 2x2 matrix, as Braket's ``to_matrix`` returns."""
        return _MATRICES[self.name].copy()

    def __matmul__(self, other: object) -> TensorProduct:
        if not isinstance(other, (_Pauli, TensorProduct)):
            return NotImplemented
        return TensorProduct(self._factors + other._factors)

    def __eq__(self, other: object) -> bool:
        return isinstance(other, _Pauli) and other.name == self.name

    def __hash__(self) -> int:
        return hash(self.name)

    def __repr__(self) -> str:
        return f"{self.name}('qubit_count': 1)"


class TensorProduct:
    """A tensor product of Pauli observables, one factor per target qubit."""

    def __init__(self, factors: tuple[_Pauli, ...]) -> None:
        self._factors = tuple(factors)

    @property
    def qubit_count(self) -> int:
        return len(self._factors)

    @property
    def factors(self) -> tuple[_Pauli, ...]:
        return self._factors

    def __matmul__(self, other: object) -> TensorProduct:
        if not isinstance(other, (_Pauli, TensorProduct)):
            return NotImplemented
        return TensorProduct(self._factors + other._factors)

    def __eq__(self, other: object) -> bool:
        return isinstance(other, TensorProduct) and other._factors == self._factors

    def __hash__(self) -> int:
        return hash(self._factors)

    def __repr__(self) -> str:
        return f"TensorProduct({', '.join(repr(f) for f in self._factors)})"


def _pauli(name: str) -> type[_Pauli]:
    return type(name, (_Pauli,), {"name": name, "__doc__": f"The Pauli-{name} observable."})


class Observable:
    """Namespace of observables: ``Observable.Z()``, ``Observable.X() @ Observable.X()``."""

    I = _pauli("I")  # noqa: E741 - Braket's own name for the identity observable
    X = _pauli("X")
    Y = _pauli("Y")
    Z = _pauli("Z")
    TensorProduct = TensorProduct


__all__ = ["Observable", "TensorProduct"]
