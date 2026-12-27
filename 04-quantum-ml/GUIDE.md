# Quantum Machine Learning

Quantum machine learning is a simple idea wearing intimidating clothes: **the model is a quantum
circuit.** You feed in classical data, a parameterized circuit transforms it, and a measurement
reads out a prediction — and you train the parameters exactly like a neural network, using the
variational machinery from `03-algorithms`. This module walks that loop end to end: get data in,
build the model, learn (two ways), and confront the wall the whole field keeps hitting — barren
plateaus. Every idea below runs live in your browser.

> **You'll come away able to** encode classical data into quantum states, build and train a
> variational quantum classifier, use quantum kernels, and diagnose barren plateaus. **You'll want
> first:** `03-algorithms` (the variational loop, parameter-shift gradients) and classical ML
> basics (loss, gradient descent, SVMs). Everything on this page is a self-contained simulation —
> no AWS needed.

---

## Getting data in: encoding

A quantum computer can only learn from data you've loaded into a quantum state, and **how you load
it fixes the feature space the model ever gets to see.** The main strategies:

```qcard
{"id":"qml-encoding-determines-feature-space-1","prompt":"Each data point has two features, x₁ and x₂. The circuit applies RY(x₁) to qubit 0, then trainable layers that entangle qubits 0 and 1, and measures ⟨Z₀⟩. The two classes differ only in x₂, and after long training the model still gets half of the points wrong. What fixes it?","check":{"type":"choice","options":[{"text":"Add an RY(x₂) on qubit 1, before the trainable layers.","correct":true},{"text":"Add more trainable layers, so that the circuit can learn x₂.","why":"Trainable gates act on the state that the encoding made. Two points that load the same state come out the same, whatever the gates are."},{"text":"Train for more steps, so that the optimizer has time to separate x₂.","why":"There is no boundary to find. Both classes reach the trainable part as the same states."},{"text":"Measure qubit 1 as well, so that the output reports x₂.","why":"x₂ never entered the circuit, so no measurement can report it."}]},"answer":"The encoding fixes the feature space, set by the quantum feature map, before any training happens. Two points that load the same state stay the same through every later gate and give the same measurement statistics, so a model can only separate what the encoding makes separable. Choosing the encoding is a modeling decision."}
```

- **Basis encoding** — map an integer to `|x⟩`. Simple, but one qubit per bit and no continuous
  features.
- **Angle encoding** — map each feature to a rotation: `|φ(x)⟩ = ⊗ᵢ RY(xᵢ)|0⟩`. One qubit per
  feature, hardware-efficient; the feature space is the surface of `n` Bloch spheres.
- **Amplitude encoding** — pack `N` features into the `N` amplitudes of `⌈log₂N⌉` qubits.
  Exponentially compact, but `O(N)` gates to prepare. Note the workspace's Möttönen routine
  (`lib.ml.feature_maps.amplitude_encoding`) is the Ry-only case: it needs **non-negative**
  features and an **exact power-of-2** length, and raises otherwise. The explorer below shows the
  general signed construction, so it will happily render inputs the Python rejects — for signed
  data in a notebook, reach for angle encoding.
- **IQP / ZZ encoding** — Hadamards, then single-qubit and ZZ rotations driven by feature
  *products*. Builds an exponentially large, structured feature space — the basis of quantum
  kernels with potential advantage.
- **Re-uploading** — encode the data *again* in later layers, multiplying expressivity without
  adding qubits.

Encode a 2-feature point yourself and watch the state it produces — switch between angle, amplitude,
and IQP and see how differently each lays the data out:

```qencode
{"x": [0.6, 0.9], "encoding": "angle"}
```

The widget just laid that point out for you — now build the same angle encoding yourself, in real
Braket Python (graded by running your code in the browser):

```qchallenge
{
  "id": "qml-angle-encode-py-1",
  "prompt": "Angle-encode the 2-feature point x = (0.6, 0.9) in real Braket Python: apply RY(0.6) to qubit 0 and RY(0.9) to qubit 1. Assign your circuit to `circuit`.",
  "qubits": 2,
  "target": { "program": "RY 0 0.6\nRY 1 0.9" },
  "starter": "from braket.circuits import Circuit\ncircuit = Circuit()",
  "hint": "Angle encoding maps each feature to a Y-rotation: one RY per qubit, carrying the feature value in radians. Enter the full features 0.6 and 0.9 — Braket's ry takes the angle directly, so do not halve them into 0.3 and 0.45 yourself.",
  "tier": "py"
}
```

The distribution view of that same encoding is worth committing to memory — angle-encode the
point exactly as the widget just did, and predict what a measurement most often returns:

```qpredict
{
  "id": "qml-predict-encoded-point-1",
  "prompt": "Angle encoding loads the point x = (0.6, 0.9) as RY(0.6) on qubit 0 and RY(0.9) on qubit 1. Which basis state is the most likely measurement outcome?",
  "program": "RY 0 0.6\nRY 1 0.9",
  "mode": "top-outcome",
  "hint": "RY(x) leaves P(1) = sin²(x/2) — the half-angle is the trap. sin²(0.3) ≈ 0.09 and sin²(0.45) ≈ 0.19, so both qubits stay heavily biased toward |0⟩ and 00 dominates at about 74%. Small features barely leave the north pole — which is exactly why the scale you encode at changes the model."
}
```

