"""Parity tests for qcsim's hybrid-jobs surface (qcsim 0.4.0).

The section 06 notebooks run in the browser against qcsim and on a laptop
against the real SDK, so the two must agree on everything those notebooks
touch: free parameters, result types, the analytic ``shots=0`` mode, and the
files and log lines the ``braket.jobs`` helpers produce.

Real Braket is imported FIRST (see tests/test_qcsim_parity.py for why).
"""

from __future__ import annotations

from braket.circuits import Circuit as BraketCircuit  # noqa: E402
from braket.circuits import FreeParameter as BraketParameter  # noqa: E402
from braket.circuits import Observable as BraketObservable  # noqa: E402
from braket.devices import LocalSimulator as BraketSimulator  # noqa: E402
from braket import jobs as braket_jobs  # noqa: E402
from braket.jobs.metrics import log_metric as braket_log_metric  # noqa: E402

import json  # noqa: E402

import numpy as np  # noqa: E402
import pytest  # noqa: E402

from qcsim import Circuit as QCircuit  # noqa: E402
from qcsim import FreeParameter as QParameter  # noqa: E402
from qcsim import LocalSimulator as QSimulator  # noqa: E402
from qcsim import Observable as QObservable  # noqa: E402
from qcsim import aws as qcsim_aws  # noqa: E402
from qcsim import devices as qcsim_devices  # noqa: E402
from qcsim import jobs as qcsim_jobs  # noqa: E402

SDKS = [
    pytest.param((BraketCircuit, BraketParameter, BraketObservable, BraketSimulator), id="braket"),
    pytest.param((QCircuit, QParameter, QObservable, QSimulator), id="qcsim"),
]


def _both(build):
    """Run ``build(Circuit, FreeParameter, Observable, Simulator)`` on each SDK."""
    return [
        build(BraketCircuit, BraketParameter, BraketObservable, BraketSimulator),
        build(QCircuit, QParameter, QObservable, QSimulator),
    ]


def _values_equal(a, b, atol=1e-12):
    assert len(a) == len(b)
    for x, y in zip(a, b):
        assert np.allclose(np.asarray(x, dtype=float), np.asarray(y, dtype=float), atol=atol)


# ---------------------------------------------------------------------------
# Free parameters
# ---------------------------------------------------------------------------


def test_parameters_are_reported_by_name_like_braket():
    def build(C, P, _Obs, _S):
        circ = C().rx(0, P("alpha")).ry(1, P("beta")).rz(0, P("alpha")).cnot(0, 1)
        return sorted(p.name for p in circ.parameters), type(circ.parameters)

    braket, qcsim = _both(build)
    assert braket == qcsim == (["alpha", "beta"], set)


def test_numeric_circuit_has_no_parameters():
    assert (
        QCircuit().h(0).rx(0, 0.3).parameters == BraketCircuit().h(0).rx(0, 0.3).parameters == set()
    )


@pytest.mark.parametrize(
    "expr",
    [
        lambda a, b: a,
        lambda a, b: 2 * a,
        lambda a, b: a * 2,
        lambda a, b: -a,
        lambda a, b: a / 2,
        lambda a, b: a + b,
        lambda a, b: a - b + 0.25,
        lambda a, b: 2 * a + 3 * b - 1.5,
        lambda a, b: 1 - a,
    ],
)
def test_linear_parameter_expressions_bind_like_braket(expr):
    inputs = {"alpha": 0.37, "beta": -1.2}

    def build(C, P, _Obs, S):
        circ = C().h(0).rx(0, expr(P("alpha"), P("beta"))).cnot(0, 1).probability()
        return S().run(circ, shots=0, inputs=inputs).result().values

    braket, qcsim = _both(build)
    _values_equal(braket, qcsim)


