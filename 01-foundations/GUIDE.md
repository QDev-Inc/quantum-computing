# Quantum Computing Foundations

In the prerequisites you learned to **describe** a qubit — to spin the coin, write down where
it leans, and read off the odds of heads or tails. That is a noun. This module is about the
**verbs**: how to *act* on a qubit, *combine* two of them into something with no classical
shadow, and *read* the answer back out.

By the end you will have built, by hand, the single most important two-qubit state in all of
quantum computing — and you will have watched, on screen, the thing Einstein called
"spooky." Everything here runs live in your browser; no install, no AWS account, no cost.

> **You'll come away able to** place any single-qubit state on the Bloch sphere, drive it
> with gates, reason about measurement as sampling, and prepare and test entangled pairs on
> the Amazon Braket SDK. **You'll want first:** the prerequisites module (Dirac notation,
> unit vectors in $\mathbb{C}^2$, the Born rule, basic NumPy). If $\ket{\psi} = \alpha\ket{0} + \beta\ket{1}$
> reads cleanly, you're ready.

---

## The qubit, in one breath

A classical bit sits at 0 or 1. A qubit lives in a superposition of both:

$$
\ket{\psi} = \alpha\ket{0} + \beta\ket{1}, \qquad |\alpha|^2 + |\beta|^2 = 1
$$

The two complex numbers $\alpha$ and $\beta$ are **amplitudes** — the precise version of "which
way the spun coin leans." As a vector, $\ket{0} = \begin{bmatrix} 1 \\ 0 \end{bmatrix}$ and
$\ket{1} = \begin{bmatrix} 0 \\ 1 \end{bmatrix}$, so a qubit is just a unit vector in
$\mathbb{C}^2$.

Here is the spun coin made literal. Qubit 0 starts flat at $\ket{0}$; a Hadamard ($H$) sets
it spinning into the perfectly balanced superposition $\ket{+}$. Read the amplitude bars and
the Dirac state below — this is the whole noun in one gate:

```qsim
qubits 1
H 0
```

One subtlety you will lean on constantly: an overall **global phase** $e^{i\gamma}\ket{\psi}$
changes nothing you can measure. Only the *relative* phase between the $\ket{0}$ and $\ket{1}$
parts is physical. Hold that thought — it is why the Bloch sphere works.

```qcard
{"id":"found-global-phase-1","prompt":"Which of these states can no measurement tell apart from `(|0⟩ + |1⟩)/√2`?","check":{"type":"choice","options":[{"text":"`(−|0⟩ − |1⟩)/√2`","correct":true},{"text":"`(|0⟩ − |1⟩)/√2`","why":"The minus sign is on the `|1⟩` part alone, so it is a relative phase. The state is a different one, even though both give 0 half the time."},{"text":"`(|0⟩ + i|1⟩)/√2`","why":"The i is on the `|1⟩` part alone, so it is a relative phase, and relative phase can be measured."},{"text":"`(i|0⟩ − i|1⟩)/√2`","why":"Take out the common factor i and `(|0⟩ − |1⟩)/√2` is left. Its two parts still differ by a minus sign, which is a relative phase."}]},"answer":"Multiply `(|0⟩ + |1⟩)/√2` by −1 and you get `(−|0⟩ − |1⟩)/√2`. The factor is on both parts, so it is a global phase and changes nothing you can measure. A factor on only one part changes the relative phase between `|0⟩` and `|1⟩`, and that is physical."}
```

## Measurement — what "looking" costs

Before we act on a qubit, we have to be honest about what happens when we *look* at one,
because looking is destructive. Measurement in the computational basis is **probabilistic and
irreversible**:

- The probability of outcome $\ket{x}$ is $|\braket{x}{\psi}|^2$ — the **Born rule**.
- The act of measuring **collapses** the state onto the outcome you got. Measure $\ket{+}$,
  see "0," and the qubit is now $\ket{0}$ — the rest of the superposition is gone for good.

So a single measurement tells you almost nothing. To see the *distribution* a state encodes,
you prepare it, measure, and repeat — each run is a **shot**. The empirical histogram creeps
toward the true Born-rule probabilities as the shot count grows, and any one run can still miss them.
That convergence is the entire reason real quantum hardware is billed per shot.

```qcard
{"id":"found-shots-1","prompt":"A state has P(0) = 0.5. You run 100 shots on a perfect, noiseless simulator and count 57 zeros. What explains the 57?","check":{"type":"choice","options":[{"text":"Each shot is a random draw, so 100 of them can land this far from 50.","correct":true},{"text":"The true P(0) must be close to 0.57, because the simulator has no noise.","why":"P(0) is fixed by the state at 0.5. A noiseless simulator still draws each shot at random, so one count of 100 does not reveal the exact probability."},{"text":"The simulator has a bug, because a noiseless run gives exactly 50 zeros.","why":"Noiseless means the gates and the readout make no errors. The outcome of each shot is still random, so counts vary from run to run."},{"text":"The first shots collapsed the state, so the later ones measured `|0⟩`.","why":"Every shot starts from a freshly prepared state. A collapse in one shot does not carry over to the next."}]},"answer":"Measurement is a random draw from the Born-rule probabilities, even on a perfect machine. A finite histogram scatters around them, and the scatter in the fraction shrinks as the shot count grows. A finite run can match the probabilities exactly, but only by luck."}
```

Run it yourself. This is $\ket{+}$ again; fire 1 shot, then 10, 100, 1,000, 10,000 and watch
the bars settle onto the 50/50 line the Born rule predicts:

```qshots
qubits 1
H 0
```

That gap between "what one shot shows" and "what the state actually is" is the texture of all
quantum experiments. Keep it in mind: every claim we make about a state is really a claim
about a histogram.

## Gates as rotations

Now the verbs. A quantum **gate** is a unitary matrix — a transformation that preserves length
(so a unit vector stays a unit vector). On a single qubit there is a far friendlier picture
than matrices: **every gate is a rotation of the Bloch sphere.** The north pole is $\ket{0}$,
the south pole is $\ket{1}$, the equator is maximal superposition, and a gate just turns the
arrow.

Scroll through one rotation and watch it happen — the arrow leaves the north pole, sweeps
through the equator, and lands on the south pole:

```qscrolly
{"beats":[{"caption":"Start at the north pole: the ground state, |0>. All of the amplitude sits on |0>.","theta":0},{"caption":"A rotation tips the arrow toward the equator — the qubit is now an equal superposition of |0> and |1>.","theta":1.5707963267948966},{"caption":"Push the rotation further and the arrow swings past the equator: |1> grows as |0> fades.","theta":2.0943951023931953},{"caption":"At the south pole the half-turn is complete — a single gate has carried |0> all the way to |1>.","theta":3.141592653589793}]}
```

