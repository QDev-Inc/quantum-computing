"""The applied tasks' checks judge the learner's own work, not one answer.

Each task ("Put it to work" in a lesson) has one notebook exercise.
tests/test_exercise_checks.py proves the canonical answer passes. This file
runs the same check cells on other answers: different valid ones, which must
pass, and the mistakes each task is built around, which must fail with
guidance that names the mistake.
"""

from __future__ import annotations

import contextlib
import io
import json
import re
from pathlib import Path

import numpy as np
import pytest

from lib.grading import CORRECT_MARKER
from tests.test_exercise_checks import load_solutions

REPO_ROOT = Path(__file__).resolve().parent.parent
FOUNDATIONS = REPO_ROOT / "01-foundations/notebooks/05-circuit-composition.ipynb"
HARDWARE = REPO_ROOT / "02-hardware/notebooks/06-noise-and-errors.ipynb"
JOBS = REPO_ROOT / "06-hybrid-jobs/notebooks/04-checkpointing.ipynb"


def _cells(path: Path) -> list[str]:
    cells = json.loads(path.read_text(encoding="utf-8"))["cells"]
    return ["".join(c["source"]) for c in cells if c["cell_type"] == "code"]


def verdict(path: Path, number: int, answer: str) -> str:
    """What the check cell prints for an answer, in a notebook with only its setup run."""
    cells = _cells(path)
    scaffold = next(c for c in cells if c.startswith(f"# Exercise {number}:"))
    check = next(c for c in cells if c.startswith(f"# Check Exercise {number} "))
    namespace: dict = {}
    with contextlib.redirect_stdout(io.StringIO()):
        exec(cells[0], namespace)  # setup
        exec(scaffold, namespace)
        exec(answer, namespace)
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        exec(check, namespace)
    return out.getvalue()


PASSES = f": {CORRECT_MARKER}"

# --- Foundations: the pair ---------------------------------------------------

FOUND = load_solutions(FOUNDATIONS)[3]


@pytest.mark.parametrize(
    "change",
    [
        "",
        # Undo the logging gate instead of deleting it.
        "fixed_pair = Circuit().h(0).cnot(0, 1).cnot(1, 2).cnot(1, 2)",
        # Built with the control on the other qubit.
        "fixed_pair = Circuit().h(1).cnot(1, 0)",
        # Exact probabilities instead of shots.
        """
from lib.utils.statevector import statevector
def agreements(circuit):
    both = []
    for extra in (Circuit(), Circuit().h(0).h(1)):
        p = np.abs(statevector(Circuit().add_circuit(circuit).add_circuit(extra))) ** 2
        n = int(np.log2(len(p)))
        both.append(sum(x for i, x in enumerate(p) if format(i, f"0{n}b")[0] == format(i, f"0{n}b")[1]))
    return both
""",
        "def shows_entanglement(circuit):\n    a, b = agreements(circuit)\n    return a + b > 1.6",
    ],
)
def test_foundations_accepts_valid_answers(change):
    assert PASSES in verdict(FOUNDATIONS, 3, FOUND + "\n" + change)


@pytest.mark.parametrize(
    ("change", "says"),
    [
        ("fixed_pair = Circuit().h(0).cnot(0, 1).cnot(1, 2)", "still holds a record"),
        ("fixed_pair = Circuit().h(0).h(1)", "measured directly"),
        (
            "def agreements(circuit):\n"
            "    def f(c):\n"
            "        n = device.run(c, shots=2000).result().measurement_counts\n"
            "        return sum(v for k, v in n.items() if k[0] == k[1]) / 2000\n"
            "    return f(circuit), f(circuit.h(0).h(1))",
            "measure a copy",
        ),
        (
            "def shows_entanglement(circuit):\n    return agreements(circuit)[0] > 0.8",
            "True for Aisha's circuit",
        ),
        (
            "def shows_entanglement(circuit):\n    return agreements(circuit)[1] > 0.8",
            "True for two separate coins",
        ),
        (
            "def shows_entanglement(circuit):\n    return min(agreements(circuit)) > 0.99",
            "lopsided",
        ),
        (
            "def shows_entanglement(circuit):\n    return sum(agreements(circuit)) / 2 > 0.75",
            "leave some room",
        ),
    ],
)
def test_foundations_names_the_mistake(change, says):
    said = verdict(FOUNDATIONS, 3, FOUND + "\n" + change)
    assert PASSES not in said
    assert says in said


