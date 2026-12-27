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
{"id":"hybrid-break-even-iteration","prompt":"A standalone loop waits 2 minutes in the device queue on every iteration. A Hybrid Job takes 6 minutes to start, and after that its iterations run with no queue wait. The circuits themselves take the same time either way. After how many iterations are the two level, and how many minutes does the job save over 60 iterations?","check":{"type":"number","fields":[{"label":"Iterations until they are level","answer":3,"tolerance":0},{"label":"Minutes saved over 60","answer":114,"tolerance":0}],"misses":[{"values":[3,120],"why":"The first number is right. 120 minutes is the queue wait of the standalone loop. The job still spends 6 minutes starting, so take those off."},{"values":[3,126],"why":"The first number is right. The 6 minutes of startup are a cost of the job, so they come off the saving."},{"values":[12,114],"why":"The saving is right. For the first number, ask how many waits of 2 minutes add up to 6 minutes."}]},"answer":"The standalone loop pays 2 minutes per iteration and the job pays 6 minutes once, so they are level after 3 iterations. Over 60 iterations the loop waits 120 minutes, and the job saves 120 − 6 = 114. Iteration decides it: a long loop on a busy device favors the job, and a few quick runs favor standalone tasks."}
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

```qcard
{"id":"hybrid-priority-job-token","prompt":"Two identical tasks are waiting for the same QPU. A colleague sent one from a laptop an hour ago. Your Hybrid Job sent the other a minute ago, and it runs first. What put it ahead?","check":{"type":"choice","options":[{"text":"The job token carried by every task the script submits","correct":true},{"text":"The larger instance type you chose for the container","why":"The instance runs your classical code. A bigger one can speed up the optimizer step, but it does not move a task in the device queue."},{"text":"The higher per-shot rate charged for tasks from a job","why":"Tasks from a job are billed at the same per-task and per-shot rates as standalone ones. Priority carries no surcharge."},{"text":"The compiled copy of the circuit kept from an earlier run","why":"Reusing a compiled circuit saves compile time once the task is running. It does not change the order of the queue."}]},"answer":"While your script runs, every quantum task it submits carries a job token that marks it as priority work. Those tasks go ahead of the general queue, so a job's iterations complete one after another."}
```

Strip away the container and the token, though, and each priority task is still just a circuit and a shot count. Read one mid-training task the way the device's sampler does — it reports which basis states show up, never the signs on their amplitudes:

```qpredict
{"id":"hybrid-predict-priority-task-1","prompt":"Mid-training, your job submits this priority task: RY(1.5708) on qubit 0, CNOT 0→1, then RY(3.1416) on qubit 1. Which basis states can the task's shots ever return?","program":"RY 0 1.5708\nCNOT 0 1\nRY 1 3.1416","mode":"nonzero-states","hint":"The first two gates build the Bell pair (|00⟩ + |11⟩)/√2. The final RY(π) on qubit 1 sends |0⟩ → |1⟩ and |1⟩ → −|0⟩, turning perfect agreement into perfect disagreement: (|01⟩ − |10⟩)/√2. The minus sign is invisible to the sampler — only 01 and 10 appear."}
```

## Compile Once, Run a Thousand Times

There is a second, subtler tax on variational algorithms. On hardware that must transpile to native gates — superconducting QPUs especially — every circuit you submit is compiled before it runs, and compilation can dominate the per-iteration time. But a variational loop submits the *same circuit structure* every iteration; only the rotation angles change. Recompiling it each time is wasted work.

**Parametric compilation** fixes this. You declare the angles as free parameters, and Braket compiles the circuit once, then reuses the compiled program across iterations, substituting new parameter values each run:

