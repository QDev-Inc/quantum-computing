"""Production QML training job for Braket Hybrid Jobs.

Hyperparameters (all optional, all arrive as strings):
    n_layers, epochs, learning_rate, n_shots
    n_samples         size of the built-in toy dataset (default 100)
    checkpoint_every  save a checkpoint every N epochs (default 10)
    seed              seed for the starting weights (default: unseeded)
    resume_from       NAME of an earlier job to continue from. Create the new job
                      with copy_checkpoints_from_job=<that job's ARN> as well.

Follows the job contract the section's notebooks teach: hyperparameters come from
get_hyperparameters(), the device from AMZN_BRAKET_DEVICE_ARN, and a resumed job
loads the EARLIER job's checkpoint by name.
"""

import os
import numpy as np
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


def two_moons(n_samples, noise=0.1, seed=42):
    """Two interleaving half-circles, labels 0 and 1. NumPy only, so the job
    needs no extra package for its built-in dataset."""
    rng = np.random.default_rng(seed)
    n_upper = n_samples // 2
    n_lower = n_samples - n_upper
    t_upper = np.linspace(0, np.pi, n_upper)
    t_lower = np.linspace(0, np.pi, n_lower)
    upper = np.column_stack([np.cos(t_upper), np.sin(t_upper)])
    lower = np.column_stack([1 - np.cos(t_lower), 0.5 - np.sin(t_lower)])
    X = np.vstack([upper, lower]) + rng.normal(0.0, noise, size=(n_samples, 2))
    y = np.concatenate([np.zeros(n_upper, dtype=int), np.ones(n_lower, dtype=int)])
    order = rng.permutation(n_samples)
    return X[order], y[order]


def main():
    # Hyperparameters arrive as strings, through the file Braket names in
    # AMZN_BRAKET_HP_FILE. get_hyperparameters() reads it.
    hp = get_hyperparameters()
    n_layers = int(hp.get("n_layers", "3"))
    epochs = int(hp.get("epochs", "50"))
    learning_rate = float(hp.get("learning_rate", "0.1"))
    shots = int(hp.get("n_shots", "1000"))
    n_samples = int(hp.get("n_samples", "100"))
    checkpoint_every = int(hp.get("checkpoint_every", "10"))
    resume_from = hp.get("resume_from")  # the EARLIER job's name, if any
    if n_layers < 1 or epochs < 1 or shots < 1 or n_samples < 4:
        raise ValueError(
            "need n_layers >= 1, epochs >= 1, n_shots >= 1 and n_samples >= 4; got "
            f"n_layers={n_layers}, epochs={epochs}, n_shots={shots}, n_samples={n_samples}"
        )
    rng = np.random.default_rng(int(hp["seed"])) if "seed" in hp else np.random.default_rng()

    # Load training data
    input_dir = os.environ.get("AMZN_BRAKET_INPUT_DIR", "")
    data_file = os.path.join(input_dir, "training_data.npz") if input_dir else None

    if data_file and os.path.exists(data_file):
        data = np.load(data_file)
        X_train, y_train = data["X"], data["y"]
    else:
        # Built-in toy dataset (two moons)
        X_train, y_train = two_moons(n_samples)
        # Normalize to [0, pi]
        X_train = (
            (X_train - X_train.min(axis=0)) / (X_train.max(axis=0) - X_train.min(axis=0)) * np.pi
        )

    n_qubits = X_train.shape[1]

    # Resume from the earlier job's last checkpoint, or start fresh. A fresh job
    # has no checkpoint to load, and load_job_checkpoint would raise on it.
    if resume_from:
        state = load_job_checkpoint(resume_from)
        params = np.array(state["params"])
        start_epoch = int(state["epoch"])
        print(f"Resumed from {resume_from} at epoch {start_epoch}")
    else:
        params = rng.uniform(-np.pi, np.pi, size=(n_layers, n_qubits))
        start_epoch = 0
        print("No job to resume from; starting fresh at epoch 0")
    if params.shape != (n_layers, n_qubits):
        raise ValueError(
            f"the checkpoint holds weights of shape {params.shape} but this job needs "
            f"{(n_layers, n_qubits)}"
        )

    device = job_device()

    from lib.ml.classifiers import build_vqc_circuit

    for epoch in range(start_epoch, epochs):
        epoch_loss = 0.0
        correct = 0
        gradients = np.zeros_like(params)

        for x, y in zip(X_train, y_train):
            circuit = build_vqc_circuit(n_qubits, n_layers, x, params)
            result = device.run(circuit, shots=shots).result()
            prob_zero = result.measurement_counts.get("0" * n_qubits, 0) / shots
            prediction = 1.0 - prob_zero

            loss = (prediction - y) ** 2
            epoch_loss += loss
            correct += int((prediction > 0.5) == y)

        avg_loss = epoch_loss / len(X_train)
        accuracy = correct / len(X_train)

        log_metric(metric_name="loss", value=float(avg_loss), iteration_number=epoch)
        log_metric(metric_name="accuracy", value=accuracy, iteration_number=epoch)

        # Checkpoint the weights this epoch STARTED with, named after THIS job, so a
        # resumed job repeats this epoch and loses no update.
        if epoch % checkpoint_every == 0:
            save_job_checkpoint({"params": params.tolist(), "epoch": epoch})

        # Simple gradient update (finite differences for speed)
        eps = 0.01
        for layer in range(n_layers):
            for q in range(n_qubits):
                params[layer, q] += eps
                loss_plus = (
                    sum(
                        (
                            1.0
                            - device.run(
                                build_vqc_circuit(n_qubits, n_layers, x, params), shots=shots
                            )
                            .result()
                            .measurement_counts.get("0" * n_qubits, 0)
                            / shots
                            - y
                        )
                        ** 2
                        for x, y in zip(X_train[:10], y_train[:10])
                    )
                    / 10
                )
                params[layer, q] -= 2 * eps
                loss_minus = (
                    sum(
                        (
                            1.0
                            - device.run(
                                build_vqc_circuit(n_qubits, n_layers, x, params), shots=shots
                            )
                            .result()
                            .measurement_counts.get("0" * n_qubits, 0)
                            / shots
                            - y
                        )
                        ** 2
                        for x, y in zip(X_train[:10], y_train[:10])
                    )
                    / 10
                )
                params[layer, q] += eps
                gradients[layer, q] = (loss_plus - loss_minus) / (2 * eps)

        params -= learning_rate * gradients

    save_job_result(
        {
            "optimal_params": params.tolist(),
            "final_loss": float(avg_loss),
            "final_accuracy": float(accuracy),
            "epochs_completed": epochs,
        }
    )


if __name__ == "__main__":
    main()
