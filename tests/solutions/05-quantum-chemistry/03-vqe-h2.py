"""Canonical solutions for 05-quantum-chemistry/notebooks/03-vqe-h2.ipynb.

Executed by tests/test_exercise_checks.py inside the notebook's namespace,
directly before each exercise's check cell. Names beyond the Define contract
are underscore-prefixed so they never collide with the notebook.
"""

SOLUTIONS = {
    1: """
def bracket_minimize(f, lo, hi):
    _lo, _hi = float(lo), float(hi)
    _best = _lo
    for _ in range(50):
        _grid = np.linspace(_lo, _hi, 21)
        _values = np.array([f(t) for t in _grid])
        _best = float(_grid[int(np.argmin(_values))])
        _half = (_hi - _lo) / 4.0
        _lo, _hi = _best - _half, _best + _half
    return _best

bracket_theta = bracket_minimize(tapered_energy, 0, 2 * np.pi)
bracket_energy = tapered_energy(bracket_theta)
""",
    2: """
def ps_grad(f, theta):
    return (f(theta + np.pi / 2) - f(theta - np.pi / 2)) / 2

def fd_grad(f, theta, h=1e-5):
    return (f(theta + h) - f(theta - h)) / (2 * h)

for _t in [0.0, 0.7, 1.9, 3.1, 4.5]:
    print(_t, ps_grad(tapered_energy, _t), fd_grad(tapered_energy, _t))

gd_path = [0.0]
for _ in range(200):
    gd_path.append(gd_path[-1] - 0.3 * ps_grad(tapered_energy, gd_path[-1]))
""",
    3: """
corr_energy = H2_HF - H2_FCI
hf_from_ansatz = double_excitation_energy(0.0)
""",
    4: """
_tapered_angles = np.random.uniform(0.0, 2 * np.pi, 20)
_dbl_angles = np.random.uniform(-np.pi, np.pi, 20)
tapered_random_energies = np.array([tapered_energy(t) for t in _tapered_angles])
dbl_random_energies = np.array([double_excitation_energy(t) for t in _dbl_angles])
""",
}