```qcard
{"id":"found-gate-rotation-1","prompt":"A single-qubit gate tips the arrow for `|0⟩` from the north pole down to a point on the equator. Where does the same gate send the arrow for `|1⟩`?","check":{"type":"choice","options":[{"text":"To the opposite point on the equator","correct":true},{"text":"To the same point on the equator as `|0⟩`","why":"Two different arrows would become one, and no rotation does that. A rotation keeps the angle between any two arrows."},{"text":"To the north pole, trading places with `|0⟩`","why":"The poles trade places only when the gate carries `|0⟩` all the way to the south pole. Here it stopped at the equator."},{"text":"Nowhere, it stays at the south pole","why":"The gate turns the whole sphere. If the south pole stayed still, the north pole would have stayed still too."}]},"answer":"A gate rotates the whole Bloch sphere as one rigid ball. `|0⟩` and `|1⟩` start at opposite ends of a line through the center, so they stay opposite. When one lands on the equator, the other lands on the equator's far side."}
```

Build a state by hand and feel it. Drag $\theta$ (how far from the north pole) and $\phi$ (how
far around) and watch the amplitudes, the probabilities, and the gate sequence that produces
your state:

```qbloch
```

The parameterization you just drove is exactly

$$
\ket{\psi} = \cos\tfrac{\theta}{2}\ket{0} + e^{i\phi}\sin\tfrac{\theta}{2}\ket{1},
$$

and the rotation gates are how you reach any point on the sphere:

- $R_x(\theta)$, $R_y(\theta)$, $R_z(\theta)$ rotate by angle $\theta$ about the X, Y, Z axes.

Watch one continuous rotation gate-by-gate. $R_y(\theta)$ tips the arrow off the north pole;
drag the sphere to look around, or press play to sweep $\theta$ and watch $R_y(\theta)\ket{0}$
trace the meridian from $\ket{0}$ to $\ket{1}$:

```qscrub
qubits 1
RY 0 theta
```

You have watched rotations sweep the arrow; now place a state yourself. Drive $\theta$ and
$\phi$ until your vector sits on the target marker, then press Check — your placement is graded
by how many degrees of arc separate you from it, and a clean hit schedules this skill for
spaced review:

```qblochtarget
{
  "id": "found-bloch-plus-1",
  "prompt": "Drive the Bloch vector to |+⟩ = (|0⟩ + |1⟩)/√2 — the state H prepares from |0⟩.",
  "target": { "program": "H 0" },
  "toleranceDeg": 5,
  "hint": "θ tilts the arrow away from |0⟩ at the north pole; φ swings it around the equator. |+⟩ sits on the equator (θ = π/2) at φ = 0, pointing along +X."
}
```

Not every rotation is a clean half-turn — stop partway and you *bias* the coin instead of
flipping it. $R_y(2.2143)$ turns the arrow about 127° away from $\ket{0}$, short of the full
180° that reaches $\ket{1}$. Commit to a prediction before the simulator answers:

```qpredict
{
  "id": "found-ry-bias-1",
  "prompt": "RY(2.2143) turns the arrow about 127° away from |0⟩. Which single measurement outcome is most likely for this state? Commit your prediction, then reveal.",
  "program": "RY 0 2.2143",
  "mode": "top-outcome",
  "hint": "P(1) = sin²(θ/2), and here θ ≈ 2.2143 > π/2 — the arrow has crossed the equator, so sin²(θ/2) = 0.8 and the amplitude majority sits on |1⟩. The trap is thinking anything short of a full half-turn still favors |0⟩; the equator is the tipping point, not the pole."
}
```

## The named gates, and what phase does

With the geometry in hand, the named gates are just memorable special rotations. Here is the
reference card — but you now know what each one *does* before you read its matrix:

| Gate | Effect | Matrix |
|---|---|---|
| $X$ (NOT) | $\ket{0}\leftrightarrow\ket{1}$ — a half-turn about X | $\begin{bmatrix} 0 & 1 \\ 1 & 0 \end{bmatrix}$ |
| $Y$ | half-turn about Y | $\begin{bmatrix} 0 & -i \\ i & 0 \end{bmatrix}$ |
| $Z$ | phase flip on $\ket{1}$ — half-turn about Z | $\begin{bmatrix} 1 & 0 \\ 0 & -1 \end{bmatrix}$ |
| $H$ | swaps the Z and X axes; makes $\ket{0}\to\ket{+}$ | $\tfrac{1}{\sqrt{2}}\begin{bmatrix} 1 & 1 \\ 1 & -1 \end{bmatrix}$ |
| $S$ | quarter-turn about Z ($\pi/2$ phase on $\ket{1}$) | $\begin{bmatrix} 1 & 0 \\ 0 & i \end{bmatrix}$ |
| $T$ | eighth-turn about Z ($\pi/4$ phase on $\ket{1}$) | $\begin{bmatrix} 1 & 0 \\ 0 & e^{i\pi/4} \end{bmatrix}$ |

The deep fact hiding here: every single-qubit gate factors as
$U = R_z(\alpha)\,R_y(\beta)\,R_z(\gamma)$ up to global phase. Three rotations reach anywhere
on the sphere — which is why those few gates are enough.

The phase gates $S$ and $Z$ in that table look inert — apply one and neither probability bar
moves. On the sphere they are anything but: each swings the arrow around the vertical axis.
Prove it twice. First, reach $\ket{i} = (\ket{0} + i\ket{1})/\sqrt{2}$ — the state $S$ makes
from $\ket{+}$, a quarter of the way around the equator:

```qblochtarget
{
  "id": "found-bloch-i-1",
  "prompt": "Drive the Bloch vector to |i⟩ = (|0⟩ + i|1⟩)/√2 — the state S makes from |+⟩.",
  "target": { "program": "H 0\nS 0" },
  "toleranceDeg": 5,
  "hint": "Probabilities pin only θ: |i⟩ still splits 50/50, so θ = π/2. The i is a relative phase — swing φ to π/2, a quarter turn around the equator."
}
```

Now from memory — no marker to chase. $\ket{-} = (\ket{0} - \ket{1})/\sqrt{2}$ is what $Z$
makes of $\ket{+}$: the same 50/50 split, the opposite relative phase. Place it:

```qblochtarget
{
  "id": "found-bloch-minus-1",
  "prompt": "From memory: place |−⟩ = (|0⟩ − |1⟩)/√2 — the state Z makes from |+⟩.",
  "target": { "program": "H 0\nZ 0" },
  "toleranceDeg": 5,
  "blind": true,
  "hint": "A minus sign on |1⟩ is a relative phase of e^{iπ}: the equator again (θ = π/2), but half-way around — φ = π."
}
```