@pytest.mark.parametrize("gate", ["rx", "ry", "rz", "cphaseshift", "zz"])
def test_every_parameterized_gate_accepts_a_free_parameter_like_braket(gate):
    def build(C, P, _Obs, S):
        circ = C().h(0).h(1)
        args = (0, P("theta")) if gate in {"rx", "ry", "rz"} else (0, 1, P("theta"))
        getattr(circ, gate)(*args)
        circ.h(0).probability()
        return S().run(circ, shots=0, inputs={"theta": 0.83}).result().values

    braket, qcsim = _both(build)
    _values_equal(braket, qcsim)


@pytest.mark.parametrize("sdk", SDKS)
def test_unbound_parameter_is_a_name_error_with_brakets_wording(sdk):
    C, P, _Obs, S = sdk
    circ = C().rx(0, P("theta")).cnot(0, 1)
    with pytest.raises(NameError, match="Missing input variable 'theta'"):
        S().run(circ, shots=10).result()
    with pytest.raises(NameError, match="Missing input variable 'theta'"):
        S().run(circ, shots=10, inputs={"other": 1.0}).result()


def test_extra_inputs_are_ignored_like_braket():
    def build(C, P, Obs, S):
        circ = C().rx(0, P("theta")).expectation(observable=Obs.Z(), target=0)
        return S().run(circ, shots=0, inputs={"theta": 1.0, "unused": 9.0}).result().values

    braket, qcsim = _both(build)
    _values_equal(braket, qcsim)


@pytest.mark.parametrize("sdk", SDKS)
def test_free_parameter_name_validation_matches_braket(sdk):
    _C, P, _Obs, _S = sdk
    with pytest.raises(TypeError, match="must be strings"):
        P(3)
    with pytest.raises(ValueError, match="non empty"):
        P("")
    assert P("theta") == P("theta")
    assert len({P("theta"), P("theta"), P("phi")}) == 2


def test_adjoint_of_a_parameterized_circuit_matches_braket():
    def build(C, P, _Obs, S):
        circ = C().h(0).rx(0, P("theta")).cnot(0, 1).zz(0, 1, P("theta"))
        inverse = circ.adjoint()
        names = [ins.operator.name for ins in inverse.instructions]
        # U followed by U-dagger is the identity for every value of theta.
        both = C().add_circuit(circ).add_circuit(inverse).probability()
        return names, S().run(both, shots=0, inputs={"theta": 0.61}).result().values

    (b_names, b_values), (q_names, q_values) = _both(build)
    assert b_names == q_names
    _values_equal(b_values, q_values)
    assert np.allclose(q_values[0], [1, 0, 0, 0])


def test_a_product_of_two_parameters_is_refused_not_miscomputed():
    with pytest.raises(NotImplementedError, match="linear parameter expressions"):
        QParameter("a") * QParameter("b")


def test_unbound_circuit_prints_its_unassigned_parameters_like_braket():
    text = str(QCircuit().rx(0, QParameter("theta")).cnot(0, 1))
    assert text.endswith("Unassigned parameters: [theta].")
    assert str(BraketCircuit().rx(0, BraketParameter("theta")).cnot(0, 1)).endswith(
        "Unassigned parameters: [theta]."
    )


# ---------------------------------------------------------------------------
# Result types, analytic mode
# ---------------------------------------------------------------------------


OBSERVABLE_CASES = [
    ("Z on q0", lambda Obs: (Obs.Z(), 0)),
    ("X on q0", lambda Obs: (Obs.X(), 0)),
    ("Y on q1", lambda Obs: (Obs.Y(), 1)),
    ("ZZ", lambda Obs: (Obs.Z() @ Obs.Z(), [0, 1])),
    ("XX", lambda Obs: (Obs.X() @ Obs.X(), [0, 1])),
    ("XY reversed targets", lambda Obs: (Obs.X() @ Obs.Y(), [1, 0])),
    ("IZ", lambda Obs: (Obs.I() @ Obs.Z(), [0, 1])),
    ("ZXY on three", lambda Obs: (Obs.Z() @ Obs.X() @ Obs.Y(), [2, 0, 1])),
]


