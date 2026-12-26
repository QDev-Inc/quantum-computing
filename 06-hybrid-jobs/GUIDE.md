# Production Hybrid Quantum-Classical Jobs

Everything in this curriculum so far has run from a notebook on your laptop: build a circuit, submit it, wait, read the result. That is exactly how you should learn — and exactly how you should not run a real variational algorithm. A VQE that scans a molecule's bond lengths submits thousands of circuits, each waiting in a shared device queue, each iteration blocking on the last. Run that from a notebook and you will spend a weekend babysitting it. This final module is about handing that loop to AWS: packaging the VQE you built in the Quantum Chemistry lesson as a managed **Hybrid Job** that gets priority access to the hardware, compiles once, checkpoints itself, streams its own metrics, and tears itself down when it is done.

## Learning Objectives

After completing this section, you will be able to:
- Decide when to use Braket Hybrid Jobs vs. standalone quantum tasks
- Create, submit, monitor, and retrieve results from hybrid jobs
- Use parametric compilation to accelerate iterative algorithms
- Implement checkpointing for fault-tolerant long-running jobs
- Build custom containers for specialized job environments
- Set up cost controls, monitoring, and production-grade error handling

## Prerequisites

- Completed: every earlier section
- AWS credentials with Braket and IAM permissions (run `make deploy-infra`), only to submit a real job: five of the seven notebooks need no AWS account
- Understanding of variational algorithms (VQE, QAOA, QML training loops)

---

## When a Job Earns Its Keep

The decision is not "hybrid jobs are better." A single circuit you are debugging interactively has no business inside a job — the container startup alone is pure overhead. The break-even is about *iteration*. A standalone task is fire-and-forget: you submit it and it joins the back of the device's general queue, behind everyone else on Earth. For one circuit, fine. For a five-hundred-iteration optimization where each step depends on the last, that queue wait is paid *five hundred times over*, and your classical optimizer sits idle between every one.

```qcard
{"id":"hybrid-break-even-iteration","prompt":"What is the key factor that determines whether a Braket Hybrid Job beats a standalone task on wall-clock time?","answer":"Iteration. In a standalone task each iteration rejoins the back of the device's general queue, so a high-iteration loop pays that queue wait once per step; a Hybrid Job gives priority access so iterations run back-to-back. High queue wait plus many iterations favors the job; a few quick iterations favors standalone."}
```

A Hybrid Job changes the economics. Braket spins up a managed classical instance, runs your script there, and — crucially — the quantum tasks it submits get **priority access**: they jump to the front of the device queue and run back-to-back. You trade a per-hour instance charge for the elimination of all that repeated queueing. Move the sliders below to feel the trade — where the queue wait is real and the iteration count is high, the job wins on wall-clock by a landslide; for a handful of quick iterations, the standalone path is cheaper and simpler.

```qjob
{ "iterations": 60, "tasksPerIteration": 8, "shots": 1000, "provider": "IonQ", "instance": "ml.m5.large", "queueWaitSec": 45, "taskSec": 2 }
```

**Use a Hybrid Job when** your algorithm iterates between quantum and classical steps (VQE, QAOA, QML training), needs priority access, benefits from parametric compilation, runs longer than a few minutes, or wants checkpointing and metrics. **Use standalone tasks when** you are running a single circuit, exploring interactively, or genuinely do not need priority.

Before moving on, price one turn of that prepare-measure-update loop yourself. A parameter-shift gradient needs two circuit evaluations per parameter. Submitted one by one, as the loops in this course do, every evaluation is its own task with its own flat fee. The tasks-per-iteration slider above is that count, and it multiplies the whole quantum bill.

```qcostestimate
{"id":"hybrid-cost-iteration-1","prompt":"Your VQE ansatz has 4 parameters and the optimizer takes one gradient step on IonQ. The parameter-shift rule needs 2 evaluations per parameter, so the iteration submits 4 × 2 = 8 tasks at 100 shots each. What does that single iteration cost in quantum charges?","provider":"IonQ","shots":100,"tasks":8,"hint":"Each of the 8 shift evaluations is its own task: a flat {perTask} fee plus {shots} shots × {perShot}. The trap is pricing an iteration like one submission — one gradient step alone is 2 × P tasks, each paying both fees."}
```

## Inside a Hybrid Job

When you call `AwsQuantumJob.create(...)`, Braket assembles a self-contained execution environment around your code:

```
+-------------------+        +-------------------+
|  Your Algorithm   | -----> | Quantum Device    |
|  (EC2 container)  | <----- | (QPU or Simulator)|
|                   |        +-------------------+
|  Classical logic  |
|  Optimization     |        +-------------------+
|  Data processing  | -----> | S3 Results Bucket |
+-------------------+        +-------------------+
        |
        v
+-------------------+
| CloudWatch Metrics|
+-------------------+
```

You provide an algorithm script (the entry point), optional hyperparameters, and input data. Braket provides the container, the SDK, priority QPU access, and the metrics pipeline. While your script runs, the quantum tasks it submits carry a job token that marks them as priority work — without it, each iteration might wait minutes or hours in the general queue; with it, iterations complete one after another. When the script finishes, results land in S3, metrics and logs in CloudWatch, and the container is torn down so you stop paying for it.

