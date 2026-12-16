"""Production QAOA MaxCut solver for Braket Hybrid Jobs.

Usage as a Hybrid Job:
    job = AwsQuantumJob.create(
        source_module="06-hybrid-jobs/algorithms/qaoa_maxcut_job.py",
        device="arn:aws:braket:::device/quantum-simulator/amazon/sv1",
        hyperparameters={"n_layers": "2", "n_shots": "1000", "maxiter": "100"},
        ...
    )

Hyperparameters (all optional, all arrive as strings):
    n_layers          QAOA depth p (default 2)
    n_shots           shots per circuit (default 1000)
    maxiter           optimizer evaluations (default 100)
    checkpoint_every  save a checkpoint every N evaluations (default 10)
    seed              seed for the starting angles (default: unseeded)
    resume_from       NAME of an earlier job to continue from. Create the new job
                      with copy_checkpoints_from_job=<that job's ARN> as well.

It follows the job contract the section's notebooks teach: hyperparameters come
from get_hyperparameters(), the device from AMZN_BRAKET_DEVICE_ARN, and a resumed
job loads the EARLIER job's checkpoint by name.
"""

import os
import json
import numpy as np
from braket.circuits import Circuit
from braket.jobs import (
    get_hyperparameters,
    load_job_checkpoint,
    save_job_checkpoint,
    save_job_result,
)
from braket.jobs.metrics import log_metric


def job_device():
    """The device this job was created with.

    Braket puts the job's device in AMZN_BRAKET_DEVICE_ARN. A real device has an
    ARN ("arn:aws:braket:..."); a local run, and a SimulatedJob, pass a "local:..."
    name or nothing, and those get the free LocalSimulator.
    """
    arn = os.environ.get("AMZN_BRAKET_DEVICE_ARN", "")
    if arn.startswith("arn:"):
        from braket.aws import AwsDevice

        return AwsDevice(arn)
    from braket.devices import LocalSimulator

    return LocalSimulator()


def qaoa_circuit(graph_edges, n_qubits, gammas, betas):
    """Build QAOA circuit for MaxCut."""
    circuit = Circuit()
    n_layers = len(gammas)

    # Initial superposition
    for q in range(n_qubits):
        circuit.h(q)

    for layer in range(n_layers):
        # Cost unitary: exp(-i * gamma * C)
        for i, j in graph_edges:
            circuit.cnot(i, j)
            circuit.rz(j, gammas[layer])
            circuit.cnot(i, j)

        # Mixer unitary: exp(-i * beta * B)
        for q in range(n_qubits):
            circuit.rx(q, 2 * betas[layer])

    return circuit


def maxcut_cost(bitstring, graph_edges):
    """Compute MaxCut cost for a given bitstring."""
    cost = 0
    for i, j in graph_edges:
        if bitstring[i] != bitstring[j]:
            cost += 1
    return cost


def main():
    # Hyperparameters arrive as strings, through the file Braket names in
    # AMZN_BRAKET_HP_FILE. get_hyperparameters() reads it.
    hp = get_hyperparameters()
    n_layers = int(hp.get("n_layers", "2"))
    n_shots = int(hp.get("n_shots", "1000"))
    maxiter = int(hp.get("maxiter", "100"))
    checkpoint_every = int(hp.get("checkpoint_every", "10"))
    resume_from = hp.get("resume_from")  # the EARLIER job's name, if any
    if n_layers < 1:
        raise ValueError(f"hyperparameter n_layers must be >= 1, got {n_layers}")
    if n_shots < 1:
        raise ValueError(f"hyperparameter n_shots must be >= 1, got {n_shots}")
    rng = np.random.default_rng(int(hp["seed"])) if "seed" in hp else np.random.default_rng()

    # Load graph from input (or use default)
    input_dir = os.environ.get("AMZN_BRAKET_INPUT_DIR", "")
    graph_file = os.path.join(input_dir, "graph.json") if input_dir else None

    if graph_file and os.path.exists(graph_file):
        with open(graph_file) as f:
            graph_data = json.load(f)
        graph_edges = [tuple(e) for e in graph_data["edges"]]
        n_qubits = graph_data["n_nodes"]
    else:
        # Default: triangle graph
        graph_edges = [(0, 1), (1, 2), (0, 2)]
        n_qubits = 3

    device = job_device()

    # Resume from the earlier job's last checkpoint, or start fresh. A fresh job
    # has no checkpoint to load, and load_job_checkpoint would raise on it.
    if resume_from:
        state = load_job_checkpoint(resume_from)
        params = np.array(state["params"])
        evaluations_done = int(state["evaluations"])
        print(f"Resumed from {resume_from} after {evaluations_done} evaluations")
    else:
        params = rng.uniform(0, np.pi, size=2 * n_layers)
        evaluations_done = 0
        print("No job to resume from; starting fresh")
    if len(params) != 2 * n_layers:
        raise ValueError(
            f"the checkpoint holds {len(params)} angles but n_layers={n_layers} needs {2 * n_layers}"
        )

    # Optimization loop
    from scipy.optimize import minimize

    best_cost = float("inf")
    best_params = params.copy()
    evaluations = evaluations_done

    def cost_fn(params):
        nonlocal best_cost, best_params, evaluations
        gammas = params[:n_layers]
        betas = params[n_layers:]

        circuit = qaoa_circuit(graph_edges, n_qubits, gammas, betas)

        # No fallback to another device: if the chosen device fails, the job
        # should fail loudly, not finish on a simulator and report it as hardware.
        result = device.run(circuit, shots=n_shots).result()

        # Compute expected MaxCut cost
        counts = result.measurement_counts
        total = sum(counts.values())
        expected_cost = sum(
            maxcut_cost(bs, graph_edges) * count / total for bs, count in counts.items()
        )

        neg_cost = -expected_cost  # Minimize negative cost = maximize cut
        if neg_cost < best_cost:
            best_cost = neg_cost
            best_params = params.copy()

        log_metric(metric_name="maxcut_value", value=expected_cost, iteration_number=evaluations)
        evaluations += 1
        if evaluations % checkpoint_every == 0:
            # Named after THIS job; a later job resumes with resume_from=<this job's name>.
            save_job_checkpoint({"evaluations": evaluations, "params": best_params.tolist()})
        return neg_cost

    remaining = max(maxiter - evaluations_done, 1)
    minimize(cost_fn, params, method="COBYLA", options={"maxiter": remaining})

    # Save results
    gammas = best_params[:n_layers]
    betas = best_params[n_layers:]
    final_circuit = qaoa_circuit(graph_edges, n_qubits, gammas, betas)
    # The read-out of the best angles is sampled on the free local simulator, so the
    # job does not pay for one more large batch on the device.
    from braket.devices import LocalSimulator

    final_result = LocalSimulator().run(final_circuit, shots=n_shots * 10).result()
    counts = final_result.measurement_counts
    best_bitstring = max(counts, key=lambda bs: maxcut_cost(bs, graph_edges))

    save_job_result(
        {
            "optimal_params": best_params.tolist(),
            "best_cut_value": maxcut_cost(best_bitstring, graph_edges),
            "best_partition": best_bitstring,
            "n_edges": len(graph_edges),
            "graph_edges": graph_edges,
            "evaluations": evaluations,
        }
    )


if __name__ == "__main__":
    main()