def _entangled(C):
    return C().ry(0, 0.7).rx(1, 1.1).cnot(0, 1).rz(1, 0.4).h(2).cnot(2, 0).ry(2, -0.9)


@pytest.mark.parametrize("_name,case", OBSERVABLE_CASES, ids=[c[0] for c in OBSERVABLE_CASES])
def test_exact_expectation_matches_braket(_name, case):
    def build(C, _P, Obs, S):
        observable, target = case(Obs)
        circ = _entangled(C).expectation(observable=observable, target=target)
        return S().run(circ, shots=0).result().values

    braket, qcsim = _both(build)
    _values_equal(braket, qcsim)
    assert isinstance(qcsim[0], float)


def test_several_result_types_come_back_in_request_order_like_braket():
    def build(C, _P, Obs, S):
        circ = _entangled(C)
        circ.expectation(observable=Obs.Z() @ Obs.Z(), target=[0, 1])
        circ.probability(target=[2, 0])
        circ.expectation(observable=Obs.X(), target=2)
        circ.probability()
        return S().run(circ, shots=0).result().values

    braket, qcsim = _both(build)
    _values_equal(braket, qcsim)
    assert [np.asarray(v).shape for v in qcsim] == [(), (4,), (), (8,)]


@pytest.mark.parametrize("target", [None, 0, 1, [1, 0], [2, 1], [0, 1, 2], [2, 0, 1]])
def test_exact_probability_and_its_marginals_match_braket(target):
    def build(C, _P, _Obs, S):
        circ = _entangled(C)
        circ.probability() if target is None else circ.probability(target=target)
        return S().run(circ, shots=0).result().values

    braket, qcsim = _both(build)
    _values_equal(braket, qcsim)


def test_result_type_requests_chain_and_return_the_circuit_like_braket():
    for C, Obs in ((BraketCircuit, BraketObservable), (QCircuit, QObservable)):
        circ = C().h(0)
        assert circ.expectation(observable=Obs.Z(), target=0) is circ
        assert circ.probability() is circ


def test_result_types_do_not_change_depth_like_braket():
    def build(C, _P, Obs, _S):
        circ = C().h(0).cnot(0, 1)
        circ.probability()
        circ.expectation(observable=Obs.Z(), target=0)
        return circ.depth, circ.qubit_count

    braket, qcsim = _both(build)
    assert braket == qcsim == (2, 2)


@pytest.mark.parametrize("sdk", SDKS)
def test_shots_zero_without_a_result_type_is_refused_with_brakets_wording(sdk):
    C, _P, _Obs, S = sdk
    with pytest.raises(ValueError, match="No result types specified for circuit and shots=0"):
        S().run(C().h(0), shots=0).result()


@pytest.mark.parametrize("sdk", SDKS)
def test_an_analytic_run_reports_no_measurements_like_braket(sdk):
    C, _P, Obs, S = sdk
    result = S().run(C().h(0).expectation(observable=Obs.Z(), target=0), shots=0).result()
    assert result.measurements is None
    assert result.measurement_counts is None
    assert result.measurement_probabilities is None
    assert result.measured_qubits is None


def test_observable_qubit_counts_match_braket():
    for Obs in (BraketObservable, QObservable):
        assert Obs.Z().qubit_count == 1
        assert (Obs.Z() @ Obs.X()).qubit_count == 2
        assert (Obs.Z() @ Obs.X() @ Obs.Y()).qubit_count == 3


def test_expectation_with_the_wrong_number_of_targets_is_refused():
    with pytest.raises(ValueError):
        QCircuit().h(0).expectation(observable=QObservable.Z() @ QObservable.Z(), target=0)
    with pytest.raises(ValueError):
        BraketCircuit().h(0).expectation(
            observable=BraketObservable.Z() @ BraketObservable.Z(), target=0
        )