There is a sharper way to say "basis matters" than pictures: numbers. Score every shot $+1$
for outcome 0 and $-1$ for outcome 1, and the long-run average of that score is the
**expectation value** $\langle Z_0 \rangle$ — for $\ket{+}$, the 50/50 split averages to
exactly 0. But an expectation is always *of some observable*, and nothing forces you to ask
about Z. Measuring along X works the same way with a different pair of outcomes: score $+1$
when the qubit is found in $\ket{+}$ (pointing along $+X$) and $-1$ when it is found in
$\ket{-}$. Ask $\ket{+}$ about the X axis:

```qexpect
{
  "id": "found-expect-basis-1",
  "prompt": "For |+⟩ = H|0⟩, the Z-basis histogram splits 50/50, so ⟨Z₀⟩ = 0. What is the expectation value ⟨X₀⟩ for the same state?",
  "program": "H 0",
  "observable": "X 0",
  "hint": "|+⟩ points along the +X axis of the Bloch sphere — it is exactly the state an X measurement scores +1, so an X measurement returns +1 on every shot and the long-run average is exactly +1. The trap: a state that looks maximally random in the Z basis can be perfectly certain in another basis. The observable you ask about matters as much as the state."
}
```

## The circuit model

Strung together, gates form a **circuit**, and the rules of the game are simple enough to state
in three lines:

1. Start every qubit in $\ket{0}$.
2. Apply a sequence of gates.
3. Measure some or all of the qubits.

Circuits read left to right in time. Gates acting on different qubits at the same step run in
parallel, which gives two independent sizes: **depth** (how many steps, i.e. time) and
**width** (how many qubits). The whole craft of quantum programming is doing more with less of
both.

In code, this is the Amazon Braket SDK, and it reads almost exactly like the three rules:

```python
from braket.circuits import Circuit
from braket.devices import LocalSimulator

# Build a circuit: a Hadamard on q0, then a CNOT controlled by q0.
circuit = Circuit().h(0).cnot(0, 1)

# Run it on the free local simulator.
device = LocalSimulator()
result = device.run(circuit, shots=1000).result()

# Collect measurement statistics.
counts = result.measurement_counts
```

Run that exact circuit in your browser — no install required. The printed vector is the four
amplitudes of $\ket{00}, \ket{01}, \ket{10}, \ket{11}$; you should see weight only on
$\ket{00}$ and $\ket{11}$:

```runnable
from braket.circuits import Circuit

# Entangle two qubits: a Hadamard on q0, then a CNOT controlled by q0.
circuit = Circuit().h(0).cnot(0, 1)

# Inspect the resulting state vector (amplitudes of |00>, |01>, |10>, |11>).
print(circuit.state_vector())
```

One caveat before you paste that into a local notebook: `circuit.state_vector()`
returning the amplitudes directly is a convenience of the browser kernel. Against
the real Braket SDK the same call instead *registers a result type* on the circuit
— locally, use the portable helper the course notebooks use:
`from lib.utils.statevector import statevector`, then `print(statevector(circuit))`.