# --- Hardware: shots and cost ------------------------------------------------

HW = load_solutions(HARDWARE)[4]
_PLAN = """
def plan_run(d, swap={swap}, readout={readout}, shots={shots}, settings={settings}):
    gates = 40 + swap * d["swaps"]
    F = d["f2q"] ** gates * (d["readout"] ** 10 if readout else 1)
    n = {count}
    cost = settings * (d["per_task"] + n * d["per_shot"])
    return {{"gates": gates, "F": F, "shots": n, "cost": cost, "fits": {fits}}}
"""


def _plan(**kw) -> str:
    defaults = {
        "swap": 3,
        "readout": True,
        "shots": 2500,
        "settings": 8,
        "count": "round(shots / F ** 2)",
        "fits": 'n <= d["max_shots"] and cost <= 300',
    }
    return _PLAN.format(**{**defaults, **kw})


@pytest.mark.parametrize(
    "answer",
    [
        HW,
        _plan(),
        _plan(count="int(np.ceil(shots / F ** 2 / 100) * 100)"),  # rounded up to hundreds
    ],
)
def test_hardware_accepts_valid_answers(answer):
    assert PASSES in verdict(HARDWARE, 4, answer)


@pytest.mark.parametrize(
    ("change", "says"),
    [
        ({"swap": 1}, "not one two-qubit gate"),
        ({"swap": 0}, "routing adds"),
        ({"readout": False}, "leaves out readout"),
        ({"count": "2500"}, "dividing by F"),
        ({"count": "round(shots / F)"}, "wider than 0.02"),
        ({"count": "round(shots / F ** 3)"}, "more than 0.02 needs"),
        ({"settings": 1}, "8 settings"),
        ({"fits": "cost <= 300"}, "both limits"),
        ({"fits": 'n <= d["max_shots"]'}, "both limits"),
    ],
)
def test_hardware_names_the_mistake(change, says):
    said = verdict(HARDWARE, 4, _plan(**change))
    assert PASSES not in said
    assert says in said


# --- Hybrid Jobs: the repaired script ----------------------------------------

JOB = load_solutions(JOBS)[5]


def _edit(*pairs: tuple[str, str]) -> str:
    text = JOB
    for old, new in pairs:
        assert text.count(old) == 1, old
        text = text.replace(old, new)
    return text


@pytest.mark.parametrize(
    "answer",
    [
        JOB,
        # A checkpoint every third step.
        _edit(
            (
                "        save_job_checkpoint(",
                "        if step % 3 == 0:\n          save_job_checkpoint(",
            )
        ),
        # The legacy seeding call, and a gentler learning rate.
        _edit(
            ("np.random.default_rng(seed).uniform", "(np.random.seed(seed) or np.random).uniform"),
            ('"learning_rate", "0.4"', '"learning_rate", "0.3"'),
        ),
    ],
    ids=["canonical", "every-third-step", "legacy-seed"],
)
def test_jobs_accepts_valid_answers(answer):
    assert PASSES in verdict(JOBS, 5, answer)


@pytest.mark.parametrize(
    ("answer", "says"),
    [
        (JOB + "\nspent_tasks = 60 * 9", "61 steps"),
        (JOB + "\nspent_tasks = 61 * 8", "every energy(...) call"),
        (JOB + "\nspent_dollars = spent_tasks * 0.30", "its own fee"),
        (_edit(('steps = int(hp["steps"])', 'steps = hp["steps"]')), "cannot be interpreted"),
        (
            _edit(
                (
                    'arn = os.environ["AMZN_BRAKET_DEVICE_ARN"]',
                    'arn = "local:braket/braket.local.qubit"',
                )
            ),
            "device its job was created with",
        ),
        (_edit(('    save_job_result({"energy"', '    print({"energy"')), "save_job_result"),
        (
            _edit(
                (
                    'start, tasks = state["step"] + 1, state["tasks"]',
                    'start, tasks = 0, state["tasks"]',
                )
            ),
            "from step 0",
        ),
        (
            _edit(
                (
                    'start, tasks = state["step"] + 1, state["tasks"]',
                    'start, tasks = state["step"] + 1, 0',
                )
            ),
            "first job's",
        ),
        (
            _edit(("        if tasks + TASKS_PER_STEP > max_tasks:", "        if False:")),
            "max_tasks was 20",
        ),
        (_edit(("default_rng(seed)", "default_rng()")), "same seed"),
    ],
    ids=[
        "60-steps",
        "no-first-energy",
        "fees-only",
        "strings",
        "device",
        "result",
        "restart",
        "count",
        "cap",
        "seed",
    ],
)
def test_jobs_names_the_mistake(answer, says):
    said = verdict(JOBS, 5, answer)
    assert PASSES not in said
    assert says in said