# ---------------------------------------------------------------------------
# Result types, sampled
# ---------------------------------------------------------------------------

SHOTS = 4000
SIGMA = 4.0


def _exact(build_circuit, case):
    observable, target = case(BraketObservable)
    circ = build_circuit(BraketCircuit).expectation(observable=observable, target=target)
    return BraketSimulator().run(circ, shots=0).result().values[0]


@pytest.mark.parametrize("_name,case", OBSERVABLE_CASES, ids=[c[0] for c in OBSERVABLE_CASES])
def test_sampled_expectation_estimates_brakets_exact_value(_name, case):
    """qcsim's seeded estimate against Braket's EXACT value: one sample, no flake."""
    qcsim_devices._seed_sampler(11)
    observable, target = case(QObservable)
    circ = _entangled(QCircuit).expectation(observable=observable, target=target)
    estimate = QSimulator().run(circ, shots=SHOTS).result().values[0]
    exact = _exact(_entangled, case)
    # A +/-1 outcome has variance 1 - mean^2 <= 1.
    assert abs(estimate - exact) < SIGMA / np.sqrt(SHOTS)


def test_sampled_probability_matches_the_counts_and_brakets_exact_vector():
    qcsim_devices._seed_sampler(5)
    result = QSimulator().run(_entangled(QCircuit).probability(), shots=SHOTS).result()
    probs = result.values[0]
    # The vector is exactly the histogram of the same shots...
    for bits, count in result.measurement_counts.items():
        assert probs[int(bits, 2)] == pytest.approx(count / SHOTS)
    # ...and it estimates Braket's exact distribution.
    exact = (
        BraketSimulator().run(_entangled(BraketCircuit).probability(), shots=0).result().values[0]
    )
    assert np.all(np.abs(probs - exact) < SIGMA * np.sqrt(exact * (1 - exact) / SHOTS) + 1e-9)


def test_sampled_marginal_probability_follows_the_target_order():
    qcsim_devices._seed_sampler(3)
    circ = QCircuit().x(0).h(1).cnot(1, 2)  # q0 is always 1
    result = QSimulator().run(circ.probability(target=[1, 0]), shots=SHOTS).result()
    probs = result.values[0]  # index = (q1 bit, q0 bit)
    assert probs[0b00] == 0 and probs[0b10] == 0
    assert probs[0b01] + probs[0b11] == pytest.approx(1.0)


@pytest.mark.parametrize("target", [[1, 0], [0, 2], [2, 0, 1], [1, 2, 0], [2, 1, 0]])
def test_sampled_marginal_uses_the_same_bit_order_as_brakets_exact_marginal(target):
    qcsim_devices._seed_sampler(9)
    estimate = QSimulator().run(_entangled(QCircuit).probability(target=target), shots=SHOTS)
    estimate = estimate.result().values[0]
    exact = BraketSimulator().run(_entangled(BraketCircuit).probability(target=target), shots=0)
    exact = exact.result().values[0]
    assert np.all(np.abs(estimate - exact) < SIGMA * np.sqrt(exact * (1 - exact) / SHOTS) + 1e-9)


@pytest.mark.parametrize("sdk", SDKS)
def test_two_bases_on_one_qubit_cannot_be_sampled_together(sdk):
    C, _P, Obs, S = sdk
    circ = C().h(0).h(1)
    circ.expectation(observable=Obs.X(), target=0)
    circ.expectation(observable=Obs.Z(), target=0)
    # Analytic mode has no shots to share, so both are fine there.
    assert len(S().run(circ, shots=0).result().values) == 2
    with pytest.raises(ValueError, match="cannot be sampled simultaneously"):
        S().run(circ, shots=10).result()


