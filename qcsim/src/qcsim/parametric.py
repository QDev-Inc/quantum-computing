"""Free parameters for qcsim circuits, mirroring ``braket.parametric``.

A hybrid algorithm runs ONE circuit structure many times with different
angles. Braket expresses that with ``FreeParameter``: build the circuit with a
named placeholder for the angle, then give the value at run time through
``device.run(circuit, inputs={"theta": 0.3})``. This module is the stand-in
for that, so the section 06 notebooks run in the browser.

Scope: an angle may be a parameter or a LINEAR expression of parameters and
numbers (``2 * gamma``, ``alpha - beta + 1``, ``theta / 2``), which is every
form the curriculum uses. Real Braket goes through sympy and accepts any
expression; a product of two parameters is refused here with a clear error
instead of being silently mis-evaluated.
"""

from __future__ import annotations

from collections.abc import Mapping
from numbers import Real


def _fmt(x: float) -> str:
    """A coefficient the way sympy prints it: ``2`` for 2.0, ``0.5`` for 0.5."""
    return str(int(x)) if float(x).is_integer() else repr(float(x))


class FreeParameterExpression:
    """A linear combination of free parameters plus a constant.

    Stored as ``{name: coefficient}`` and a constant, which makes equality,
    printing and evaluation exact without a symbolic-algebra dependency.
    """

    __slots__ = ("_terms", "_const")

    def __init__(self, terms: Mapping[str, float], const: float = 0.0) -> None:
        # Drop zero coefficients so ``a - a`` equals the constant 0.
        self._terms: dict[str, float] = {n: float(c) for n, c in terms.items() if c != 0}
        self._const = float(const)

    # ----- algebra -----

    @staticmethod
    def _coerce(other: object) -> FreeParameterExpression | None:
        if isinstance(other, FreeParameterExpression):
            return other
        # bool is a Real, but ``True * theta`` is a bug, not arithmetic.
        if isinstance(other, Real) and not isinstance(other, bool):
            return FreeParameterExpression({}, float(other))
        return None

    def __add__(self, other: object) -> FreeParameterExpression:
        rhs = self._coerce(other)
        if rhs is None:
            return NotImplemented
        terms = dict(self._terms)
        for name, coeff in rhs._terms.items():
            terms[name] = terms.get(name, 0.0) + coeff
        return FreeParameterExpression(terms, self._const + rhs._const)

    __radd__ = __add__

    def __neg__(self) -> FreeParameterExpression:
        return FreeParameterExpression({n: -c for n, c in self._terms.items()}, -self._const)

    def __sub__(self, other: object) -> FreeParameterExpression:
        rhs = self._coerce(other)
        return NotImplemented if rhs is None else self + (-rhs)

    def __rsub__(self, other: object) -> FreeParameterExpression:
        lhs = self._coerce(other)
        return NotImplemented if lhs is None else lhs + (-self)

    def __mul__(self, other: object) -> FreeParameterExpression:
        if isinstance(other, FreeParameterExpression):
            if other._terms and self._terms:
                raise NotImplementedError(
                    "qcsim supports linear parameter expressions only: a parameter times "
                    "a number, sums and differences. A product of two parameters "
                    f"({self} * {other}) needs the real Braket SDK."
                )
            # One side is a pure constant.
            scalar, expr = (other._const, self) if not other._terms else (self._const, other)
            return expr * scalar
        if isinstance(other, Real) and not isinstance(other, bool):
            k = float(other)
            return FreeParameterExpression(
                {n: c * k for n, c in self._terms.items()}, self._const * k
            )
        return NotImplemented

    __rmul__ = __mul__

    def __truediv__(self, other: object) -> FreeParameterExpression:
        if isinstance(other, Real) and not isinstance(other, bool):
            return self * (1.0 / float(other))
        return NotImplemented

    # ----- evaluation -----

    @property
    def _names(self) -> set[str]:
        return set(self._terms)

    def _evaluate(self, inputs: Mapping[str, float] | None) -> float:
        """The numeric angle, given a value for every parameter it mentions.

        Raises:
            NameError: If a parameter has no value. The wording is real
                Braket's, so the same mistake reads the same in both places.
        """
        values = inputs or {}
        total = self._const
        for name, coeff in self._terms.items():
            if name not in values:
                raise NameError(f"Missing input variable '{name}'.")
            total += coeff * float(values[name])
        return total

    def subs(self, parameter_values: Mapping[str, float]) -> FreeParameterExpression | float:
        """Substitute values for some or all parameters, as Braket's ``subs`` does."""
        remaining = {n: c for n, c in self._terms.items() if n not in parameter_values}
        const = self._const + sum(
            c * float(parameter_values[n]) for n, c in self._terms.items() if n in parameter_values
        )
        return const if not remaining else FreeParameterExpression(remaining, const)

    # ----- identity and printing -----

    def __eq__(self, other: object) -> bool:
        rhs = self._coerce(other)
        return rhs is not None and self._terms == rhs._terms and self._const == rhs._const

    def __hash__(self) -> int:
        return hash((tuple(sorted(self._terms.items())), self._const))

    def __str__(self) -> str:
        """Readable form, close to what Braket prints: ``2*gamma``, ``alpha - beta + 1``.

        One cosmetic difference: Braket (via sympy) prints ``theta/2`` for a
        division and ``0.5*theta`` for a float product. Both are stored here as
        the coefficient 0.5 and print as ``0.5*theta``.
        """
        pieces: list[tuple[bool, str]] = []  # (is_negative, magnitude text)
        for name in sorted(self._terms):
            coeff = self._terms[name]
            mag = abs(coeff)
            pieces.append((coeff < 0, name if mag == 1 else f"{_fmt(mag)}*{name}"))
        if self._const or not pieces:
            pieces.append((self._const < 0, _fmt(abs(self._const))))
        first_negative, first = pieces[0]
        out = f"-{first}" if first_negative else first
        for negative, text in pieces[1:]:
            out += f" {'-' if negative else '+'} {text}"
        return out

    __repr__ = __str__


class FreeParameter(FreeParameterExpression):
    """A named placeholder for a gate angle, bound at run time via ``inputs``.

    Mirrors ``braket.circuits.FreeParameter``: two parameters with the same
    name are the same parameter.

    Raises:
        TypeError: If ``name`` is not a string.
        ValueError: If ``name`` is empty.
    """

    __slots__ = ("name",)

    def __init__(self, name: str) -> None:
        if not isinstance(name, str):
            raise TypeError("FreeParameter names must be strings")
        if not name:
            raise ValueError("FreeParameter names must be non empty")
        super().__init__({name: 1.0})
        self.name = name

    def __eq__(self, other: object) -> bool:
        if isinstance(other, FreeParameter):
            return self.name == other.name
        return super().__eq__(other)

    def __hash__(self) -> int:
        return hash(self.name)


__all__ = ["FreeParameter", "FreeParameterExpression"]