# --- The worked examples' own numbers ----------------------------------------


def _task(section: str, spanish: bool) -> tuple[str, dict]:
    """A guide's text and its applied-task question."""
    text = (REPO_ROOT / section / ("GUIDE.es.md" if spanish else "GUIDE.md")).read_text("utf-8")
    fences = [json.loads(f) for f in re.findall(r"^```quiz\n(.*?)\n```", text, flags=re.S | re.M)]
    (task,) = [q for f in fences for q in f["questions"] if "rubric" in q]
    return text, task


BOTH = pytest.mark.parametrize("spanish", [False, True], ids=["en", "es"])


@BOTH
def test_hardware_example_follows_from_the_brief(spanish):
    from lib.utils.cost import PRICING, estimate_cost

    example = _task("02-hardware", spanish)[1]["example"]
    namespace: dict = {"np": np}
    exec(next(c for c in _cells(HARDWARE) if c.startswith("# Exercise 4:")) + HW, namespace)
    devices, plan = namespace["job_devices"], namespace["plan_run"]
    totals = {}
    for name, provider in {"A": "IQM", "B": "IonQ", "C": "Rigetti"}.items():
        spec, p = devices[name], plan(devices[name])
        # The brief says these are published rates.
        assert spec["per_shot"] == PRICING[provider]["per_shot"]
        assert spec["per_task"] == PRICING[provider]["per_task"]
        for figure in (
            f"{p['F']:.3f}",
            f"{p['shots']:,}",
            f"${p['cost'] / 8:,.2f}",
            f"${p['cost']:,.2f}",
        ):
            assert figure in example, figure
        assert f"${8 * estimate_cost(provider, shots=2500):,.2f}" in example
        totals[name] = p
    assert [totals[n]["fits"] for n in "ABC"] == [True, False, True]
    assert f"${9 * estimate_cost('IQM', shots=12_000):.2f}" in example
    # What the budget buys on B, and the error bar it leaves.
    shots = int((300 / 8 - 0.30) / 0.08)
    assert str(shots) in example and f"{1 / (totals['B']['F'] * shots**0.5):.3f}" in example
    # The same shots everywhere leaves C this wide; one gate per SWAP leaves A a fifth too wide.
    assert f"{0.02 / totals['C']['F']:.3f}" in example
    wrong = 0.993**54 * 0.98**10
    assert f"{wrong:.2f}" in example and f"{int(np.ceil(2500 / wrong**2)):,}" in example
    assert 1.15 < wrong / totals["A"]["F"] < 1.25
    # A tenth of a point of two-qubit fidelity, over 82 gates.
    ratio = (0.994 / 0.993) ** 82
    assert f"{100 * (ratio - 1):.1f}%" in example
    assert f"{totals['A']['F'] * ratio:.3f}" in example and f"{0.5 * ratio:.2f}" in example


