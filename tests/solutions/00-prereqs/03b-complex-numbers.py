"""Canonical solutions for 00-prereqs/notebooks/03b-complex-numbers.ipynb.

Executed by tests/test_exercise_checks.py inside the notebook's namespace,
directly before each exercise's check cell.
"""

SOLUTIONS = {
    1: """
_p, _q = 2 - 3j, 1 + 4j
z_sum = _p + _q
z_prod = _p * _q
p_mag_sq = (_p * np.conj(_p)).real
print("sum", z_sum, "product", z_prod, "|p|^2", p_mag_sq)
""",
    2: """
_w = -1 + 1j
w_mag = np.abs(_w)
w_phase = np.angle(_w)
w_rebuilt = w_mag * np.exp(1j * w_phase)
print("magnitude", w_mag, "phase / pi", w_phase / np.pi, "rebuilt", np.round(w_rebuilt, 10))
""",
    3: """
ex_phases = [0, np.pi / 3, np.pi]
_alpha = 1 / np.sqrt(2)
beta_probs, sum_probs = [], []
for _phase in ex_phases:
    _beta = np.exp(1j * _phase) / np.sqrt(2)
    beta_probs.append(np.abs(_beta) ** 2)
    sum_probs.append(np.abs(_alpha + _beta) ** 2 / 2)
print("beta", np.round(beta_probs, 4), "sum", np.round(sum_probs, 4))
""",
}