The `device` you pass to `create(...)` does two things. Tasks sent to that device get the priority, and its ARN is put in the `AMZN_BRAKET_DEVICE_ARN` environment variable for your script to read. It does not hold the script to that device. A script that opens `AwsDevice(...)` with an ARN typed into the code uses that machine whatever you passed, so a job created with a simulator can still bill a QPU. Read the device from the variable, as notebook 1 does.

What comes back is what you save in the right place. `save_job_result()` writes to the job's results directory, and Braket uploads that directory. A file your script writes to its working directory goes away with the container.

```qcard
{"id":"hybrid-priority-job-token","prompt":"Inside a Hybrid Job, what gives the quantum tasks priority access to the device instead of waiting in the general queue?","answer":"A job token. While your script runs, every quantum task it submits carries a job token that marks it as priority work, so iterations jump to the front of the device queue and complete one after another."}
```

Strip away the container and the token, though, and each priority task is still just a circuit and a shot count. Read one mid-training task the way the device's sampler does — it reports which basis states show up, never the signs on their amplitudes:

```qpredict
{"id":"hybrid-predict-priority-task-1","prompt":"Mid-training, your job submits this priority task: RY(1.5708) on qubit 0, CNOT 0→1, then RY(3.1416) on qubit 1. Which basis states can the task's shots ever return?","program":"RY 0 1.5708\nCNOT 0 1\nRY 1 3.1416","mode":"nonzero-states","hint":"The first two gates build the Bell pair (|00⟩ + |11⟩)/√2. The final RY(π) on qubit 1 sends |0⟩ → |1⟩ and |1⟩ → −|0⟩, turning perfect agreement into perfect disagreement: (|01⟩ − |10⟩)/√2. The minus sign is invisible to the sampler — only 01 and 10 appear."}
```

## Compile Once, Run a Thousand Times

There is a second, subtler tax on variational algorithms. On hardware that must transpile to native gates — superconducting QPUs especially — every circuit you submit is compiled before it runs, and compilation can dominate the per-iteration time. But a variational loop submits the *same circuit structure* every iteration; only the rotation angles change. Recompiling it each time is wasted work.

**Parametric compilation** fixes this. You declare the angles as free parameters, and Braket compiles the circuit once, then reuses the compiled program across iterations, substituting new parameter values each run:

```qcard
{"id":"hybrid-parametric-compilation","prompt":"How does parametric compilation accelerate a variational loop that submits the same circuit structure each iteration?","answer":"You declare the rotation angles as free parameters (`FreeParameter`), so Braket compiles the circuit once and then reuses the compiled program across iterations, substituting new parameter values each run. The compilation cost is paid once instead of per iteration."}
```

```python
from braket.circuits import Circuit, FreeParameter

theta = FreeParameter("theta")
circuit = Circuit().rx(0, theta).cnot(0, 1)

# First run: compiles and executes
result1 = device.run(circuit, shots=1000, inputs={"theta": 0.5})

# Subsequent runs: skips compilation, only updates the parameter
result2 = device.run(circuit, shots=1000, inputs={"theta": 0.7})
```

The compilation cost is paid once instead of per iteration — for a long optimization, the savings compound dramatically. Drag the iteration count up and watch the gap widen:

```qparam
{ "iterations": 50, "compileSec": 8, "runSec": 2 }
```

This same parameterized circuit is the literal inner loop of every hybrid job: one fixed structure, a fresh $\theta$ each step chosen by the classical optimizer. Play the optimizer's role — drag $\theta$ and scrub to watch the two-qubit variational state respond:

```qscrub
qubits 2
RY 0 theta
RY 1 theta
CNOT 0 1
```

Now freeze that loop at a single optimizer step. The compiled program never sees a slider — each run receives one concrete angle as input. Build the ansatz state the job would prepare when the optimizer hands it $\theta = \pi/3$:

```qchallenge
{"id":"hybrid-challenge-frozen-ansatz-1","prompt":"Prepare the one-layer ansatz state at the fixed angle θ = 1.0472 (π/3): the rotation layer RY(1.0472) on both qubits, then the entangler from qubit 0 to qubit 1 — exactly what the compiled circuit runs when the optimizer supplies this θ.","qubits":2,"target":{"program":"RY 0 1.0472\nRY 1 1.0472\nCNOT 0 1"},"starter":"RY 0 1.0472\nRY 1 1.0472","allowedGates":["RY","CNOT"],"hint":"The starter is only the rotation layer — a plain product state. The missing entangler is CNOT 0 1: it reroutes the |10⟩ amplitude to |11⟩ and vice versa, tying qubit 1's flip to qubit 0. Without it no setting of the angles ever entangles anything."}
```

## The Job Lifecycle and Its Metrics

A job moves through a fixed lifecycle: you **create** it, it **queues** for the device, the container spins up and **runs** your algorithm with priority quantum access, your script **logs metrics** as it goes, optionally **checkpoints** its state, and on **completion** writes results to S3 for **retrieval**. Three channels carry information in and out. *Hyperparameters* are key-value knobs (learning rate, layer count, shot count) passed into your script. They arrive as strings, so convert them. Pass the random seed as one too: a run that starts from random angles cannot be repeated without it. *Input data* — training sets, molecular geometries, graphs — is staged from S3 into the container at startup. *Output artifacts and metrics* flow back out: files to S3, and numeric metrics streamed live to CloudWatch via `log_metric`.