```qcard
{"id":"hybrid-parametric-compilation","prompt":"On a superconducting QPU, compiling a circuit takes 6 seconds and running it takes 1 second. A loop runs the same circuit structure 200 times with new angles. How many seconds of compiling and running does it need if it compiles every time, and if the angles are declared as free parameters and it compiles once?","check":{"type":"number","fields":[{"label":"Compiling every time (s)","answer":1400,"tolerance":0},{"label":"Compiling once (s)","answer":206,"tolerance":0}],"misses":[{"values":[1400,200],"why":"The first is right. The second leaves out the one compilation that still has to happen."},{"values":[1400,1400],"why":"Free parameters let the compiled circuit be reused with new values, so 199 of the 200 compilations disappear."},{"values":[1200,6],"why":"Those are the compile times alone. Each of the 200 runs also takes 1 second, both ways."}]},"answer":"Compiling every time costs 200 × (6 + 1) = 1,400 seconds. With the angles declared as free parameters (`FreeParameter`), Braket compiles once and binds new values on each run: 6 + 200 × 1 = 206 seconds. The compile cost is paid once and no longer grows with the number of iterations."}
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

A job moves through a fixed lifecycle: you **create** it, it **queues** for the device, the container spins up and **runs** your algorithm with priority quantum access, your script **logs metrics** as it goes, optionally **checkpoints** its state, and on **completion** writes results to S3 for **retrieval**. Three channels carry information in and out. *Hyperparameters* are key-value knobs (learning rate, layer count, shot count) passed into your script. *Input data* — training sets, molecular geometries, graphs — is staged from S3 into the container at startup. *Output artifacts and metrics* flow back out: files to S3, and numeric metrics streamed live to CloudWatch via `log_metric`.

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
{"id":"hybrid-checkpointing","prompt":"A job of 200 iterations saves a checkpoint after every 25. It fails just after finishing iteration 140, and a replacement job resumes from the last checkpoint. How many finished iterations does it redo, and how many iterations does it run in all to reach 200?","check":{"type":"number","fields":[{"label":"Iterations redone","answer":15,"tolerance":0},{"label":"Iterations the new job runs","answer":75,"tolerance":0}],"misses":[{"values":[140,200],"why":"That is a restart from zero, which is what happens with no checkpoint. This job has its state saved from iteration 125."},{"values":[15,60],"why":"The redone part is right. The new job starts from iteration 125, so its run is those 15 iterations plus the 60 that were left."},{"values":[0,60],"why":"The work after the last checkpoint was never saved. The last multiple of 25 before 140 is 125, so the new job starts from there."},{"values":[10,50],"why":"That counts from iteration 150. That checkpoint was never written, because the job failed at 140."}]},"answer":"The last checkpoint is at iteration 125, so iterations 126 to 140 are redone: 15 of them. The new job runs from 126 to 200, which is 75. The script writes its optimizer state with `save_job_checkpoint()`. The replacement job is created with `copy_checkpoints_from_job`, and its script passes the old job's name to `load_job_checkpoint()`."}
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

Every exercise so far sat under the heading that named its tool. These four do not. Each one needs an idea from this section and one from an earlier section, and the first job is to work out which. Pick or type an answer. The site marks it, tells you why, and brings the question back for review, sooner if you missed it.

```quiz
{
  "questions": [
    {
      "id": "mix-jobs-job-or-notebook",
      "q": "You run the same VQE on H2 twice, 50 optimizer iterations each time: once on a busy QPU, and once on the local simulator of your laptop. Where does wrapping it in a Hybrid Job pay off, and why?",
      "hint": "Think about where each iteration waits. Then think about what a job adds that a laptop run does not need.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "On the QPU, because its tasks go ahead of the general queue on every iteration",
            "correct": true
          },
          {
            "text": "On the QPU, because its tasks are billed at a lower rate than tasks sent one by one",
            "why": "A job gives priority and no discount. Its tasks pay the same per-task and per-shot rates, and the instance is billed on top."
          },
          {
            "text": "On the local simulator, because its circuits no longer wait behind other people's work",
            "why": "The local simulator runs on your own machine and has no queue. A job would add container startup and an instance charge."
          },
          {
            "text": "On both, because the managed instance makes the optimizer converge in fewer iterations",
            "why": "The instance changes where the loop runs. The number of iterations depends on the optimizer, the ansatz and the noise."
          }
        ]
      },
      "a": "On a QPU, each standalone iteration goes back to the device queue, so 50 iterations pay the wait 50 times. A job's tasks get priority and run back to back. On the local simulator there is no queue and no bill, so a job only adds container startup time and an instance charge.",
      "review": "06-hybrid-jobs#when-a-job-earns-its-keep"
    },
    {
      "id": "mix-jobs-which-algorithms-compile-once",
      "q": "Select every workload that saves time by compiling one circuit and binding new angles to it on each run.",
      "hint": "Ask two things of each one: does the circuit keep its structure from run to run, and do its angles change?",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "QAOA for MaxCut on a fixed graph, as the optimizer updates γ and β",
            "correct": true
          },
          {
            "text": "A variational quantum classifier with a fixed ansatz, as training updates its weights",
            "correct": true
          },
          {
            "text": "Grover's search for one marked state, sent as a single task of 1,000 shots",
            "why": "The circuit is fixed and compiles once for the whole task anyway. There are no angles to update between runs."
          },
          {
            "text": "An inverse QFT on 4 qubits, sent as a single task of 1,000 shots",
            "why": "It does contain rotation angles, but the number of qubits fixes them. Nothing changes from run to run, so there is nothing to bind."
          },
          {
            "text": "ADAPT-VQE from one round to the next, as each round adds an operator to the ansatz",
            "why": "Each round changes the structure, so there is a new circuit to compile. Binding new angles helps only inside a round, while the ansatz stays the same."
          }
        ]
      },
      "a": "The saving needs one circuit structure that runs many times with new numbers in it. QAOA, VQE with a fixed ansatz and the trained circuits of the machine-learning section all work that way. Grover, Deutsch–Jozsa and the QFT run a fixed circuit, so there is nothing to bind.",
      "review": "06-hybrid-jobs#compile-once-run-a-thousand-times"
    },
    {
      "id": "mix-jobs-what-a-checkpoint-holds",
      "q": "A VQE job fails just after iteration 30 of 50. Its optimizer keeps a running average of past gradients. Select everything the checkpoint must hold for a new job to take the remaining 20 steps as the old one would have.",
      "hint": "Ask what the classical optimizer needs in order to take step 31. Then recall from Foundations what measurement does to a state.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "The current angles of the ansatz",
            "correct": true
          },
          {
            "text": "The optimizer's running average of the gradients",
            "correct": true
          },
          {
            "text": "The number of the last finished iteration",
            "correct": true
          },
          {
            "text": "The amplitudes of the last state the QPU prepared",
            "why": "The device never reports amplitudes, and measurement destroys the state. Each iteration prepares it again from the angles."
          },
          {
            "text": "The shot counts from all 30 finished iterations",
            "why": "They are useful as a record. The optimizer has already used them, and step 31 depends only on the angles and the optimizer's own state."
          }
        ]
      },
      "a": "The checkpoint is a classical record: the current angles, the optimizer's own state and the iteration number. The energy history is useful too. The quantum state cannot be saved, because it exists only while a circuit runs and measurement destroys it. It does not need saving either, since every iteration prepares it again from the angles.",
      "review": "06-hybrid-jobs#surviving-failure"
    },
    {
      "id": "mix-jobs-plateau-runs-up-the-bill",
      "q": "A training job on a QPU reaches a barren plateau. The gradients vanish, the result stops improving, and the loop keeps submitting tasks. Select every setting that stops the quantum charge at an amount you fixed in advance.",
      "hint": "One part of the bill grows with time and the other with tasks and shots. For each setting, ask which part it stops, or whether it stops anything.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "A counter in the script that ends the loop at the number of tasks you priced",
            "correct": true
          },
          {
            "text": "A Braket spending limit set on that QPU",
            "correct": true
          },
          {
            "text": "`maxRuntimeInSeconds` in the job's stopping condition",
            "why": "It caps the instance charge. A fast loop can submit many tasks before the time runs out, so the quantum charge has no fixed ceiling."
          },
          {
            "text": "An AWS Budget alert on the account's monthly spend",
            "why": "An alert tells you about spend after it has happened. The loop keeps submitting tasks while you read the email."
          },
          {
            "text": "A checkpoint saved after every iteration",
            "why": "A checkpoint limits the work you redo after a failure. This job has not failed, so it keeps running and keeps paying."
          }
        ]
      },
      "a": "A job pays two streams: the classical instance, billed for as long as the container runs, and the quantum tasks, billed per task and per shot. On a barren plateau both keep growing while nothing improves. A task counter or a Braket spending limit caps the quantum charge, and a maximum runtime caps the instance charge. A convergence check in the script ends the loop early, which stops both.",
      "review": "06-hybrid-jobs#keeping-the-bill-in-check"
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