def test_a_deterministic_sampled_expectation_is_exact():
    # |++> is the +1 eigenstate of XX: every shot must agree.
    circ = (
        QCircuit()
        .h(0)
        .h(1)
        .expectation(observable=QObservable.X() @ QObservable.X(), target=[0, 1])
    )
    result = QSimulator().run(circ, shots=200).result()
    assert result.values == [1.0]
    assert dict(result.measurement_counts) == {"00": 200}


# ---------------------------------------------------------------------------
# braket.jobs helpers: same files, same lines
# ---------------------------------------------------------------------------


@pytest.fixture
def job_env(tmp_path, monkeypatch):
    def make(name):
        directory = tmp_path / name
        directory.mkdir()
        return directory

    def use(directory, job_name="parity-job"):
        monkeypatch.setenv("AMZN_BRAKET_JOB_RESULTS_DIR", str(directory))
        monkeypatch.setenv("AMZN_BRAKET_CHECKPOINT_DIR", str(directory))
        monkeypatch.setenv("AMZN_BRAKET_JOB_NAME", job_name)

    return make, use


def _files(directory):
    return {p.name: json.loads(p.read_text()) for p in sorted(directory.iterdir())}


def test_save_job_result_writes_the_same_file_as_braket(job_env):
    make, use = job_env
    written = {}
    for name, api in (("braket", braket_jobs), ("qcsim", qcsim_jobs)):
        directory = make(name)
        use(directory)
        api.save_job_result({"final_energy": -1.25, "optimal_params": [0.1, 0.2]})
        api.save_job_result({"iterations": 12})  # a second call merges
        api.save_job_result(3.5)  # a bare value is wrapped
        written[name] = _files(directory)
        assert api.load_job_result() == {
            "final_energy": -1.25,
            "optimal_params": [0.1, 0.2],
            "iterations": 12,
            "result": 3.5,
        }
    assert written["braket"] == written["qcsim"]
    assert list(written["qcsim"]) == ["results.json"]


@pytest.mark.parametrize("suffix", ["", "best"])
def test_checkpoints_are_interchangeable_with_braket(job_env, suffix):
    make, use = job_env
    data = {"iteration": 40, "params": [0.3, -0.7], "note": "resume here"}
    written = {}
    for name, api in (("braket", braket_jobs), ("qcsim", qcsim_jobs)):
        directory = make(name)
        use(directory)
        api.save_job_checkpoint(data, checkpoint_file_suffix=suffix)
        written[name] = _files(directory)
    assert written["braket"] == written["qcsim"]
    expected_name = "parity-job_best.json" if suffix else "parity-job.json"
    assert list(written["qcsim"]) == [expected_name]

    # Each SDK reads the other's file: a checkpoint written in the browser
    # format is a checkpoint the real SDK resumes from, and vice versa.
    use(make("cross-a"))
    braket_jobs.save_job_checkpoint(data, checkpoint_file_suffix=suffix)
    assert qcsim_jobs.load_job_checkpoint("parity-job", suffix) == data
    use(make("cross-b"))
    qcsim_jobs.save_job_checkpoint(data, checkpoint_file_suffix=suffix)
    assert braket_jobs.load_job_checkpoint("parity-job", suffix) == data


@pytest.mark.parametrize("api", [braket_jobs, qcsim_jobs], ids=["braket", "qcsim"])
def test_checkpoint_errors_match_braket(job_env, api):
    make, use = job_env
    use(make("empty"))
    with pytest.raises(ValueError, match="checkpoint_data argument cannot be empty"):
        api.save_job_checkpoint({})
    with pytest.raises(FileNotFoundError):
        api.load_job_checkpoint("never-saved")
    # The real signature has no job_name: the name comes from the environment.
    with pytest.raises(TypeError):
        api.save_job_checkpoint({"a": 1}, job_name="x")