That metrics stream is what turns a job from a black box into something you can watch. Logging the energy each VQE iteration gives you a live convergence curve — the same descent you drove by hand in [Quantum Chemistry](../05-quantum-chemistry/GUIDE.md), now reporting itself from inside a running job. This is exactly what you would see in CloudWatch as the optimization homes in on the ground state; the dashed line is a target energy your algorithm script can check each iteration so the loop returns early once it gets there. (A target is one way to stop early; notebook 03 uses the other, a `tol` on how much the energy still changes between iterations.)

```qmetrics
{ "R": 0.74, "threshold": -1.13 }
```

Every point on that curve is one number computed from one quantum state: an expectation value — the scalar the whole job exists to minimize. Compute the value `log_metric` would stream for a concrete step:

```qexpect
{"id":"hybrid-expect-logged-energy-1","prompt":"At this iteration the ansatz is RY(1.0472) on a single qubit and the cost your script logs each step is the expectation ⟨Z₀⟩. What value lands in CloudWatch for this iteration?","program":"RY 0 1.0472","observable":"Z 0","hint":"The metric is the long-run average ⟨Z₀⟩ = cos θ, not one shot's ±1 eigenvalue. RY(θ) leaves cos²(θ/2) of the probability on |0⟩, so ⟨Z₀⟩ = cos²(θ/2) − sin²(θ/2) = cos(1.0472) = 0.50. Picking 0.75 means you computed P(+1) = (1 + ⟨Z⟩)/2 instead of the expectation itself."}
```

## Surviving Failure

A job that runs for hours is a job that can fail for hours' worth of reasons: a spot instance reclaimed, a transient device error, a timeout. Without protection, a failure at iteration 480 of 500 throws away every completed step — you restart from zero. **Checkpointing** is the cure. Your script periodically calls `save_job_checkpoint()` to persist its optimizer state; on restart, `load_job_checkpoint()` resumes from the last saved point, and only the work since that checkpoint is redone. A failed job cannot itself be started again, so the restart is a new job: you create it with `copy_checkpoints_from_job` pointing at the old one, and its script passes the old job's name to `load_job_checkpoint()`. The trade-off is granularity: checkpoint too rarely and a failure still costs you a lot; checkpoint every step and you add I/O overhead. Move the failure point and the checkpoint interval to see how much compute each strategy salvages:

```qcard
{"id":"hybrid-checkpointing","prompt":"How does checkpointing protect a long-running Hybrid Job from losing all progress when it fails mid-run?","answer":"The script periodically calls `save_job_checkpoint()` to persist its optimizer state; on restart, `load_job_checkpoint()` resumes from the last saved point, so only the work done since that checkpoint is redone rather than the entire run. The restart is a new job, created with `copy_checkpoints_from_job`, whose script passes the old job's name to `load_job_checkpoint()`."}
```

```qcheckpoint
{ "iterations": 40, "failAt": 27, "every": 10 }
```

The salvage arithmetic above has a dollar sign attached: every iteration between the last checkpoint and the failure is quantum work you pay for twice. Price the redo bill for a concrete failure:

```qcostestimate
{"id":"hybrid-cost-restart-tax-1","prompt":"A QAOA job on IonQ checkpoints every 10 iterations and dies at iteration 45, so the restart resumes from the iteration-40 checkpoint and re-runs 5 iterations. Each iteration is one parameter-shift gradient over the 2 angles (γ, β) — 2 × 2 = 4 tasks — at 250 shots per task. What do the 5 redone iterations cost in quantum charges?","provider":"IonQ","shots":250,"tasks":20,"hint":"The redo bill is 5 iterations × 4 tasks = 20 tasks, each paying the flat {perTask} fee plus {shots} shots × {perShot}. Pricing only the shots forgets that every shift evaluation is its own task; pricing only the task fees forgets the shots. A tighter checkpoint interval is exactly what shrinks this number."}
```

Restarting is not just about money — it is about correctness. The checkpoint stores the optimizer's $\theta$, and a resumed run should rebuild the ansatz at that angle and reproduce the very cost value the failed run last logged. Verify the physics of a resumption by hand:

```qexpect
{"id":"hybrid-expect-restart-readout-1","prompt":"A failure kills the job right after the checkpoint saves θ = 2.0944. In the replacement job, load_job_checkpoint(), given the old job's name, restores θ and the script rebuilds the ansatz — RY(2.0944) on qubit 0, then CNOT 0→1 — and re-measures the cost ⟨Z₀⟩ before continuing. What value should the resumed run reproduce?","program":"RY 0 2.0944\nCNOT 0 1","observable":"Z 0","hint":"A correct resumption reproduces the saved state's cost: ⟨Z₀⟩ = cos θ = cos(2.0944) = −0.50. The CNOT entangles qubit 1 with qubit 0 but leaves qubit 0's own populations — and therefore ⟨Z₀⟩ — untouched. 0.25 is P(+1) for this state, not the expectation the metric stream logs."}
```

## Bringing Your Own Environment

The default Braket container ships the SDK and common packages, but real workloads have real dependencies — the chemistry stack from Quantum Chemistry (OpenFermion, PySCF), a heavy ML framework, a pinned library version. For those you build a **custom container**: start from the Braket base image, add your dependencies, build and push to Amazon ECR, and pass the image URI to `AwsQuantumJob.create(image_uri=...)`. The `containers/` directory here has a working `Dockerfile` and a `build_and_push.sh` to do exactly that; run it from that directory as `QL_AWS_PROFILE=<your profile> ./build_and_push.sh`. It never follows your shell's `AWS_PROFILE`, so the image lands in the account you named rather than whichever one your shell happens to point at. Tasks submitted from inside your container still carry the job token, so they keep priority access, and are billed at the usual per-task and per-shot rates.