A subtlety the widget makes visible: over-scaling the features wraps them around the Bloch sphere
and aliases distinct inputs together. Encoding is a modeling choice, not a formality.

A second subtlety: IQP's feature rotations are all diagonal (RZ and ZZ), so within a single
H-then-diagonal block they write the data into *phases* while every basis state keeps the
magnitude the Hadamards gave it. (The widget's full map runs that block twice — the second H
layer turns the first block's phases into the uneven bars you saw.) Predict which outcomes stay
live after one block:

```qpredict
{
  "id": "qml-predict-iqp-phases-1",
  "prompt": "An IQP-style feature map encodes x = (0.6, 0.9): H on both qubits, then RZ(0.6) on qubit 0, RZ(0.9) on qubit 1, and a ZZ interaction carrying the product feature 0.54. Which basis states have nonzero probability?",
  "program": "H 0\nH 1\nRZ 0 0.6\nRZ 1 0.9\nCNOT 0 1\nRZ 1 0.54\nCNOT 0 1",
  "mode": "nonzero-states",
  "hint": "After the Hadamards every remaining operation is a phase write (the CNOT–RZ–CNOT sandwich is a ZZ rotation): phases change, magnitudes never do. All four states stay at 25% — after a single block the features are invisible to a plain Z-basis readout. IQP maps earn their keep through interference: extra H layers (the widget map runs two blocks) or a kernel inverse map turn those phases into measurable differences."
}
```

## The model: a PQC is a neural network

A parameterized quantum circuit (PQC) with parameters $\theta$ defines a function
$f(x;\theta)$: encode $x$, apply trainable unitary layers $U(\theta)$, measure an observable. The
analogy to a neural net is exact —

- data encoding ↔ input layer,
- parameterized unitaries ↔ hidden layers,
- measurement (e.g. $\langle Z_0\rangle$) ↔ output.

```qcard
{"id":"qml-pqc-is-neural-net-1","prompt":"A model angle-encodes 4 features on 4 qubits, one RY(x) each. Then come 3 trainable layers, each with one RY(θ) on every qubit and a chain of 3 CNOTs. It ends by measuring ⟨Z₀⟩. How many trainable parameters does the model have?","hint":"Training adjusts the hidden layers of the network. Which gates are they, and which of those have an angle?","check":{"type":"number","fields":[{"label":"Parameters","answer":12,"tolerance":0}],"misses":[{"values":[16],"why":"That counts the 4 encoding rotations too. Their angles are the data, which training does not change."},{"values":[21],"why":"That counts the 9 CNOTs too. A CNOT has no angle, so there is nothing in it to train."},{"values":[3],"why":"That is the number of trainable layers. Each layer has an angle of its own on every qubit."}]},"answer":"3 layers × 4 rotations = 12. In the neural-network picture, the trainable layers U(θ) are the hidden layers. The encoding is the input layer, with angles that come from the data, and the measurement of ⟨Z₀⟩ is the output layer."}
```

The first two layers of that network are something you can already build by hand — an input
layer that encodes one feature, and a single entangling gate that shares it with a second qubit:

```qchallenge
{
  "id": "qml-challenge-encoded-point-1",
  "prompt": "Build the network's first two layers: encode the feature x = 2π/3 with RY(2.0944) on qubit 0, then entangle it onto qubit 1 with a CNOT (control 0). Target: 0.5|00⟩ + 0.866|11⟩.",
  "qubits": 2,
  "target": { "program": "RY 0 2.0944\nCNOT 0 1" },
  "allowedGates": ["RY", "CNOT"],
  "hint": "RY(θ) puts cos(θ/2) on |0⟩ and sin(θ/2) on |1⟩, so the full feature 2.0944 goes into the gate — the trap is entering the half-angle 1.0472 yourself, which lands the wrong amplitudes. Then a CNOT with control 0 copies the excitation: the |1⟩ branch flips qubit 1, stacking the weight on |00⟩ and |11⟩."
}
```

The design knobs are the same kind you know: depth (number of layers), the entangling pattern
(linear / circular / all-to-all), the rotation gates, and the measurement. And just like a neural
net, you get gradients — exactly, via the **parameter-shift rule**: for a gate
$R(\theta)=e^{-i\theta P/2}$,
$$
\frac{\partial f}{\partial \theta} = \tfrac{1}{2}\big[f(\theta+\tfrac{\pi}{2}) - f(\theta-\tfrac{\pi}{2})\big],
$$
an exact derivative from two circuit evaluations — no finite differences.

```qcard
{"id":"qml-parameter-shift-rule-1","prompt":"You want ∂f/∂θ for one gate angle. Two runs of the circuit give f(θ + π/2) = −0.2 and f(θ − π/2) = 0.6. What is the derivative?","check":{"type":"number","fields":[{"label":"∂f/∂θ","answer":-0.4,"tolerance":0.005}],"misses":[{"values":[-0.8],"why":"That is the full difference. The rule takes half of it."},{"values":[0.4],"why":"The size is right and the sign is reversed. The rule takes the value at θ + π/2 minus the value at θ − π/2."},{"values":[0.2],"why":"That is the average of the two values. The rule takes half of their difference."},{"values":[-0.2546],"why":"That divides the difference by the distance between the two angles, π, as a finite difference does. The parameter-shift rule multiplies it by ½."}]},"answer":"Half of the difference: ½ × (−0.2 − 0.6) = −0.4. The parameter-shift rule needs only these two evaluations for each angle, and the formula is exact, with no finite-difference error."}
```

The output layer of this "network" is nothing more than an expectation value — so read one
yourself. The model below has encoded an input as a concrete rotation. Work out what its
$\langle Z_0\rangle$ output reads:

```qexpect
{
  "id": "qml-expect-encoded-readout-1",
  "prompt": "A one-qubit model encodes an input as RY(π/3) applied to |0⟩. The model's output is the expectation ⟨Z₀⟩. What is its value?",
  "program": "RY 0 1.0472",
  "observable": "Z 0",
  "hint": "RY(θ) tilts the Bloch vector θ away from +Z, so ⟨Z⟩ = cos θ — and cos(π/3) = 1/2. The 0.75 trap is P(measuring +1) = (1 + ⟨Z⟩)/2, not the expectation itself."
}
```

And the readout is a design knob in its own right. Keep the state exactly as it is and swap the
measured observable — the model reports a *different feature* of the same encoding:

```qexpect
{
  "id": "qml-expect-x-readout-1",
  "prompt": "Same encoded state — RY(π/3) applied to |0⟩ — but the model now reads out ⟨X₀⟩ instead of ⟨Z₀⟩. What is the value?",
  "program": "RY 0 1.0472",
  "observable": "X 0",
  "hint": "After RY(θ) the Bloch vector is (sin θ, 0, cos θ): the Z readout gave cos(π/3) = 0.5, but X reads the horizontal component sin(π/3) = √3/2 ≈ 0.87. Same state, different observable, different output — the measurement basis is a modeling decision, not an afterthought."
}
```

## Two ways to learn

With data encoded and gradients in hand, there are two routes to a trained model.

**Quantum kernels.** Don't train the circuit at all — use it to *measure similarity*. Encode each
point with a feature map and compute the fidelity kernel
$$
K(x_i, x_j) = |\langle \phi(x_i)|\phi(x_j)\rangle|^2,
$$
then hand the kernel matrix to a classical SVM. The matrix has one entry for each pair
of training points, so the number of circuit evaluations grows as the square of the dataset. Fitting
the SVM is a convex problem: it has no poor local minimum. The quantum feature map can carve a boundary in a
space that's hard to reach classically — turning a linearly-inseparable dataset separable. Try it:
switch the feature map and push the scale slider to watch over-encoding *hurt*.

```qkernel
{"dataset": "circles", "map": "iqp"}
```

**Variational training.** Or train the circuit end to end, like a neural net: encode $x$, apply the
ansatz $U(\theta)$, measure $\langle Z_0\rangle$, compute a loss, and descend the gradient
(parameter-shift). Press **Train** and watch a tiny 2-qubit classifier carve out its decision
boundary while the loss falls:

```qvqc
{"dataset": "blobs"}
```

The boundary you just watched is drawn by a sign: the trainer labels a point $+1$ or $-1$
according to the sign of $\langle Z_0\rangle$. Push an encoded feature past the equator and the
readout flips negative — verify the $-1$ side by hand:

```qexpect
{
  "id": "qml-expect-negative-class-1",
  "prompt": "A variational classifier labels points by the sign of ⟨Z₀⟩. An input is encoded as RY(2π/3) applied to |0⟩. What does ⟨Z₀⟩ read for this point?",
  "program": "RY 0 2.0944",
  "observable": "Z 0",
  "hint": "⟨Z⟩ = cos θ, and 2π/3 sits past the equator: cos(2π/3) = −1/2. Probabilities can never go negative but expectations can — the 0.75 trap is P(measuring 1) = (1 − ⟨Z⟩)/2, not the readout. A signed output is exactly what lets one number act as a class label."
}
```

That trainer reads its prediction from $\langle Z_0\rangle$ on an *entangled* two-qubit state —
and entanglement does something counterintuitive to a single-qubit readout. Work out the value:

```qexpect
{
  "id": "qml-expect-entangled-readout-1",
  "prompt": "An entangling layer prepares the Bell state (H then CNOT). Your model takes its output from the single-qubit expectation ⟨Z₀⟩. What is that value?",
  "program": "H 0\nCNOT 0 1",
  "observable": "Z 0",
  "hint": "Alone, an entangled qubit is a coin flip: the Bell state's single-qubit marginal is maximally mixed, so ⟨Z₀⟩ = 0. The correlation lives in joint readouts like ⟨Z₀Z₁⟩ — a readout design lesson: entangle too hard right before measuring one qubit and your model outputs noise."
}
```

That hint's fix is worth doing, not just reading: move the readout to the joint observable and
the signal the single qubit lost comes back —

```qexpect
{
  "id": "qml-expect-zz-correlation-1",
  "prompt": "Same Bell-state model (H then CNOT), but the readout is now the correlation feature ⟨Z₀Z₁⟩. What is its value?",
  "program": "H 0\nCNOT 0 1",
  "observable": "Z 0 Z 1",
  "hint": "Each qubit alone is a coin flip (⟨Z₀⟩ = ⟨Z₁⟩ = 0), but the pair always agrees: the only outcomes are 00 and 11, and both are +1 eigenstates of Z₀Z₁, so the expectation is exactly +1. Entanglement moves the signal from the marginals into the correlations — a joint observable is how a model reads it back out."
}
```

## QNN architectures

The ansatz $U(\theta)$ is where the art lives. Common families:

- **Hardware-efficient** — alternate single-qubit rotations with nearest-neighbor CNOTs. Shallow
  and device-friendly, but prone to the barren plateaus below.
- **Strongly-entangling** — a ring of entanglers whose range changes from layer to layer. More expressive, deeper.
- **Convolutional QNN** — local gates in a translationally-invariant pattern, à la CNNs; good for
  data with spatial structure.

Wiring these entangling patterns is where real circuits quietly go wrong. The layer below was
meant to run a linear CNOT chain, but as wired no two-qubit gate ever touches the readout qubit —
it stays in a product state, and nothing a later layer does can route the other features into
$\langle Z_0\rangle$:

```qdebug
{
  "id": "qml-debug-decoupled-readout-1",
  "prompt": "This hardware-efficient layer should entangle the register as a linear chain — CNOT(0,1) then CNOT(1,2) — so readout qubit 0 becomes entangled with the rest and later layers can steer every feature into ⟨Z₀⟩. As wired, the entanglers only touch qubits 1 and 2, leaving qubit 0 decoupled. Rewire the entangling layer.",
  "qubits": 3,
  "broken": { "program": "RY 0 0.7854\nRY 1 0.7854\nRY 2 0.7854\nCNOT 1 2\nCNOT 2 1" },
  "target": { "program": "RY 0 0.7854\nRY 1 0.7854\nRY 2 0.7854\nCNOT 0 1\nCNOT 1 2" },
  "allowedGates": ["RY", "CNOT"],
  "hint": "Trace which qubits each CNOT touches: neither one involves qubit 0, so the readout qubit stays in a product state and no later layer can steer the other features into ⟨Z₀⟩. Keep the three RY rotations and rebuild the chain from the readout qubit down: CNOT(0,1), then CNOT(1,2). ⟨Z₀⟩ itself reads the same straight after the fix; the entanglement pays off once another rotation layer follows."
}
```

More expressive is not automatically better — which the next section makes painfully clear.

## The catch: barren plateaus

Here is the wall. For sufficiently random, expressive PQCs, the gradient of the cost function
**vanishes exponentially with qubit count**: $\mathrm{Var}(\partial C/\partial\theta) \sim 2^{-n}$.
The optimizer sees a flat, featureless landscape and makes no progress — and no amount of training
steps helps, because there is no slope to follow.

See it happen. The plot below samples random circuits and tracks the gradient variance versus
qubit count. The **global** cost (measuring all qubits) collapses exponentially; the **local** cost
(measuring one qubit) stays in a band at shallow depth — the single most important mitigation.
Then raise the depth slider and watch the local band start to tilt too — locality buys trainability,
not immunity, and Cerezo et al. show the local cost collapses as well once depth grows well past the
range this slider offers:

```qcard
{"id":"qml-barren-plateau-1","prompt":"For a random, expressive circuit with a global cost, the variance of the gradient is 0.064 at 4 qubits and falls as 2^(−n) with the number of qubits n. What is it at 10 qubits?","hint":"How many times does it halve on the way from 4 qubits to 10?","check":{"type":"number","fields":[{"label":"Variance","answer":0.001,"tolerance":5e-05}],"misses":[{"values":[0.0256],"why":"That scales it by 4/10, as if it fell in proportion to 1/n. It halves with every qubit you add."},{"values":[6.25e-05],"why":"That divides by 2¹⁰. The value 0.064 already belongs to 4 qubits, so only the 6 added ones count."},{"values":[0.032],"why":"That halves it once. It halves once for each of the 6 added qubits."}]},"answer":"Six more qubits halve it six times: 0.064 / 2⁶ = 0.001. This is a barren plateau. The landscape flattens exponentially as qubits are added, and the optimizer has no slope to follow. The most important mitigation is a local cost, built from terms that each measure one or a few qubits, with the same minimum as the real goal."}
```

```qbarren
{"depth": 2, "samples": 400}
```

Going local only helps if the new cost still wants the same answer. Suppose the goal is a circuit
that leaves every qubit in $\ket{0}$. The global cost is the chance that the full bitstring is not
all zeros. Measuring qubit 0 alone trains well and solves a different problem: it is satisfied
while the other qubits hold anything. Use the average over all qubits of the chance that each one
reads 1. Each term looks at a single qubit, so the gradient survives at shallow depth, and the
average reaches zero for exactly the state you wanted.

The other mitigations follow the same logic: keep cost functions local, keep ansätze structured
(problem-inspired, not random), initialize near the identity, and train layer-by-layer. Barren
plateaus are *the* reason "just make it bigger" fails in QML.

## The tooling: PennyLane + Braket

PennyLane is the framework that makes all of this differentiable on Braket — it handles
parameter-shift gradients on Braket devices and hardware, backprop on PennyLane's own simulator, an optimizer library, and one-line
device switching:

```python
import pennylane as qml

# Use Braket local simulator
dev = qml.device("braket.local.qubit", wires=4)

# Or use Braket managed simulator
dev = qml.device("braket.aws.qubit", device_arn="arn:aws:braket:::device/quantum-simulator/amazon/sv1",
                 s3_destination_folder=("bucket", "prefix"), wires=4, shots=1000)

@qml.qnode(dev)
def circuit(params, x):
    # Encode data
    for i in range(4):
        qml.RY(x[i], wires=i)
    # Trainable layer
    qml.StronglyEntanglingLayers(params, wires=range(4))
    return qml.expval(qml.PauliZ(0))
```

PennyLane handles automatic differentiation (parameter-shift on Braket devices and QPUs, backprop on PennyLane's `default.qubit`), an
optimizer library (gradient descent, Adam, QNG), one-line device switching (local → SV1 → QPU), and
integration with PyTorch, TensorFlow, and JAX.

On the local simulator those gradients are free; a managed simulator (SV1) meters them by the minute, at least 3 seconds per task. On a QPU, every parameter-shift evaluation submitted on its own is a billed
task — and a training loop multiplies that meter fast. (Some QPUs accept many circuits in one task;
the Hybrid Jobs lesson covers these program sets.) Price a single gradient step before you
believe hardware training is casual:

```qcostestimate
{
  "id": "qml-cost-param-shift-step-1",
  "prompt": "One parameter-shift gradient step for a 6-parameter model runs 2 evaluations per parameter — 12 tasks — at 100 shots each on IonQ. What does the single step cost?",
  "provider": "IonQ",
  "shots": 100,
  "tasks": 12,
  "hint": "Every one of the 12 evaluations is its own task: a flat {perTask} plus {shots} × {perShot} in shots. The trap is pricing one task and forgetting that parameter-shift pays the meter 2 × P times per step — and a training run repeats this every iteration."
}
```

## Does it actually help? — and a check

The honest answer: **sometimes, and only for the right data.** A quantum model helps when the data
has structure that a quantum feature map captures and classical models cannot efficiently — and the
"power of data" results (Huang et al.) show that for many problems, classical ML with enough data
matches or beats it. QML is a sharp tool for specific structure, not a universal speedup. Check
yourself:

```quiz
{
  "questions": [
    {
      "id": "qml-encoding-matters",
      "q": "You angle-encode one feature as RY(s·x) applied to |0⟩, where s is a scale you choose. What is the smallest s above 0 at which the points x = 1 and x = 3 load the same state, so that no training can separate them? Give it to two decimals.",
      "hint": "RY(θ) turns the Bloch vector by θ. How far apart must two angles be for the vector to point the same way?",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "s",
            "answer": 3.1416,
            "tolerance": 0.01
          }
        ],
        "misses": [
          {
            "values": [
              6.2832
            ],
            "why": "That works too, but a smaller one does as well. The points are 2 apart, so their angles differ by 2s, and a difference of 2π already points the Bloch vector the same way."
          },
          {
            "values": [
              1.5708
            ],
            "why": "At this scale the two angles differ by π, so the points load opposite states. That is the easiest case to separate."
          },
          {
            "values": [
              2.0944
            ],
            "why": "That sends x = 3 all the way around to |0⟩, the state of x = 0. What matters here is the distance from x = 1 to x = 3, which is 2."
          }
        ]
      },
      "a": "The two angles differ by 2s, and the states match when that difference is a full turn, 2π, so s = π ≈ 3.14. This is aliasing: features scaled too far wrap around the Bloch sphere and land on each other. The encoding sets the geometry the model works in, and a model can only separate what the encoding makes separable.",
      "review": "04-quantum-ml#getting-data-in-encoding"
    },
    {
      "id": "qml-kernel-vs-vqc-tradeoff",
      "q": "You can build a classifier from a quantum kernel and a classical SVM, or by variational training. Which of these are true? Select every one.",
      "hint": "One route keeps the circuit fixed and compares pairs of points. The other changes the circuit.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Going from 200 to 400 training points takes about four times as many kernel evaluations.",
            "correct": true
          },
          {
            "text": "Fitting the SVM to a kernel matrix is a convex problem, with no poor local minimum to get stuck in.",
            "correct": true
          },
          {
            "text": "Variational training changes the circuit itself, so it can run into a barren plateau.",
            "correct": true
          },
          {
            "text": "The kernel route runs no quantum circuits, because the SVM is a classical algorithm.",
            "why": "The SVM is classical, but each entry of its matrix is the overlap of two encoded states, and a circuit measures it."
          },
          {
            "text": "The kernel matrix has one row for each trainable angle in the circuit, so deeper circuits make it larger.",
            "why": "It has one row and one column for each training point. The feature map is fixed and has no angles to train."
          }
        ]
      },
      "a": "A quantum kernel keeps the feature map fixed, measures the similarity of every pair of points and hands the matrix to a convex SVM. The price is a number of evaluations that grows as the square of the dataset. Variational training tunes the circuit end to end. It is flexible and compact, but its landscape is not convex and can go flat.",
      "review": "04-quantum-ml#two-ways-to-learn"
    },
    {
      "id": "qml-barren-plateau",
      "q": "Your goal is a circuit that leaves all 10 qubits in |0⟩. You minimize the chance that the full bitstring is not all zeros, with a shallow circuit, and the gradient is almost flat. Which cost trains better and still asks for the same state?",
      "hint": "Check two things for each cost: how many qubits each term looks at, and which states bring it to its minimum.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "The average, over all 10 qubits, of the chance that each one reads 1.",
            "correct": true
          },
          {
            "text": "The chance that qubit 0 reads 1, estimated from one qubit on every shot.",
            "why": "It has a good gradient, but it reaches its minimum while the other nine qubits hold anything."
          },
          {
            "text": "The average, over all 10 qubits, of the chance that each one reads 0.",
            "why": "Each term is local, but minimizing this drives every qubit to |1⟩."
          },
          {
            "text": "The same chance as now, estimated from a hundred times as many shots per step.",
            "why": "More shots measure the gradient more precisely. They do not make it any larger, and a global cost is what makes it small."
          }
        ]
      },
      "a": "With a global cost, the variance of the gradient falls exponentially with the number of qubits. Each term of the average looks at a single qubit, so its gradient survives at shallow depth, and the average is zero only when every qubit is in |0⟩. Other mitigations are a structured ansatz, parameters that start near the identity, and training layer by layer.",
      "review": "04-quantum-ml#the-catch-barren-plateaus"
    },
    {
      "id": "qml-parameter-shift",
      "q": "A model's output is f(θ) = cos θ. The parameter-shift rule gives its derivative as ½[f(θ + π/2) − f(θ − π/2)]. A colleague replaces π/2 with a small shift of 0.01 and keeps the ½. At θ = π/2, what does each version return? Angles are in radians.",
      "hint": "Put the numbers in: the first version needs cos π and cos 0. For the second, use the same formula and find how far cos θ moves over such a small step on each side of π/2.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Shift of π/2",
            "answer": -1,
            "tolerance": 0.005
          },
          {
            "label": "Shift of 0.01",
            "answer": -0.01,
            "tolerance": 0.0005
          }
        ],
        "misses": [
          {
            "values": [
              -1,
              -1
            ],
            "why": "The first is right. The ½ belongs to the shift of π/2 only. With a small shift you would have to divide by 2 × 0.01 to get near −1."
          },
          {
            "values": [
              1,
              0.01
            ],
            "why": "The sizes are right and the signs are reversed. Near π/2 the cosine is going down, so the value at the larger angle is the smaller one."
          },
          {
            "values": [
              -2,
              -0.02
            ],
            "why": "Those are the differences before the ½."
          }
        ]
      },
      "a": "The true derivative is −sin(π/2) = −1. The rule finds it exactly from two circuit runs: ½(cos π − cos 0) = −1. With a shift of 0.01 the same formula gives about −0.01. Parameter shift is an exact formula tied to a large, fixed shift. Small steps belong to finite differences, which divide by the step and stay approximate.",
      "review": "04-quantum-ml#the-model-a-pqc-is-a-neural-network"
    }
  ]
}
```

---

## Mixed practice

Every exercise so far sat under the heading that named its tool. These four do not. Each one needs an idea from this section and one from an earlier section, and the first job is to work out which. Pick or type your answer. The site marks it, says why, and brings the question back for review, sooner if you missed it.

```quiz
{
  "questions": [
    {
      "id": "mix-qml-amplitude-encoding-depth",
      "q": "You load 256 features with amplitude encoding. Its gate count grows as O(N), so take it as 256 two-qubit gates, each with a 99% chance of running without an error, independently of the others. How many qubits does it use, and what is the chance that the whole circuit runs without an error?",
      "hint": "Every added qubit doubles the number of amplitudes. For independent gates, the chances multiply.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Qubits",
            "answer": 8,
            "tolerance": 0
          },
          {
            "label": "P(no error)",
            "answer": 0.076,
            "tolerance": 0.004
          }
        ],
        "misses": [
          {
            "values": [
              256,
              0.076
            ],
            "why": "The chance is right. One qubit per feature is what angle encoding uses. Amplitude encoding stores the features in 2ⁿ amplitudes."
          },
          {
            "values": [
              8,
              0.923
            ],
            "why": "The qubits are right. That chance counts one gate per qubit, 0.99⁸. The gates grow with the 256 features."
          },
          {
            "values": [
              8,
              0.99
            ],
            "why": "The qubits are right. That is the chance for a single gate, and all 256 have to work."
          }
        ]
      },
      "a": "log₂ 256 = 8 qubits, and 0.99²⁵⁶ ≈ 0.076. Amplitude encoding saves qubits, but the circuit that prepares arbitrary amplitudes grows with the number of features, and noise builds up along it. Angle encoding would spend 256 qubits on a single layer of one-qubit rotations.",
      "review": "04-quantum-ml#getting-data-in-encoding"
    },
    {
      "id": "mix-qml-same-loop-as-qaoa",
      "q": "QAOA for MaxCut and a variational classifier run the same kind of loop. Which of these are true of both? Select every one.",
      "hint": "Both have a circuit with adjustable angles and a classical program that adjusts them. Look at where each circuit comes from and what number it tries to improve.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "A classical optimizer picks the next set of angles for the circuit.",
            "correct": true
          },
          {
            "text": "On a QPU, the cost comes from expectation values estimated over many shots.",
            "correct": true
          },
          {
            "text": "The entangling gates of the circuit follow the edges of the graph being solved.",
            "why": "Only in QAOA, whose cost unitary comes from the problem. The classifier has an encoding layer and then trainable layers."
          },
          {
            "text": "The cost compares the output of the circuit with the labels of a training set.",
            "why": "Only the classifier has data and labels. QAOA's cost is the expected cut of one graph."
          },
          {
            "text": "Every new set of angles means running the circuit again to get its cost.",
            "correct": true
          }
        ]
      },
      "a": "The loop is shared: run a parameterized circuit, estimate expectation values from shots, let a classical optimizer update the angles, repeat. The objective and the circuit differ. QAOA improves the expected cut of one problem, with layers built from that problem. The classifier lowers a loss over labeled data, with an encoding layer followed by trainable layers.",
      "review": "03-algorithms#variational-algorithms-and-qaoa"
    },
    {
      "id": "mix-qml-gradient-shot-budget",
      "q": "A model has 40 trainable angles. You want the full gradient of its output for one data point, with the parameter-shift rule and 1,000 shots for each expectation value. The device bills $0.30 per task and $0.00145 per shot, and each circuit run is its own task. What does the gradient take?",
      "hint": "The rule needs a fixed number of evaluations per angle. The bill has two parts: one counts tasks, the other counts every shot.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Circuit runs",
            "answer": 80,
            "tolerance": 0
          },
          {
            "label": "Shots in total",
            "answer": 80000,
            "tolerance": 0
          },
          {
            "label": "Cost in dollars",
            "answer": 140,
            "tolerance": 0.5
          }
        ],
        "misses": [
          {
            "values": [
              40,
              40000,
              70
            ],
            "why": "That runs the circuit once per angle. The rule needs two evaluations for each angle, one on each side."
          },
          {
            "values": [
              80,
              80000,
              116.3
            ],
            "why": "The runs and the shots are right. The bill charges the task fee once. Each of the 80 runs is its own task."
          },
          {
            "values": [
              80,
              1000,
              25.45
            ],
            "why": "The runs are right. The 1,000 shots are for each expectation value, and each run measures one."
          }
        ]
      },
      "a": "Two evaluations per angle make 80 circuit runs and 80,000 shots. The bill is 80 × 0.30 + 80,000 × 0.00145 = 24 + 116 = 140 dollars, for one gradient of one data point. Training repeats that for every step, so develop and train on a simulator first.",
      "review": "04-quantum-ml#the-tooling-pennylane-braket"
    },
    {
      "id": "mix-qml-stalled-training-cause",
      "q": "Training on a QPU has stalled. Each gradient, estimated with 100 shots per circuit run, lands anywhere between −0.1 and 0.1 and changes sign when you repeat it. On a noiseless simulator with exact expectation values, the same gradients are about 0.04. What is the most likely cause?",
      "hint": "One kind of cause belongs to the circuit and would show up on a perfect machine too. Another comes from how the numbers are measured.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "Shot noise and device error hide a slope that is really there.",
            "correct": true
          },
          {
            "text": "The circuit is on a barren plateau, so its gradient has vanished.",
            "why": "A plateau belongs to the circuit, so the exact gradient on the simulator would be close to zero too. It is 0.04."
          },
          {
            "text": "The shift of π/2 is too large, so the derivative is only approximate.",
            "why": "The parameter-shift rule is exact with that shift. The two values disagree because one of them is measured from few shots."
          },
          {
            "text": "The optimizer has reached a minimum, where every gradient is zero.",
            "why": "At a minimum the exact gradients would be zero. The simulator still finds a slope of 0.04."
          }
        ]
      },
      "a": "The test is the same gradient on a noiseless simulator with exact expectation values. If it is tiny there too, the circuit has a barren plateau and needs another ansatz or a local cost. If it is clearly non-zero there, noise or too few shots are hiding it. With 100 shots per run, shot noise alone can blur a gradient by about 0.07, and with 10,000 shots by about 0.007.",
      "review": "04-quantum-ml#the-catch-barren-plateaus"
    }
  ]
}
```

---

## Hands-On Exercises

1. **`notebooks/01-data-encoding.ipynb`** — Implement angle, amplitude, and IQP encodings on a small hardcoded dataset and read out the exact state each prepares. Visualize the quantum states produced by each encoding. Compare qubit requirements and circuit depth.

2. **`notebooks/02-quantum-kernels.ipynb`** — Build a quantum kernel using IQP encoding and read it exactly from the state vector. Check it is a valid similarity and that the sampled estimate matches within shot noise. Classify a 2D problem with a nearest-class-mean rule. Compare to an angle-encoding kernel.

3. **`notebooks/03-variational-classifier.ipynb`** — Build a VQC for binary classification on a toy dataset (two blobs). Compute parameter-shift gradients and verify them against a finite difference. Train with gradient descent and plot the learned decision boundary.

4. **`notebooks/04-pennylane-braket.ipynb`** — Set up PennyLane with Braket backends. Define QNodes with automatic differentiation and confirm the gradient against the parameter-shift rule by hand. Train a classifier with a PennyLane optimizer (Adam, gradient descent). Switch from `default.qubit` to `braket.local.qubit` with one string; the SV1 and QPU version is shown commented and never run.

5. **`notebooks/05-qnn-architecture.ipynb`** — Compare product-rotation, hardware-efficient and strongly-entangling architectures. Implement the Meyer-Wallach entanglement measure and compare the average entanglement each ansatz produces over random parameters.

6. **`notebooks/06-barren-plateaus.ipynb`** — Demonstrate barren plateaus: plot gradient variance vs. qubit count for random circuits. Then contrast a global cost with a local one and watch the local cost keep its gradient for longer. The other mitigations (structured ansatz, identity initialization, layer-wise training) are described, not run.

7. **`notebooks/07-hybrid-ml-job.ipynb`** — Package a QML training loop as a Braket Hybrid Job. Track training loss via CloudWatch metrics. Use checkpointing for long training runs. Demonstrate production QML workflow.

**Scripts:**
- `scripts/feature_maps.py` — Reusable data encoding circuits (angle, amplitude, IQP). Re-uploading
  is not shipped as an encoder — you build it yourself in `04-pennylane-braket.ipynb` Exercise 1.
- `scripts/classifiers.py` — VQC and quantum kernel classifier implementations
- `scripts/training.py` — `train_vqc`: PennyLane analytic-gradient descent returning the optimal
  params plus per-epoch loss and accuracy history, with a progress line every ten epochs

## Where this goes next

You can now encode data, build and train quantum models, and recognize the barren-plateau wall. The
next module, **`05-quantum-chemistry`**, points the same variational machinery at molecules:
the Variational Quantum Eigensolver (VQE) finds ground-state energies of molecular Hamiltonians —
arguably the most promising near-term application of everything you've built so far.

---

## References

### AWS Documentation
- [Quantum Machine Learning on Amazon Braket](https://github.com/amazon-braket/amazon-braket-examples/tree/main/examples/quantum_machine_learning) — Official QML examples
- [PennyLane-Braket plugin](https://amazon-braket-pennylane-plugin-python.readthedocs.io/) — Plugin documentation for using PennyLane with Braket devices
- [Hybrid Jobs for QML](https://github.com/amazon-braket/amazon-braket-examples/blob/main/examples/hybrid_jobs/1_Quantum_machine_learning_in_Amazon_Braket_Hybrid_Jobs/Quantum_machine_learning_in_Amazon_Braket_Hybrid_Jobs.ipynb) — Official hybrid job QML example

### Video Resources
- [Quantum Machine Learning — PennyLane Tutorial Series](https://www.youtube.com/playlist?list=PL-8F_hCufPN2r7dJkSUUbVQQ9CC7AV6rO) — Xanadu team, full QML course (10+ hours), covers encoding through kernel methods
- [Variational Quantum Classifiers — Qiskit Summer School](https://www.youtube.com/watch?v=3kcoaanYyZw) — Amira Abbas, 90 min, VQC theory and implementation
- [Barren Plateaus in Quantum ML — Cerezo et al.](https://www.youtube.com/watch?v=gNUC2EhC2Xs) — Marco Cerezo, 45 min, rigorous explanation of the barren plateau problem
- [Quantum Kernels for ML — AWS Quantum Computing Blog](https://www.youtube.com/watch?v=tMv-sA8pIYM) — 30 min, quantum kernel methods on Braket
- [PennyLane + Amazon Braket Integration](https://www.youtube.com/watch?v=1eJmVTlxzB8) — AWS tutorial, 20 min, setup and first QML circuit
- [Data Encoding in Quantum Computing — Maria Schuld](https://www.youtube.com/watch?v=r-L9DjOMqWA) — Maria Schuld (Xanadu), 50 min, deep dive into encoding strategies and their implications

### Papers & Further Reading
- [Supervised learning with quantum-enhanced feature spaces (Havlicek et al., 2019)](https://arxiv.org/abs/1804.11326) — Foundational paper on quantum kernels
- [Power of data in quantum machine learning (Huang et al., 2021)](https://arxiv.org/abs/2011.01938) — When does quantum ML actually help? Rigorous analysis
- [Barren plateaus in quantum neural network training landscapes (McClean et al., 2018)](https://arxiv.org/abs/1803.11173) — The original barren plateau paper
- [Expressibility and Entangling Capability of PQCs (Sim et al., 2019)](https://arxiv.org/abs/1905.10876) — Quantifying circuit expressivity
- [Machine learning with quantum computers (Schuld & Petruccione)](https://link.springer.com/book/10.1007/978-3-030-83098-4) — Best textbook on QML, covers all topics in this section