def test_log_metric_prints_the_same_line_as_braket(capsys):
    from qcsim.jobs import log_metric as qcsim_log_metric

    lines = {}
    for name, log in (("braket", braket_log_metric), ("qcsim", qcsim_log_metric)):
        log(metric_name="energy", value=-0.5, timestamp=1700000000.5, iteration_number=3)
        log(metric_name="p11", value=0.25, timestamp=1700000001.0)
        log("loss", 1.0, 1700000002.0, 0)
        lines[name] = capsys.readouterr().out
    assert lines["braket"] == lines["qcsim"]
    assert lines["qcsim"].splitlines()[0] == (
        "Metrics - timestamp=1700000000.5; energy=-0.5; iteration_number=3;"
    )


def test_environment_getters_match_braket(monkeypatch, tmp_path):
    names = [
        "get_job_name",
        "get_job_device_arn",
        "get_results_dir",
        "get_checkpoint_dir",
        "get_input_data_dir",
        "get_hyperparameters",
    ]
    for var in (
        "AMZN_BRAKET_JOB_NAME",
        "AMZN_BRAKET_DEVICE_ARN",
        "AMZN_BRAKET_JOB_RESULTS_DIR",
        "AMZN_BRAKET_CHECKPOINT_DIR",
        "AMZN_BRAKET_INPUT_DIR",
        "AMZN_BRAKET_HP_FILE",
    ):
        monkeypatch.delenv(var, raising=False)
    # Outside a job: the documented fallbacks.
    for name in names:
        assert getattr(qcsim_jobs, name)() == getattr(braket_jobs, name)(), name

    hp_file = tmp_path / "hp.json"
    hp_file.write_text(json.dumps({"iterations": "100", "lr": "0.5"}))
    monkeypatch.setenv("AMZN_BRAKET_JOB_NAME", "j")
    monkeypatch.setenv("AMZN_BRAKET_DEVICE_ARN", "local:braket/braket.local.qubit")
    monkeypatch.setenv("AMZN_BRAKET_JOB_RESULTS_DIR", "/r")
    monkeypatch.setenv("AMZN_BRAKET_CHECKPOINT_DIR", "/c")
    monkeypatch.setenv("AMZN_BRAKET_INPUT_DIR", "/i")
    monkeypatch.setenv("AMZN_BRAKET_HP_FILE", str(hp_file))
    for name in names:
        assert getattr(qcsim_jobs, name)() == getattr(braket_jobs, name)(), name
    assert qcsim_jobs.get_hyperparameters() == {"iterations": "100", "lr": "0.5"}


def test_checkpoint_config_fields_match_braket():
    from braket.jobs.config import CheckpointConfig as BraketCheckpointConfig

    ours = qcsim_jobs.CheckpointConfig(s3Uri="s3://bucket/x", localPath="/opt/jobs/checkpoints")
    theirs = BraketCheckpointConfig(s3Uri="s3://bucket/x", localPath="/opt/jobs/checkpoints")
    assert (ours.s3Uri, ours.localPath) == (theirs.s3Uri, theirs.localPath)
    assert qcsim_jobs.CheckpointConfig().localPath == BraketCheckpointConfig().localPath


# ---------------------------------------------------------------------------
# braket.aws in the browser: importable, and honest about what it cannot do
# ---------------------------------------------------------------------------


def test_aws_placeholders_refuse_every_use_and_say_what_to_do():
    with pytest.raises(qcsim_aws.AwsUnavailableError, match="SimulatedJob"):
        qcsim_aws.AwsQuantumJob.create(device="local:x", source_module="m.py")
    with pytest.raises(qcsim_aws.AwsUnavailableError, match="LocalSimulator"):
        qcsim_aws.AwsDevice("arn:aws:braket:::device/quantum-simulator/amazon/sv1")
    with pytest.raises(qcsim_aws.AwsUnavailableError):
        qcsim_aws.AwsSession()
    # The terminal states a polling loop compares against are the real ones.
    from braket.aws import AwsQuantumJob as RealJob

    assert set(qcsim_aws.AwsQuantumJob.TERMINAL_STATES) == set(RealJob.TERMINAL_STATES)