## Keeping the Bill in Check

A Hybrid Job's cost is two streams added together: the classical **instance** (billed per hour for as long as the container runs) and the **quantum** tasks (the same per-task and per-shot rates as standalone — a job gives you priority, not a discount). The instance is the new variable to manage:

- `ml.m5.large` — the default, fine for most variational algorithms
- `ml.m5.xlarge` — more memory for larger problems
- `ml.p3.2xlarge` / `ml.g4dn.xlarge` — GPU, for classical ML components or CUDA-Q simulation

The quantum stream deserves the same head math at job scale. You priced one iteration back at the start of this module; a full job is that arithmetic times the iteration count:

```qcostestimate
{"id":"hybrid-cost-full-job-1","prompt":"Price the whole quantum stream of a job: a 4-parameter VQE runs 50 parameter-shift iterations on IQM — 4 × 2 = 8 tasks per iteration, 400 tasks in total, at 100 shots each. Ignoring the classical instance, what do the quantum charges come to?","provider":"IQM","shots":100,"tasks":400,"hint":"A job buys priority, not a discount: all 400 tasks pay the standalone rates — {perTask} each, plus {shots} shots × {perShot}. $120.00 is the task fees alone and $58.00 is the shots alone; the job pays both streams."}
```

That bill has a shortcut on some machines. On AQT, IQM and Rigetti devices, one task can carry a [program set](https://docs.aws.amazon.com/braket/latest/developerguide/braket-constructing-circuit.html): up to 100 circuits, or one parametric circuit with up to 100 sets of angles, for a single task fee. Every shot is still charged. Pack each gradient step of the job above into one program set and it pays 50 task fees instead of 400, for the same 40,000 shots. The saving is largest when each circuit needs few shots, because then the task fees are most of the bill.

Three separate controls keep a job in bounds, and each one limits a different thing:

- **Time.** `stopping_condition={"maxRuntimeInSeconds": N}` ends the job after N seconds of wall-clock. That caps the instance charge. It does not cap the quantum charge, because a fast loop can submit many tasks before the time runs out.
- **Tasks.** A counter in your script. Add one before every `device.run(...)` and stop the loop when it reaches the number you priced. With PennyLane the plugin submits the tasks for you, and may pack several circuits into one, so there is no call to count. Run the loop inside `with Tracker() as tracker:` (from `braket.tracking`) and check `tracker.qpu_tasks_cost()`, or `tracker.simulator_tasks_cost()` for SV1, after each step.
- **QPU money.** A Braket [spending limit](https://docs.aws.amazon.com/braket/latest/developerguide/braket-pricing.html), which is optional and set per QPU device. Braket rejects any task whose estimated cost is more than what is left of the limit. It counts on-demand tasks and tasks from hybrid jobs. It does not cover simulators, managed notebooks, a job's instance cost or reservations.

Add an in-script check that returns early once the energy reaches a target (the dashed line in the dashboard above) or stops changing by more than a `tol`: it ends a job that succeeded, while the three limits end one that did not. CloudWatch alarms and AWS Budget alerts (templates in `infra/`) tell you about spend after it happens. As a rule of thumb the instance runs **\$0.10–\$3.85/hour** depending on type, and the quantum charges are unchanged from standalone — so the cheapest job is the one that converges fast and shuts down promptly.

One more lever sits outside the job entirely: which QPU you point it at. The flat task fee is the same everywhere, so re-targeting a job moves only the per-shot stream — sometimes dramatically:

```qcostestimate
{"id":"hybrid-cost-provider-swap-1","prompt":"The same 300-task job — 25 iterations of a 6-parameter ansatz, 200 shots per task — costs $4,890.00 on IonQ. Before submission you re-target it at IQM: same circuits, same shots, only the per-shot rate changes. What does the IQM run cost?","provider":"IQM","shots":200,"tasks":300,"hint":"The flat task fee is identical on every provider ({perTask} × 300 = $90.00); the entire difference is per-shot: {shots} shots × {perShot} is $0.29 per task on IQM, so the shot stream drops from $4,800.00 to $87.00. Provider choice moves the shot bill, never the task bill."}
```

## PennyLane and CUDA-Q

PennyLane drops straight into a Hybrid Job — point its device at the job's QPU and let its optimizers drive the loop, logging each step:

```python
import pennylane as qml
from braket.jobs import save_job_result
from braket.jobs.metrics import log_metric

dev = qml.device("braket.aws.qubit", device_arn=os.environ["AMZN_BRAKET_DEVICE_ARN"], ...)

@qml.qnode(dev)
def circuit(params):
    ...

optimizer = qml.AdamOptimizer(stepsize=0.1)
for step in range(100):
    params, cost = optimizer.step_and_cost(circuit, params)
    log_metric(metric_name="cost", value=cost, iteration_number=step)

save_job_result({"optimal_params": params.tolist(), "final_cost": float(cost)})
```

Somewhere in the middle of that loop, `optimizer.step_and_cost` hands the device an ansatz with a specific $\theta$ and reads back a shot histogram. Play the device's part for one such step:

```qpredict
{"id":"hybrid-predict-midtraining-sampler-1","prompt":"Mid-training, the optimizer has driven θ to 2.2143 and the job submits the ansatz RY(2.2143) on qubit 0 followed by CNOT 0→1. Which single outcome dominates the shot histogram the task returns?","program":"RY 0 2.2143\nCNOT 0 1","mode":"top-outcome","hint":"RY(2.2143) puts sin²(θ/2) = 0.8 of the probability on qubit 0's |1⟩, and the CNOT drags qubit 1 along to match — so 80% of shots read 11, 20% read 00, and 01/10 never appear. Past θ = π/2 the heavy branch is |1⟩, not |0⟩."}
```

And when the loop misbehaves, the metrics stream is your first witness. A cost curve that sits perfectly flat while the optimizer sweeps $\theta$ usually means the ansatz is wired so the parameter never reaches the qubit being measured. Diagnose exactly that:

```qdebug
{"id":"hybrid-debug-reversed-entangler-1","prompt":"This job's cost is ⟨Z₁⟩, but the CloudWatch curve is flat at +1.00 for every iteration — the optimizer moves θ and nothing happens. The entangler is wired backwards: its control sits on the qubit that never leaves |0⟩, so it never fires and qubit 1 never feels θ. Fix the layer so the rotation reaches the readout qubit.","qubits":2,"broken":{"program":"RY 0 1.0472\nCNOT 1 0"},"target":{"program":"RY 0 1.0472\nCNOT 0 1"},"allowedGates":["RY","CNOT"],"hint":"CNOT 1 0 makes qubit 1 the control — and qubit 1 is still |0⟩, so the gate is an identity and the cost is stuck at ⟨Z₁⟩ = +1 for every θ: a plateau the optimizer cannot descend. Point the control at the rotated qubit instead: CNOT 0 1 makes ⟨Z₁⟩ track cos θ, which is trainable."}
```

For circuits beyond ~20 qubits on a simulator, **CUDA-Q** provides GPU-accelerated state-vector and tensor-network simulation — dramatically faster on a `ml.p3.2xlarge` or `ml.g4dn.xlarge`, and available as a Braket-provided container image.

---

## Mixed practice

Every exercise so far sat under the heading that named its tool. These four do not. Each one needs an idea from this section and one from an earlier section, and the first job is to work out which. Answer before you reveal, then rate yourself honestly: each question joins your review queue.

```quiz
{
  "questions": [
    {
      "id": "mix-jobs-job-or-notebook",
      "q": "You are running VQE on H2: 50 optimizer iterations, each submitting a handful of circuits. Give one reason to wrap it in a Hybrid Job when the target is a QPU, and one reason not to bother when the target is the Local simulator.",
      "hint": "Think about where each iteration waits. Then think about what a job adds that a laptop run does not need.",
      "a": "On a QPU, each standalone task rejoins the device queue, so 50 iterations pay the wait 50 times; a job's tasks get priority and run back to back. On the Local simulator there is no queue and no bill, so a job only adds container startup time and an instance charge."
    },
    {
      "id": "mix-jobs-which-algorithms-compile-once",
      "q": "Compiling a parametric circuit once and re-binding its angles saves time on every iteration. Which algorithms from earlier sections gain from it, and which do not?",
      "hint": "Sort the algorithms you know by one question: does the same circuit run again with different numbers in it?",
      "a": "The variational ones gain: QAOA, VQE and the trained circuits of the machine-learning section all rerun one circuit structure with new angles. Grover, Deutsch–Jozsa and the QFT run a fixed circuit, so there is nothing to re-bind."
    },
    {
      "id": "mix-jobs-what-a-checkpoint-holds",
      "q": "A VQE job dies at iteration 30 of 50. What is the least you needed to have saved in order to resume? Why is the quantum state not on that list?",
      "hint": "Ask what the classical optimizer needs in order to take step 31. Then recall from Foundations what measurement does to a state.",
      "a": "The current angles, the iteration number and the optimizer's own state; the energy history is useful too. The quantum state cannot be saved: it exists only while a circuit runs, and measurement destroys it. Each iteration prepares it again from the angles, so nothing quantum needs saving: the classical record above is the whole checkpoint."
    },
    {
      "id": "mix-jobs-plateau-runs-up-the-bill",
      "q": "A job's cost has two streams. Name them. Then say which lesson from the machine-learning section warns that both can keep growing while the result stops improving, and what you set to cap each stream.",
      "hint": "One stream is classical and billed by time. The other is quantum and billed by count. Now picture an optimizer taking steps that go nowhere.",
      "a": "The classical instance, billed for as long as the container runs, and the quantum tasks, billed per task and per shot. On a barren plateau the gradients vanish, so the optimizer keeps iterating without progress while both streams keep billing. A convergence check in the script ends the loop early. A maximum runtime in the stopping condition caps the instance charge. A task counter in the script, or a Braket spending limit on the QPU, caps the quantum charge."
    }
  ]
}
```

---

## Hands-On Exercises

Five of the seven notebooks run in your browser with no AWS account. They run each algorithm script as a **simulated job**: the same script, the same hyperparameters, metrics, checkpoints and result that a real job has, on the local simulator, with no instance, no queue and no bill. The real `AwsQuantumJob.create(...)` call sits beside each one behind a `RUN_ON_AWS` switch, for when you have an account. Notebook 5 is about packaging the chemistry stack with Docker and notebook 6 needs PennyLane, so they run locally only.

1. **`notebooks/01-first-hybrid-job.ipynb`** — Create your first Hybrid Job: a Bell-state script packaged as an entry point. Run it as a simulated job, poll it through QUEUED, RUNNING and COMPLETED, and read back its result.

2. **`notebooks/02-parametric-compilation.ipynb`** — Build one `FreeParameter` circuit and drive it with 50 sets of inputs inside a job. Model the speedup of compiling once instead of 50 times.

3. **`notebooks/03-monitoring-metrics.ipynb`** — Log the energy of a VQE loop with `log_metric`, stop early once it converges, and read the curve back with `job.metrics()`. On AWS the same series appears in CloudWatch.

4. **`notebooks/04-checkpointing.ipynb`** — Checkpoint a QAOA optimization. Run a job that fails partway, start a second job that resumes from the first one's checkpoint, and verify it ends where an uninterrupted run would.

5. **`notebooks/05-custom-containers.ipynb`** — Write the Dockerfile for a custom container with extra chemistry libraries. The push to ECR and the job that uses the image are shown as code, not run.

6. **`notebooks/06-pennylane-jobs.ipynb`** — Run a full PennyLane variational training loop as a Hybrid Job. Use PennyLane optimizers, log training curves, retrieve optimal parameters.

7. **`notebooks/07-production-patterns.ipynb`** — Production-grade patterns: cost estimation before submission, retries, a runtime cap, and result validation, composed around a job that either returns a validated result or fails with a reason.

**Algorithms (production scripts):**
- `algorithms/qaoa_maxcut_job.py` — Production QAOA solver: accepts graph as input, outputs optimal partition
- `algorithms/vqe_chemistry_job.py` — Production VQE: accepts molecular geometry, outputs ground state energy
- `algorithms/qml_training_job.py` — Production QML trainer: accepts dataset, outputs trained model parameters

**Containers:**
- `containers/Dockerfile` — Custom container with OpenFermion, PySCF, and additional chemistry tools
- `containers/build_and_push.sh` — Script to build the Docker image and push to ECR (run as `QL_AWS_PROFILE=<your profile> ./build_and_push.sh`)

## Put it to work

One last request. Work it through, then write your reply in the card below before you open the
worked example. Allow an hour and a half to two hours. The bill and the list of faults make a good
place to stop: your text is kept, and the script can wait for another day. Everything runs on the
free simulator.

> **From:** Beatriz, platform engineering\
> **Subject:** Please look at this before he starts it again
>
> One of our researchers created a hybrid job with the local simulator as its device,
> `device="local:braket/braket.local.qubit"`. The first attempt died at once with `TypeError: 'str'
> object cannot be interpreted as an integer`. He wrapped the settings in `int()` and `float()` and
> submitted it again with 200 steps and 1,000 shots. Somebody in finance cancelled that one. Its log
> ends like this, and the job's results are empty:
>
> ```text
> step 13 energy -0.9
> step 14 energy -0.93
> step 15 energy -0.92
> ...
> step 59 energy -0.92
> step 60 energy -0.93
> ```
>
> Garnet charges \$0.30 per task and \$0.00145 per shot. What did the quantum side of that run cost?
> What is wrong with the script, most expensive first? Please send him a version that would survive
> being killed, and show on the free simulator that it does. He wants to press go again this
> afternoon.

This is the script he submitted the second time. The log's figures are made up for this task. Read
the script and do not run it: it opens a real device.

```python
import json

import numpy as np
from braket.aws import AwsDevice
from braket.circuits import Circuit
from braket.jobs import get_hyperparameters


def main():
    hp = get_hyperparameters()
    steps = int(hp["steps"])
    shots = int(hp["shots"])
    learning_rate = float(hp["learning_rate"])

    device = AwsDevice("arn:aws:braket:eu-north-1::device/qpu/iqm/Garnet")

    def energy(a):
        circuit = Circuit().ry(0, a[0]).ry(1, a[1]).cnot(0, 1).ry(0, a[2]).ry(1, a[3])
        counts = device.run(circuit, shots=shots).result().measurement_counts
        agree = counts.get("00", 0) + counts.get("11", 0)
        return 2 * agree / shots - 1      # -1 when the two qubits always differ

    angles = np.random.uniform(0, 2 * np.pi, 4)
    history = []
    for step in range(steps):
        history.append(energy(angles))
        gradient = np.zeros(4)
        for i in range(4):
            shift = np.zeros(4)
            shift[i] = np.pi / 2
            gradient[i] = (energy(angles + shift) - energy(angles - shift)) / 2
        angles = angles - learning_rate * gradient
        print("step", step, "energy", round(history[-1], 2))

    with open("results.json", "w") as f:
        json.dump({"angles": angles.tolist(), "history": history}, f)
```

**Send back**

- the cost, with the task count it comes from
- the faults, each with what it caused, most expensive first
- a repaired script, and the logs of two simulated jobs: one cut off partway, and a second that
  carries on from its checkpoint
- an answer to the question he is asking: should he press go again?

**Where to do it.** Exercise 5 in `notebooks/04-checkpointing.ipynb` asks for the bill and the
repaired script. Its check cuts your job off partway and starts a second one from its checkpoint.

```quiz
{
  "questions": [
    {
      "id": "apply-jobs-1",
      "minutes": 105,
      "q": "A hybrid job ends with a bill and no results. What do you check in its script, starting with whatever costs the most, and how do you work out what it spent?",
      "hint": "Start with the money. Find every line that reaches `device.run`, and count how many times one pass of the loop gets there. Then compare the device named when the job was created with the one the script opens.",
      "rubric": [
        "Counts the tasks from the code, step by step, before applying any price.",
        "Explains why there was a bill at all, in terms he could check in his own script.",
        "Pairs each fault with what it caused, most expensive first.",
        "The next job carries on from where the killed one stopped, and ends where an uninterrupted run would.",
        "The proof is two logs: one job cut off partway, and a second that finishes the work and has a result to show.",
        "Says what now limits the spending, and what that limit would and would not have caught.",
        "Someone else could run the repaired script again, get the same run, and see how it is going.",
        "Says whether he should start it again, and on what, using what the log already shows.",
        "Every fault is described in the script and comes with its fix, and nothing is said about the person."
      ],
      "a": "First, which device it opens: the one in `AMZN_BRAKET_DEVICE_ARN`, or one written into the code. Then what stops it spending, what it checkpoints, and where it saves its results. The bill is the tasks in one step, read from the code, times the steps, times the price of one task.",
      "example": "### The bill\nEach step calls `energy` once, then twice for each of the 4 angles: 9 tasks. Steps 0 to 60 are 61 steps, so 549 tasks. One task is $0.30 + 1,000 × $0.00145 = $1.75. That makes $960.75, and a little more if step 61 had begun. The first attempt cost nothing on the quantum side: `range` raised before anything was submitted.\n\n### The faults, most expensive first\n| Fault | What it caused |\n| --- | --- |\n| The Garnet ARN is written into the code | The whole bill. The simulator he chose was waiting in `AMZN_BRAKET_DEVICE_ARN`, and the script never reads it |\n| Nothing counts tasks or notices a flat curve | It was on its way to 200 steps and $3,150. The energy had stopped improving by step 15, so the last 46 steps, $724.50, bought nothing |\n| No checkpoint | The angles from 61 steps are gone, and a new job would begin at step 0 |\n| Results go to the working directory, after the loop | Even a finished run would have lost them: a job keeps what is in its results directory |\n| No seed and no metric | The run cannot be repeated, and nobody could watch the curve go flat |\n| Settings arrive as strings | The first attempt. Already fixed, and it cost him only time |\n\n### Should he press go again?\nNot this afternoon, and not on Garnet. The circuit has two qubits. The free simulator finds the angles in seconds and reaches the exact minimum, −1. If what he wants is Garnet's reading at the best angles, that is one task: $1.75. If he wants to show the loop itself working on hardware, the repaired script with `max_tasks` at 135 runs 15 steps for $236.25, and the log says 15 are enough.\n\n### The repaired script\n```\nimport os\n\nimport numpy as np\nfrom braket.circuits import Circuit\nfrom braket.devices import LocalSimulator\nfrom braket.jobs import (\n    get_hyperparameters,\n    load_job_checkpoint,\n    save_job_checkpoint,\n    save_job_result,\n)\nfrom braket.jobs.metrics import log_metric\n\nTASKS_PER_STEP = 1 + 2 * 4      # one energy, then two evaluations per angle\n\n\ndef get_device(arn):\n    if arn.startswith(\"local:\"):\n        return LocalSimulator()\n    from braket.aws import AwsDevice\n    return AwsDevice(arn)\n\n\ndef main():\n    hp = get_hyperparameters()                        # strings, so convert\n    steps = int(hp[\"steps\"])\n    shots = int(hp[\"shots\"])\n    seed = int(hp[\"seed\"])\n    max_tasks = int(hp[\"max_tasks\"])\n    learning_rate = float(hp.get(\"learning_rate\", \"0.4\"))\n    resume_from = hp.get(\"resume_from\")\n\n    arn = os.environ[\"AMZN_BRAKET_DEVICE_ARN\"]        # the device chosen at creation\n    device = get_device(arn)\n\n    if resume_from:\n        state = load_job_checkpoint(resume_from)\n        start, tasks = state[\"step\"] + 1, state[\"tasks\"]\n        angles, energy_now = np.array(state[\"angles\"]), state[\"energy\"]\n    else:\n        start, tasks, energy_now = 0, 0, None\n        angles = np.random.default_rng(seed).uniform(0, 2 * np.pi, 4)\n\n    def energy(a):\n        nonlocal tasks\n        tasks += 1\n        circuit = Circuit().ry(0, a[0]).ry(1, a[1]).cnot(0, 1).ry(0, a[2]).ry(1, a[3])\n        counts = device.run(circuit, shots=shots).result().measurement_counts\n        agree = counts.get(\"00\", 0) + counts.get(\"11\", 0)\n        return 2 * agree / shots - 1\n\n    for step in range(start, steps):\n        if tasks + TASKS_PER_STEP > max_tasks:\n            print(f\"stopping before step {step}: {tasks} of {max_tasks} tasks used\")\n            break\n        energy_now = energy(angles)\n        gradient = np.zeros(4)\n        for i in range(4):\n            shift = np.zeros(4)\n            shift[i] = np.pi / 2\n            gradient[i] = (energy(angles + shift) - energy(angles - shift)) / 2\n        angles = angles - learning_rate * gradient\n        log_metric(metric_name=\"energy\", value=energy_now, iteration_number=step)\n        save_job_checkpoint({\"step\": step, \"tasks\": tasks, \"angles\": angles.tolist(),\n                             \"energy\": energy_now})\n\n    save_job_result({\"energy\": energy_now, \"tasks\": tasks, \"device\": arn,\n                     \"angles\": angles.tolist()})\n\n\nif __name__ == \"__main__\":\n    main()\n```\n\n### The proof\nSeed 7, 30 steps, 1,000 shots, and the first job cut off after 60 tasks:\n\n```\nrepair-1  FAILED     steps 0 to 5    60 tasks run\nrepair-2  COMPLETED  steps 6 to 29  216 tasks run\nresult: energy -1.0, tasks 270, device local:braket/braket.local.qubit\n```\n\nThe second job was created with `copy_checkpoints_from_job` set to the first one's ARN and `resume_from` set to its name. It loaded step 5, with 54 tasks counted, and began at step 6.\n\nNow add up the tasks: 60 + 216 = 276, and the script reports 270. The 6 missing ones ran after the first job's last checkpoint, so nothing recorded them. A counter kept in a checkpoint can fall short by up to one checkpoint interval at every failure. Leave that much room in `max_tasks`, and set a Braket spending limit on the device as the outer guard, because it counts what was billed.\n\nA run-time limit would not have saved him. It stops the clock, and with no queue, hundreds of these short tasks fit in an hour.\n\n### Another way to do it\nCheckpointing every 5 steps is fine too, and so is ending the loop when the energy changes by less than a tolerance. What matters is that step, angles and task count are saved together. Save only the angles and the second job spends its whole allowance again.\n\nIf the loop really has to run on Garnet, there is a cheaper way to send it. An IQM task can carry a program set, so the 9 circuits of a step can share one task fee: 15 steps cost 15 × ($0.30 + 9 × $1.45) = $200.25, against $236.25. The exercise keeps one call per circuit so that its meter can count them."
    }
  ]
}
```

---

## References

### AWS Documentation
- [Working with Amazon Braket Hybrid Jobs](https://docs.aws.amazon.com/braket/latest/developerguide/braket-jobs.html) — Complete Hybrid Jobs guide
- [Key concepts for Hybrid Jobs](https://docs.aws.amazon.com/braket/latest/developerguide/braket-jobs-concepts.html) — Inputs, outputs, metrics, checkpoints
- [Create a Hybrid Job](https://docs.aws.amazon.com/braket/latest/developerguide/braket-jobs-first.html) — Step-by-step creation walkthrough
- [Using parametric compilation to speed up Hybrid Jobs](https://docs.aws.amazon.com/braket/latest/developerguide/braket-jobs-parametric-compilation.html) — Compile-once-reuse for FreeParameter circuits
- [Custom containers for Hybrid Jobs](https://docs.aws.amazon.com/braket/latest/developerguide/running-hybrid-jobs-in-own-container.html) — Building and using custom Docker images
- [Using PennyLane with Braket](https://docs.aws.amazon.com/braket/latest/developerguide/hybrid.html) — PennyLane integration guide
- [Using CUDA-Q with Braket](https://docs.aws.amazon.com/braket/latest/developerguide/braket-using-cuda-q.html) — GPU-accelerated simulation setup

### Video Resources
- [Amazon Braket Hybrid Jobs Deep Dive — AWS re:Invent 2023](https://www.youtube.com/watch?v=uKrNWHxEIow) — AWS Quantum team, 45 min, architecture and best practices for hybrid jobs
- [Running Variational Algorithms at Scale — AWS Quantum Blog](https://www.youtube.com/watch?v=jYLeHwXX8QQ) — 30 min, VQE and QAOA as Hybrid Jobs with parametric compilation
- [PennyLane + Braket Hybrid Jobs Tutorial](https://www.youtube.com/watch?v=7cOEqPPk7JQ) — Xanadu + AWS, 25 min, full PennyLane training loop as a job
- [Containerized Quantum Workloads on AWS](https://www.youtube.com/watch?v=fD-3WBNlnHY) — AWS Containers team, 35 min, Docker + ECR + Braket
- [Quantum-Classical Hybrid Algorithms Explained](https://www.youtube.com/watch?v=A2ozpWB7c2A) — IBM Research, 40 min, general theory of hybrid approaches
- [Cost Optimization for Quantum Computing on AWS](https://www.youtube.com/watch?v=d9ks9FvyQhE) — AWS, 20 min, budgeting and cost management strategies

### Papers & Further Reading
- [Amazon Braket: Quantum Computing Made Accessible (AWS whitepaper)](https://d1.awsstatic.com/whitepapers/quantum-computing-with-amazon-braket.pdf) — Architecture and service design
- [Optimizing parametric circuits for NISQ devices (Mitarai et al., 2018)](https://arxiv.org/abs/1803.00745) — Theory behind parametric compilation benefits
- [Scalable Quantum Simulation of Molecular Energies (O'Malley et al., 2016)](https://arxiv.org/abs/1512.06860) — Early demonstration of hybrid quantum-classical chemistry
- [PennyLane: Automatic differentiation of hybrid quantum-classical computations](https://arxiv.org/abs/1811.04968) — PennyLane framework paper

---

You have reached the end of the path: from a single qubit in `00-prereqs` to a fault-tolerant, cost-controlled, production VQE running itself on managed infrastructure. You can now build a circuit, choose the right hardware, run the canonical algorithms, train quantum models, fold a molecule onto qubits, and ship the whole thing as a job that scales. The frontier from here is no longer learning the tools — it is pointing them at a problem worth solving.