When someone else's tool needs your circuit, send a file and not your Python. The common format is
OpenQASM 3. The [playground](https://learn.quantumdev.io/playground) writes it for circuits of up to
four qubits: type the gates one per line, `H 0` then `CNOT 0 1`, and press **Download .qasm**. A
three-qubit chain comes out as

```text
OPENQASM 3.0;
qubit[3] q;
h q[0];
cnot q[0], q[1];
cnot q[1], q[2];
bit[3] c;
c = measure q;
```

and reads top to bottom: the version, the register of qubits, the gates in order, then the
measurement of every qubit into classical bits. Open the file before you send it and check those
four parts. The gate names are the ones Braket uses. Many other OpenQASM 3 readers want the line
`include "stdgates.inc";` near the top and call the gate `cx`, so ask which tool will read it.

That two-line circuit is the climax of this whole module. Let's earn it.

## Two qubits, and the gates that bind them

Two qubits live in a four-dimensional space with basis $\ket{00}, \ket{01}, \ket{10},
\ket{11}$. Single-qubit gates still act on one wire at a time — but the interesting gates
**condition one qubit on another.**

The workhorse is **CNOT** (controlled-NOT): it flips the target qubit if and only if the
control is $\ket{1}$.

$$
\begin{aligned}
\text{CNOT}\ket{00} &= \ket{00} \\
\text{CNOT}\ket{01} &= \ket{01} \\
\text{CNOT}\ket{10} &= \ket{11} \\
\text{CNOT}\ket{11} &= \ket{10}
\end{aligned}
$$

CNOT together with the single-qubit gates is **universal** — that pair can approximate any
quantum computation at all. A few cousins round out the toolkit:

- **CZ** applies a $Z$ to the target when the control is $\ket{1}$; it is symmetric, so either
  qubit can be called the control.
- **SWAP** exchanges two qubits, and decomposes into three CNOTs.
- **Toffoli (CCNOT)** flips its target only when *both* controls are $\ket{1}$ — enough to do
  any classical logic reversibly.

Watch CNOT do something a classical wire cannot. On its own, CNOT just copies a definite bit —
but feed it a control that is already in superposition and the two qubits fuse. Here is the
control after a Hadamard, the moment before the CNOT:

```qsim
qubits 2
H 0
```

The control is half $\ket{0}$ and half $\ket{1}$ at once. So when CNOT "flips the target if the
control is 1," it does both at once — and that is where entanglement comes from.

## Entanglement

Apply that CNOT. The result is the **Bell state**:

$$
\ket{\Phi^+} = \tfrac{1}{\sqrt{2}}\big(\ket{00} + \ket{11}\big).
$$

Step through the construction one gate at a time — $H$ on qubit 0, then CNOT(0,1) — and watch
the two-qubit amplitudes go from a single spike to two:

```qscrub
qubits 2
H 0
CNOT 0 1
```

Look hard at $\ket{\Phi^+}$: there is **no way** to write it as (something for qubit 0) $\otimes$
(something for qubit 1). The qubits no longer have individual states — only the pair does. That
is the definition of **entanglement**: a correlation with no classical analogue.

```qcard
{"id":"found-entanglement-1","prompt":"Which of these two-qubit states are entangled? Select every one that cannot be written as (a state for qubit 0) ⊗ (a state for qubit 1).","check":{"type":"multi","options":[{"text":"`(|01⟩ + |10⟩)/√2`","correct":true},{"text":"`(|00⟩ + |01⟩)/√2`","why":"Qubit 0 is `|0⟩` in both terms, so this factors as `|0⟩ ⊗ (|0⟩ + |1⟩)/√2`."},{"text":"`(|00⟩ − |11⟩)/√2`","correct":true},{"text":"`(|00⟩ + |01⟩ + |10⟩ + |11⟩)/2`","why":"This is `(|0⟩ + |1⟩)/√2` on each qubit, multiplied out. Many terms do not mean entanglement."}]},"answer":"A product state factors into one state for each qubit. In `(|01⟩ + |10⟩)/√2` and `(|00⟩ − |11⟩)/√2`, knowing qubit 0 fixes qubit 1, and no pair of separate states multiplies out to only those two terms. Only the pair has a state, and that is entanglement."}
```

Here is the part that looks spooky. Measure qubit 0 of a Bell pair and you instantly know
qubit 1, every time, no matter how far apart they are. Measure the two panels below many times:
the entangled circuit yields only `00` and `11` (perfect correlation), while a mere product of
two superpositions — the same gates, no CNOT — scatters across all four outcomes (total
independence):

```qcorr
{
  "prompt": "Measure both qubits many times. In which circuit does qubit 1's outcome track qubit 0's, and in which is it independent?",
  "entangled": "H 0\nCNOT 0 1",
  "product": "H 0\nH 1"
}
```

Matching outcomes alone are not proof of entanglement. Flip one coin, write the result on two
slips of paper, and the slips are also random one by one and always equal. The difference shows
in a second basis: put a Hadamard on both qubits before measuring and the Bell pair still agrees
every time, while the copied coin agrees only about half the time. Notebook 1 runs both. If you
trust that these are two qubits and that each measurement does what it says, passing both tests does
show entanglement: no unentangled pair can agree more than 75% of the time, averaged over the two.
Without that trust, answers prepared in advance could still pass; ruling those out takes a CHSH test.

That copied coin is one case of a wider rule: **a qubit nobody measures can still change the
result.** Put one qubit through two `H` gates in a row and it always reads 0. There are two routes
to the outcome 1, they carry opposite signs, and they cancel. Now copy the qubit onto a second one
between the two `H` gates and never look at the copy:

```runnable
from braket.circuits import Circuit

# Two H gates in a row, then the same with a copy made in between.
print(Circuit().h(0).h(0).state_vector().round(3))
print(Circuit().h(0).cnot(0, 1).h(0).state_vector().round(3))
```

The first line has all its weight on 0. The second spreads it evenly over `00`, `01`, `10` and `11`,
so the first qubit now reads 1 half the time. The two routes no longer end in the same place: the
second qubit records which one was taken, and different outcomes cannot cancel. This is where a
qubit parts from a variable. Copying a variable leaves the original as it was. A `CNOT` onto a fresh
qubit ties the two together.

Predict before you run. You have seen the recipe and the correlation — now commit to an answer *before* the simulator reveals it: which measurement outcomes can the entangling circuit actually produce?

```qpredict
{
  "id": "found-bell-reachable-1",
  "prompt": "Which basis states can the Bell circuit (H 0; CNOT 0 1) produce on measurement? Commit your prediction, then reveal the simulation.",
  "program": "H 0\nCNOT 0 1",
  "mode": "nonzero-states",
  "hint": "The Hadamard superposes qubit 0; the CNOT ties qubit 1 to it — the two qubits always agree, so the odd-parity outcomes never appear."
}
```

The four maximally-entangled two-qubit states — the **Bell basis** — are
$\ket{\Phi^\pm} = \tfrac{1}{\sqrt{2}}(\ket{00}\pm\ket{11})$ and
$\ket{\Psi^\pm} = \tfrac{1}{\sqrt{2}}(\ket{01}\pm\ket{10})$. They are the raw fuel of quantum
teleportation and superdense coding. The pattern scales: the $n$-qubit **GHZ state**
$\tfrac{1}{\sqrt{2}}(\ket{0\dots0} + \ket{1\dots1})$ is entangled so totally that measuring any
one qubit collapses them all.

## Build and debug entangled states

Now you build it. Write the circuit, press Check, and your state is graded in your browser
against $\ket{\Phi^+}$ (up to global phase). You already saw the recipe — superpose, then
control a flip:

```qchallenge
{
  "id": "c6omjbc",
  "prompt": "Prepare the Bell state |Φ+⟩ = (|00⟩ + |11⟩)/√2 on two qubits.",
  "qubits": 2,
  "target": { "program": "H 0\nCNOT 0 1" },
  "starter": "H 0",
  "allowedGates": ["H", "X", "CNOT"],
  "hints": [
    "Compare the bars. The target has weight only on |00⟩ and |11⟩, so the two qubits always agree. Which outcomes does your circuit allow that the target does not, and which qubit needs to follow the other?",
    "Put qubit 0 into superposition with H, then let it control a flip of qubit 1 with CNOT."
  ]
}
```

Building a circuit from scratch is one skill; reading someone else's and spotting why it
misbehaves is another — and it is the one you will use most on real code. The circuit below
was *meant* to prepare that same Bell state, but its two qubits come out completely
unentangled. Find the bug and fix it:

```qdebug
{
  "id": "found-debug-bell-1",
  "prompt": "This circuit was meant to prepare the Bell state |Φ+⟩ = (|00⟩ + |11⟩)/√2, but measuring it shows qubit 1 stuck at 0 while qubit 0 flips freely — the qubits never entangle. Fix the circuit.",
  "qubits": 2,
  "broken": { "program": "H 0\nCNOT 1 0" },
  "target": { "program": "H 0\nCNOT 0 1" },
  "allowedGates": ["H", "X", "CNOT"],
  "hints": [
    "Trace it one gate at a time. After the first gate, which qubit is in superposition? Then check which qubit the second gate reads and which one it changes.",
    "The CNOT uses qubit 1 as its control, and qubit 1 is always |0⟩, so it never fires. Swap its two qubits so qubit 0 is the control and qubit 1 the target."
  ]
}
```

The Bell basis has four members, and so far you have built exactly one. $\ket{\Psi^+} =
\tfrac{1}{\sqrt{2}}(\ket{01} + \ket{10})$ is the odd-parity cousin — the same perfect
correlation, except the qubits always *disagree*. It is one gate away from the recipe you
know: break the symmetry first, then entangle:

```qchallenge
{
  "id": "found-bell-psi-plus-1",
  "prompt": "Prepare the Bell state |Ψ+⟩ = (|01⟩ + |10⟩)/√2 — an entangled pair whose measurement outcomes always disagree.",
  "qubits": 2,
  "target": { "program": "X 1\nH 0\nCNOT 0 1" },
  "starter": "H 0",
  "allowedGates": ["H", "X", "CNOT"],
  "hints": [
    "The target's weight sits on |01⟩ and |10⟩: the qubits always disagree. Start from the Bell pair you already know, where they always agree, and ask what single change turns agreement into disagreement.",
    "Flip qubit 1 with X so the pair starts at |01⟩, then run the Bell recipe: H on qubit 0, CNOT(0,1). The CNOT now ties qubit 0 to a target that began opposite, so the weight lands on |01⟩ and |10⟩. Appending the X after the CNOT works just as well."
  ]
}
```

Scaling the pattern up to the GHZ state introduces a failure mode the two-qubit case never
shows: the recipe is a *chain*, and a chain has an order. Each CNOT hands the entanglement
one qubit further down the line — so a link that fires before its control is live hands off
nothing. Diagnose this one from its symptom:

```qdebug
{
  "id": "found-debug-ghz-order-1",
  "prompt": "This circuit was meant to prepare the GHZ state (|000⟩ + |111⟩)/√2, but measuring it yields only 000 and 110 — qubit 2 never leaves 0. Fix the circuit.",
  "qubits": 3,
  "broken": { "program": "H 0\nCNOT 1 2\nCNOT 0 1" },
  "target": { "program": "H 0\nCNOT 0 1\nCNOT 1 2" },
  "allowedGates": ["H", "CNOT"],
  "hints": [
    "Read the gates in time order and note each qubit's state just before each gate runs. Find the gate whose control is still |0⟩ when it fires.",
    "Read the gates in time order: when CNOT(1,2) runs, qubit 1 is still |0⟩ — a control that is always 0 never fires, so nothing reaches qubit 2. Entangle qubit 1 first, then let it pass the flip along; the chain must run down the line in order."
  ]
}
```

You diagnosed the ordering bug — now build the correct chain yourself, in real Braket Python. This
one is graded by *running your code in the browser*, on the same qcsim the lab ships: write the
circuit the way you would in a notebook and assign it to `circuit`.

```qchallenge
{
  "id": "found-ghz-py-1",
  "prompt": "Prepare the GHZ state |GHZ⟩ = (|000⟩ + |111⟩)/√2 on three qubits, in real Braket Python. Assign your circuit to `circuit`.",
  "qubits": 3,
  "target": { "program": "H 0\nCNOT 0 1\nCNOT 1 2" },
  "starter": "from braket.circuits import Circuit\ncircuit = Circuit()",
  "hints": [
    "Only |000⟩ and |111⟩ carry weight in the target, so all three qubits must agree. Check that every qubit is tied to the one before it, and that the first one starts in superposition.",
    "Open with a Hadamard on qubit 0 for the superposition, then chain the entanglement down the line: a CNOT from qubit 0 to 1, then one from qubit 1 to 2. Order matters — each control must be live before it fires."
  ],
  "tier": "py"
}
```

## Check yourself

Five questions that tie the module together. Pick or type an answer. The site marks it, says why, and
brings the question back for review, sooner if you missed it.

```quiz
{
  "questions": [
    {
      "id": "found-plus-shot-stats",
      "q": "You prepare `|+⟩` and take 400 shots. How many `0` outcomes do you expect? The count changes from run to run, with a typical spread of √(N × p × (1 − p)) for N shots and P(0) = p. What is that spread here?",
      "hint": "The Born rule gives you p for `|+⟩`. Put N and p into the formula and take the square root last.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Expected zeros",
            "answer": 200,
            "tolerance": 0
          },
          {
            "label": "Typical spread",
            "answer": 10,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              200,
              20
            ],
            "why": "That is √400. The factor p × (1 − p) belongs under the root too."
          },
          {
            "values": [
              200,
              100
            ],
            "why": "That is 400 × 0.5 × 0.5. Take its square root to get the spread."
          }
        ]
      },
      "a": "`|+⟩` has P(0) = 0.5, so you expect 400 × 0.5 = 200 zeros, with a spread of √(400 × 0.5 × 0.5) = 10. Counts such as 193 or 208 are normal, and exactly 200 comes up in only about 4% of runs. Four times as many shots only double the spread, so the fraction of zeros closes in on 0.5.",
      "review": "01-foundations#measurement-what-looking-costs"
    },
    {
      "id": "found-ry-axis-and-state",
      "q": "An arrow on the Bloch sphere starts at `|0⟩`. Which rotation brings it to `|+⟩ = (|0⟩ + |1⟩)/√2`?",
      "hint": "`|+⟩` is on the equator, pointing along +X. How far is that from the north pole, and around which axis does the arrow swing to get there?",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`RY(π/2)`",
            "correct": true
          },
          {
            "text": "`RY(π)`",
            "why": "That is a half-turn. The arrow passes the equator and ends at the south pole, `|1⟩`."
          },
          {
            "text": "`RX(π/2)`",
            "why": "This also tips the arrow down to the equator, but it turns around the X axis, so the arrow lands on the Y axis. The 50/50 split is right and the relative phase is wrong."
          },
          {
            "text": "`RZ(π/2)`",
            "why": "`RZ` turns around the vertical axis. The arrow for `|0⟩` lies on that axis, so it does not move."
          }
        ]
      },
      "a": "`|+⟩` is a quarter-turn from the north pole, along +X. `RY` turns around the Y axis, and `RY(π/2)` is that quarter-turn. Turn twice as far and `RY(π)` takes `|0⟩` to `|1⟩`.",
      "review": "01-foundations#gates-as-rotations"
    },
    {
      "id": "found-global-phase-stats",
      "q": "Someone hands you the state `e^(iπ/4)|+⟩`. What is the probability of reading 0 in the Z basis? And what is the probability of finding the qubit in `|+⟩` when you measure along X?",
      "hint": "Does the factor `e^(iπ/4)` multiply both parts of the state or only the `|1⟩` part?",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "P(0) along Z",
            "answer": 0.5,
            "tolerance": 0.005
          },
          {
            "label": "P(+) along X",
            "answer": 1,
            "tolerance": 0.005
          }
        ],
        "misses": [
          {
            "values": [
              0.5,
              0.5
            ],
            "why": "The Z basis splits 50/50, but along X the state is `|+⟩` itself, up to a global phase, so the outcome is certain."
          },
          {
            "values": [
              0.5,
              0.8536
            ],
            "why": "0.85 is what you get when the phase sits on `|1⟩` alone, as after a `T` gate. Here the factor multiplies the whole state."
          }
        ]
      },
      "a": "The factor multiplies the whole state and `|e^(iπ/4)|² = 1`, so every probability is the one `|+⟩` gives: 0.5 for reading 0 along Z, and 1 for finding `|+⟩` along X. A global phase never shows in a measurement. The same phase on the `|1⟩` part alone would be a relative phase, and it would lower the second number to about 0.85.",
      "review": "01-foundations#the-qubit-in-one-breath"
    },
    {
      "id": "found-bell-from-h-cnot",
      "q": "You start from `|10⟩`, so qubit 0 is 1 and qubit 1 is 0. You apply `H` to qubit 0 and then `CNOT(0,1)`. What state results, and is it entangled?",
      "hint": "Read `H` on `|1⟩` from the second column of its matrix. Then apply the `CNOT` to each term and try to factor what you get.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`(|00⟩ − |11⟩)/√2`, entangled",
            "correct": true
          },
          {
            "text": "`(|00⟩ + |11⟩)/√2`, entangled",
            "why": "That is the result from `|00⟩`. Here qubit 0 starts as `|1⟩`, and `H|1⟩ = (|0⟩ − |1⟩)/√2` brings a minus sign."
          },
          {
            "text": "`(|00⟩ − |10⟩)/√2`, not entangled",
            "why": "That is the state after the `H` alone. The `CNOT` still has to flip qubit 1 in the term where qubit 0 is 1."
          },
          {
            "text": "`(|01⟩ + |10⟩)/√2`, entangled",
            "why": "The qubits would disagree, which happens when qubit 1 starts as 1. Here it starts as 0, so the `CNOT` makes it agree with qubit 0."
          }
        ]
      },
      "a": "`H` turns qubit 0 into `(|0⟩ − |1⟩)/√2`, giving `(|00⟩ − |10⟩)/√2`. The `CNOT` flips qubit 1 only in the second term, giving `(|00⟩ − |11⟩)/√2`. This is the Bell state `|Φ−⟩`. It is entangled because no state for qubit 0 times a state for qubit 1 gives it.",
      "review": "01-foundations#entanglement"
    },
    {
      "id": "found-bell-measurement-no-signaling",
      "q": "You and a distant friend each hold one qubit of a pair in `|Φ+⟩ = (|00⟩ + |11⟩)/√2`. You measure yours and get `1`. What is the probability that your friend also gets `1`? Then you both measure 1,000 fresh pairs. How many of your friend's results do you expect to be `1`?",
      "hint": "After your `1`, which of the two terms is still possible? For the second number, think about how often you get a `1` yourself.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "P(friend gets 1)",
            "answer": 1,
            "tolerance": 0.005
          },
          {
            "label": "Friend's 1s in 1,000",
            "answer": 500,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              1,
              1000
            ],
            "why": "Your `1` settled that one pair. Each fresh pair gives `00` or `11` at random, so your friend gets a `1` about half the time."
          },
          {
            "values": [
              0.5,
              500
            ],
            "why": "0.5 is right before you look. Once you have a `1`, only the `|11⟩` term is left, so your friend's result is certain."
          }
        ]
      },
      "a": "The pair has weight only on `00` and `11`, so your `1` means your friend gets `1` with certainty. Over many pairs your own results are random, so your friend's are too, with about 500 of each. Your friend's list looks like coin flips until the two of you compare notes, so the pair carries no message faster than light.",
      "review": "01-foundations#entanglement"
    }
  ]
}
```

---

## Hands-On Exercises

Complete these notebooks in order:

1. **`notebooks/01-first-circuit.ipynb`** — Build your first quantum circuit, run it on the local simulator, and interpret the output. Covers: Circuit creation, LocalSimulator, measurement_counts, basic plotting.

2. **`notebooks/02-single-qubit-gates.ipynb`** — Apply X, Z, H, S, T and Ry and observe their effects on |0> and |1>. Visualize state transformations on the Bloch sphere.

3. **`notebooks/03-multi-qubit-gates.ipynb`** — Create Bell states with CNOT. Check the correlations they must show, and see why those counts alone do not prove entanglement. Explore SWAP and Toffoli gates.

4. **`notebooks/04-measurement-statistics.ipynb`** — Run circuits with varying shot counts. Observe how statistical accuracy improves with more shots. Compute expectation values from counts.

5. **`notebooks/05-circuit-composition.ipynb`** — Build larger circuits from reusable subcircuits. Use the `lib/circuits/common.py` module. Create custom parametric circuits.

**Scripts to explore:**
- `scripts/gate_library.py` — Reference showing all gate matrices and their effects
- `scripts/state_visualization.py` — Standalone helpers for plotting circuit results (the notebooks use `lib/utils/visualization.py`)

## Put it to work

This is a request as it might reach you at work. Read it and do the work in the notebook, then answer
the questions below the request. The site marks each one. Allow most of an hour.

> **From:** Aisha, developer relations\
> **Subject:** Is this pair entangled?
>
> I inherited a demo that prepares an entangled pair on qubits 0 and 1. The circuit is
> `Circuit().h(0).cnot(0, 1).cnot(1, 2)`, and the last gate has the comment "copy to q2 for
> logging, harmless". The README says: "Verified: we only ever see 00 and 11, so the qubits are
> entangled."
>
> The repository also holds a second test, which puts an `H` on both qubits just before
> measuring. Nobody remembers why. I ran both on the noiseless simulator, 1,000 shots each, and
> kept only qubits 0 and 1:
>
> | Test | 00 | 01 | 10 | 11 |
> | --- | ---: | ---: | ---: | ---: |
> | Measured directly | 501 | 0 | 0 | 499 |
> | `H` on both first | 253 | 231 | 274 | 242 |
>
> Is the README right? What is going on, and what do I change? The customer runs on Braket and
> takes circuits only as OpenQASM 3 files, so I need the working pair as a file too.

**What she needs back**

- a diagnosis Aisha can follow, with the counts of both tests before and after your change
- one sentence to replace the README's, claiming no more than the tests show
- the corrected circuit as an OpenQASM 3 file

**Where to do it.** Exercise 3 in `notebooks/05-circuit-composition.ipynb` has you repair the circuit
and write the test that would have caught the fault, then runs your test on circuits you have not
seen. The [playground](https://learn.quantumdev.io/playground) writes the file.

The notebook checks your repair and your test. The questions cover the diagnosis, the README sentence and
the file. You do not have to write the reply out.

```quiz
{
  "task": {
    "minutes": 50,
    "example": "### What to tell Aisha\nThe README's evidence does not support its claim. Flip one coin, write the result on two slips of paper, and the slips also give only `00` and `11`.\n\nThe second test is the one that can tell the difference. With an `H` on both qubits first, a Bell pair still agrees in every shot. Yours agreed in 253 + 242 = 495 of 1,000, which is what two unrelated coins would do. Taken on their own, qubits 0 and 1 are a copied coin and not an entangled pair.\n\n### Why\nAfter `h(0).cnot(0, 1)` the state is (|00⟩ + |11⟩)/√2, a Bell pair. The logging gate makes it (|000⟩ + |111⟩)/√2. All three qubits are now entangled together, and any two of them on their own are not.\n\nFollow the second test by hand. `H` on both qubits turns |00⟩ into (|00⟩ + |01⟩ + |10⟩ + |11⟩)/2 and |11⟩ into (|00⟩ − |01⟩ − |10⟩ + |11⟩)/2. Add them and `01` and `10` cancel, so the pair always agrees. With the third qubit in place, the first group carries a 0 on qubit 2 and the second a 1. They are no longer the same outcomes, so nothing cancels, and each of the four results keeps a probability of 1/4. Nobody has to read qubit 2 for this to happen.\n\nThe simulator has no noise, so noise cannot explain this. More shots would only bring each result closer to a quarter.\n\nThe comment is therefore wrong. Copying a variable leaves the variable alone. A `cnot` onto a fresh qubit does not make a separate copy; it ties the new qubit into the state.\n\n### What to change\nDelete `cnot(1, 2)`. Counts over 1,000 shots, qubits 0 and 1 only:\n\n| Circuit | Direct: 00, 01, 10, 11 | `H` on both: 00, 01, 10, 11 |\n| --- | --- | --- |\n| As shipped | 501, 0, 0, 499 | 253, 231, 274, 242 |\n| Last gate deleted | 512, 0, 0, 488 | 497, 0, 0, 503 |\n| Last gate applied twice | 478, 0, 0, 522 | 544, 0, 0, 456 |\n\nThe third row is another valid repair: a second `cnot(1, 2)` undoes the first before the measurement. It passes both tests (your split between `00` and `11` will differ; what counts is that `01` and `10` stay at 0), but qubit 2 then always reads 0 and logs nothing, so deleting the gate is simpler. If the demo needs a log, record the measured bits. They are ordinary data and can be copied freely.\n\n### The README sentence\n\"On a noiseless simulator, qubits 0 and 1 agreed in 1,000 of 1,000 shots measured directly, and in 1,000 of 1,000 with an H on both first. A pair that is not entangled cannot average above 75% over those two tests.\"\n\nIt names the tests, the shots and the machine. It leans on the gates and measurements doing what they say, which is fair on a simulator. It is not a Bell (CHSH) test and does not claim to be.\n\n### The file\nType `H 0` and `CNOT 0 1` in the playground and download:\n\n```\nOPENQASM 3.0;\nqubit[2] q;\nh q[0];\ncnot q[0], q[1];\nbit[2] c;\nc = measure q;\n```\n\nBraket's local simulator accepts this file and returned 480 `00` and 520 `11`. The customer is on Braket, so `cnot` is the right name. For a tool outside Braket, say so: it may want the `stdgates.inc` line and `cx`.\n\n### Where answers go wrong\nThe common slip is to delete the gate and report only the first test. That test passed before the change too, so it proves nothing about the change."
  },
  "questions": [
    {
      "id": "apply-found-direct-evidence",
      "q": "A README says: \"In 1,000 shots we only ever saw `00` and `11`, so the two qubits are entangled.\" What do those counts show on their own?",
      "hint": "Could two qubits that are not entangled give these counts?",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "The qubits are entangled, because `01` and `10` never appear",
            "why": "A coin flip written on two slips of paper never gives `01` or `10` either, and nothing there is entangled."
          },
          {
            "text": "The qubits always agree, which a copied coin flip does too",
            "correct": true
          },
          {
            "text": "The qubits are independent, because `00` and `11` are equally likely",
            "why": "Independent qubits would give `01` and `10` about as often as `00` and `11`."
          },
          {
            "text": "Nothing yet, because 1,000 shots are too few to tell",
            "why": "1,000 shots with no disagreement settle that the qubits agree. More shots of the same test would not say why they agree."
          }
        ]
      },
      "a": "Agreement in one kind of measurement is what entangled pairs and copied coins have in common. A second test has to tell them apart.",
      "review": "01-foundations#entanglement"
    },
    {
      "id": "apply-found-second-test",
      "q": "With an `H` on both qubits just before measuring, 1,000 shots gave `00` 253 times, `01` 231, `10` 274 and `11` 242. In what fraction of the shots did the two qubits agree, and what would a Bell pair have given?",
      "hint": "Agreeing means both bits are the same, whichever value they have.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Fraction that agreed",
            "answer": 0.495,
            "tolerance": 0.0051
          },
          {
            "label": "Fraction for a Bell pair",
            "answer": 1,
            "tolerance": 0.0051
          }
        ],
        "misses": [
          {
            "values": [
              0.253,
              1
            ],
            "why": "That counts `00` only. `11` is agreement as well."
          },
          {
            "values": [
              0.495,
              0.5
            ],
            "why": "Half is what unrelated coins give. After an `H` on both qubits, a Bell pair still agrees in every shot."
          }
        ]
      },
      "a": "253 + 242 = 495 of 1,000, which is what two unrelated coins would do. (|00⟩ + |11⟩)/√2 is unchanged by an `H` on both qubits, so a Bell pair would have agreed every time.",
      "review": "01-foundations#entanglement"
    },
    {
      "id": "apply-found-which-gate",
      "q": "On a noiseless simulator, `h(0)`, `cnot(0, 1)`, `cnot(1, 2)` leaves qubits 0 and 1 agreeing in every shot measured directly, but in only half of them with an `H` on both first. Nobody ever reads qubit 2. Why does the second test fail?",
      "hint": "Write down the state after each gate, and ask what qubit 2 holds at the end.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "The last gate changes the value of qubit 1, so the pair stops agreeing",
            "why": "Qubit 1 is the control of that gate, so its value stays. Measured directly, the pair still agrees in every shot."
          },
          {
            "text": "The extra gate adds noise that the direct test is too coarse to see",
            "why": "The simulator has no noise, and the result is the same with perfect gates."
          },
          {
            "text": "Qubit 2 holds a record of the pair's value, so `01` and `10` no longer cancel",
            "correct": true
          },
          {
            "text": "Leaving qubit 2 unread throws away half of the shots",
            "why": "Every shot still gives a result for qubits 0 and 1. The counts add up to 1,000."
          }
        ]
      },
      "a": "After the last gate the state is (|000⟩ + |111⟩)/√2. The two branches now differ on qubit 2, so they no longer interfere, whether or not anyone reads it. Copying a bit is harmless; a `cnot` onto a fresh qubit ties that qubit into the state.",
      "review": "01-foundations#entanglement"
    },
    {
      "id": "apply-found-repairs",
      "q": "Which of these circuits leave qubits 0 and 1 agreeing in every shot in both tests, measured directly and with an `H` on both first?",
      "hint": "A pair passes when no other qubit is tied to it at the end. A gate on that other qubit alone does not untie it.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "`h(0)`, `cnot(0, 1)`",
            "correct": true
          },
          {
            "text": "`h(0)`, `cnot(0, 1)`, `cnot(1, 2)`, `h(2)`",
            "why": "The `h(2)` acts on qubit 2 alone, and nothing done to qubit 2 alone changes what qubits 0 and 1 show. They still fail the second test."
          },
          {
            "text": "`h(0)`, `cnot(0, 1)`, `cnot(1, 2)`, `cnot(1, 2)`",
            "correct": true
          },
          {
            "text": "`h(0)`, `cnot(0, 1)`, `cnot(0, 2)`",
            "why": "The copy is taken from qubit 0 instead of qubit 1, and it spoils the second test in the same way."
          },
          {
            "text": "`h(1)`, `cnot(1, 0)`",
            "correct": true
          },
          {
            "text": "`h(0)`, `h(1)`",
            "why": "These two are independent. Measured directly they agree only about half the time."
          }
        ]
      },
      "a": "`cnot(1, 2)` ties qubit 2 to the pair. Leaving it out keeps the pair intact, and so does applying it twice, because the second one undoes the first. Which qubit is the control makes no difference to a Bell pair.",
      "review": "01-foundations#entanglement"
    },
    {
      "id": "apply-found-readme",
      "q": "A pair of qubits agreed in every shot measured directly, but in only half of them with an `H` on both first. You repaired the circuit. On a noiseless simulator the pair now agrees in 1,000 of 1,000 shots in both tests. Which sentence belongs in the README?",
      "hint": "Look for the tests, the number of shots and the machine, and for a claim no larger than those support.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "\"Simulated without noise, the pair agreed in 1,000 of 1,000 shots, directly and with an `H` on both first. Unentangled pairs average at most 75% over the two.\"",
            "correct": true
          },
          {
            "text": "\"After the repair, the pair agreed in 1,000 of 1,000 shots measured directly on a noiseless simulator, which confirms that the repair works and the qubits are entangled.\"",
            "why": "The pair passed the direct test before the repair too, so that test says nothing about the repair."
          },
          {
            "text": "\"The pair passed a Bell test on a noiseless simulator in 1,000 of 1,000 shots, which rules out every classical explanation of the way the two qubits agree with each other.\"",
            "why": "A Bell (CHSH) test uses other measurement angles. Neither of these two tests is one."
          },
          {
            "text": "\"The pair agreed in 1,000 of 1,000 shots in both tests on a noiseless simulator, so the customer's hardware will prepare the same entangled pair.\"",
            "why": "A noiseless simulator says what the circuit does when every gate is perfect. It says nothing about a particular machine."
          }
        ]
      },
      "a": "The sentence names both tests, the shots and the machine, and gives the limit that makes the result mean something: a pair that is not entangled cannot average above 75% over the two.",
      "review": "01-foundations#entanglement"
    },
    {
      "id": "apply-found-file",
      "q": "A customer needs the Bell pair (|00⟩ + |11⟩)/√2, and its measurement, as an OpenQASM 3 file. The file starts `OPENQASM 3.0;` and `qubit[2] q;`. Which lines come next?",
      "hint": "The gates run from top to bottom, and the control is written first.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`cnot q[0], q[1]; h q[0]; bit[2] c; c = measure q;`",
            "why": "The `cnot` runs while both qubits are still 0, so it does nothing. Qubit 1 always reads 0."
          },
          {
            "text": "`h q[0]; h q[1]; bit[2] c; c = measure q;`",
            "why": "Nothing joins the two qubits, so all four outcomes appear."
          },
          {
            "text": "`h q[0]; cnot q[0], q[1]; cnot q[1], q[2]; bit[2] c; c = measure q;`",
            "why": "This adds a gate on `q[2]`, and the file declares only two qubits."
          },
          {
            "text": "`h q[0]; cnot q[0], q[1]; bit[2] c; c = measure q;`",
            "correct": true
          }
        ]
      },
      "a": "Braket accepts the gate name `cnot`. A tool outside Braket may want the line `include \"stdgates.inc\";` and the name `cx`.",
      "review": "01-foundations#the-circuit-model"
    }
  ]
}
```

## Where this goes next

You can now describe a qubit, drive it with gates, measure it honestly, and entangle a pair —
the full vocabulary of the circuit model. So far every circuit has run on a perfect simulator.
The next module, **`02-hardware`**, leaves the ideal world: real QPUs on Amazon Braket, the
noise that corrupts them, the managed simulators that stand in for them, and the cost of every
shot. The Bell pair you just built is exactly the circuit hardware engineers run first to ask a
real machine: *are you entangling at all?*

---

## References

### AWS Documentation
- [What is Amazon Braket?](https://docs.aws.amazon.com/braket/latest/developerguide/what-is-braket.html) — Service overview, capabilities, and pricing model
- [Building quantum tasks](https://docs.aws.amazon.com/braket/latest/developerguide/braket-build.html) — How to construct and submit circuits via the SDK
- [Getting started with Amazon Braket](https://docs.aws.amazon.com/braket/latest/developerguide/braket-get-started.html) — Setup walkthrough and first notebook creation
- [Amazon Braket SDK GitHub](https://github.com/aws/amazon-braket-sdk-python) — Source code, examples, and API reference
- [Amazon Braket examples repository](https://github.com/amazon-braket/amazon-braket-examples) — Official example notebooks

### Video Resources
- [Quantum Computing Fundamentals — AWS re:Invent 2023 (CMP301)](https://www.youtube.com/watch?v=8fmiOg2wTRs) — Dr. Simone Severini, 60 min, covers qubits through variational algorithms with Braket demos
- [Introduction to Quantum Computing — MIT OpenCourseWare](https://www.youtube.com/watch?v=lZ3bPUKo5zc) — Prof. Peter Shor, 80 min, rigorous mathematical foundations
- [Quantum Computing for Computer Scientists](https://www.youtube.com/watch?v=F_Riqjdh2oM) — Microsoft Research talk by Andrew Helwer, 65 min, excellent bridge from CS to quantum
- [Essence of Linear Algebra — 3Blue1Brown](https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab) — Visual linear algebra foundations (prerequisite review)
- [Amazon Braket Getting Started Tutorial](https://www.youtube.com/watch?v=LxCMPcE_bXU) — AWS Developer channel, 15 min, hands-on SDK walkthrough
- [Bloch Sphere Visualization Explained](https://www.youtube.com/watch?v=vUVkS1XZVCg) — Looking Glass Universe, 12 min, intuitive Bloch sphere explanation

### Papers & Further Reading
- [Nielsen & Chuang "Quantum Computation and Quantum Information"](https://www.cambridge.org/highereducation/books/quantum-computation-and-quantum-information/01E10196D0A682A6AEFFEA52D53BE9AE) — The definitive textbook, Chapters 1-4 cover this section's material
- [Qiskit Textbook: Single Systems](https://learning.quantum.ibm.com/course/basics-of-quantum-information/single-systems) — Interactive companion covering the same concepts with different notation
- [Amazon Braket Digital Learning Plan](https://skillbuilder.aws/learning-plan/EH35DWGU3R/amazon-braket--knowledge-badge-readiness-path-includes-labs) — AWS Skill Builder courses with labs and a digital badge