@BOTH
def test_jobs_example_follows_from_the_script(spanish, tmp_path, monkeypatch):
    from lib.jobs import SimulatedJob, task_meter

    text, task = _task("06-hybrid-jobs", spanish)
    # Count one step's tasks by running the brief's own script on the simulator.
    broken = next(
        f for f in re.findall(r"^```python\n(.*?)\n```", text, flags=re.S | re.M) if "Garnet" in f
    )
    garnet = 'AwsDevice("arn:aws:braket:eu-north-1::device/qpu/iqm/Garnet")'
    assert broken.count(garnet) == 1
    path = tmp_path / "as_submitted.py"
    path.write_text(
        broken.replace(
            "from braket.aws import AwsDevice", "from braket.devices import LocalSimulator"
        ).replace(garnet, "LocalSimulator()"),
        "utf-8",
    )
    monkeypatch.chdir(tmp_path)

    def submit(script: Path, name: str, stop_after=None, **kw):
        with task_meter(stop_after=stop_after) as meter:
            job = SimulatedJob.create(
                device="local:braket/braket.local.qubit",
                source_module=script,
                entry_point=f"{script.stem}:main",
                job_name=name,
                wait_until_complete=True,
                **kw,
            )
        return job, meter.count

    settings = {"steps": 2, "shots": 50, "learning_rate": 0.4}
    job, count = submit(path, "as-submitted", hyperparameters=settings)
    assert (job.state(), count) == ("COMPLETED", 18)
    assert job.result() == {}, "the brief says its results are empty"
    assert (tmp_path / "results.json").exists()
    tasks = 61 * count // 2
    example = task["example"]
    for figure in (
        f"{tasks} ",
        f"${tasks * 1.75:,.2f}",
        f"${200 * 9 * 1.75:,.0f}",
        f"${46 * 9 * 1.75:.2f}",
    ):
        assert figure in example, figure

    # The script in the example is the canonical solution, and its proof is what it does.
    repaired = tmp_path / "repaired_job.py"
    fences = re.findall(r"^```\n(.*?)\n```", example, flags=re.S | re.M)
    repaired.write_text(next(f for f in fences if "def main" in f), "utf-8")
    assert repaired.read_text("utf-8").strip() in JOB
    settings = {"steps": 30, "shots": 1000, "seed": 7, "max_tasks": 1000}
    first, ran = submit(repaired, "repair-1", stop_after=60, hyperparameters=settings)
    second, more = submit(
        repaired,
        "repair-2",
        hyperparameters={**settings, "resume_from": first.name},
        copy_checkpoints_from_job=first.arn,
    )
    assert (first.state(), ran, first.metrics()["iteration_number"][-1]) == ("FAILED", 60, 5)
    assert (second.state(), more, second.metrics()["iteration_number"][0]) == ("COMPLETED", 216, 6)
    result = second.result()
    assert result["tasks"] == 270 and result["energy"] < -0.98
    for figure in ("60 + 216 = 276", "270", "steps 0 to 5", "steps 6 to 29"):
        assert figure in example


@BOTH
def test_foundations_file_runs_and_the_counts_are_possible(spanish):
    from braket.devices import LocalSimulator
    from braket.ir.openqasm import Program

    example = _task("01-foundations", spanish)[1]["example"]
    (qasm,) = re.findall(r"^```\n(OPENQASM.*?)\n```", example, flags=re.S | re.M)
    counts = LocalSimulator().run(Program(source=qasm), shots=1000).result().measurement_counts
    assert set(counts) == {"00", "11"}
    for row in re.findall(r"\| (\d+(?:, \d+){3}) \| (\d+(?:, \d+){3}) \|", example):
        assert [sum(map(int, cell.split(", "))) for cell in row] == [1000, 1000]


# --- lib.jobs.task_meter ------------------------------------------------------


def test_task_meter_counts_stops_and_restores():
    from braket.circuits import Circuit
    from braket.devices import LocalSimulator

    from lib.jobs import task_meter

    original = LocalSimulator.run
    circuit = Circuit().h(0)
    with task_meter() as meter:
        for _ in range(3):
            LocalSimulator().run(circuit, shots=10).result()
    assert meter.count == 3

    with pytest.raises(RuntimeError, match="after 2 tasks"):
        with task_meter(stop_after=2) as meter:
            for _ in range(5):
                LocalSimulator().run(circuit, shots=10)
    assert meter.count == 2
    assert LocalSimulator.run is original

    with pytest.raises(ValueError, match="zero or more"):
        with task_meter(stop_after=-1):
            pass


def test_the_unentangled_limit_is_75_percent():
    """The bound the Foundations task leans on, over random product states."""
    rng = np.random.default_rng(3)
    best = 0.0
    for _ in range(4000):
        a, b = (v / np.linalg.norm(v) for v in rng.normal(size=(2, 3)))
        # Agreement in a basis is (1 + the product of the two expectations) / 2.
        best = max(best, ((1 + a[2] * b[2]) / 2 + (1 + a[0] * b[0]) / 2) / 2)
    assert 0.74 < best <= 0.75 + 1e-12
