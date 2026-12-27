# Quantum Hardware on Amazon Braket

You spent the last two modules building flawless circuits on an ideal simulator — perfect gates,
perfect measurements, infinite patience, no bill. Real quantum computers are none of those
things. They are **noisy**, **sparsely wired**, **slow**, and **metered**. This module is about
meeting that reality: what today's machines actually are, how their imperfections bite your
circuits, and how to choose (and pay for) the right one.

Everything here runs live in your browser — the noise, the routing, and the cost are all
simulated or computed locally. Nothing submits a task or spends a cent.

> **You'll come away able to** tell trapped-ion, superconducting, and neutral-atom machines
> apart, read a device's connectivity and fidelity, reason about noise, climb the simulator
> ladder, and estimate cost before you ever touch a QPU. **You'll want first:** `01-foundations`
> (circuits, gates, measurement). To run the notebooks on real hardware you'll also need AWS
> credentials (`make setup`) — but none of this page requires them.

Hardware runs are not currently available on the platform. Everything on this page — device
discovery, the noise model, the cost ladder, the estimator — runs free in your browser against
the simulator. To execute on a real QPU today you need your own AWS account, and Braket bills
that account directly: price the run first, then decide.

---

## Why there's no single "best" quantum computer

If one hardware approach were strictly better, there would only be one. Instead, every physical
implementation trades one virtue for another, and Amazon Braket hands you several of them behind
a single API so you can pick per problem. The axes that actually decide a circuit's fate:

- **Connectivity** — which qubits can directly interact. All-to-all means any pair entangles
  directly; a 2D lattice means distant qubits must be shuttled together first.
- **Gate fidelity** — how accurately each gate executes. Errors compound, so a long circuit on a
  98%-per-gate machine can be mostly noise by the end.
- **Coherence time** — how long a qubit holds its state before it decays. Your whole circuit must
  finish well inside it.
- **Clock speed** — how fast gates run (nanoseconds vs microseconds).
- **Qubit count** — how big a problem you can even express.

Hold these five in mind. Every device below is just a different point in this trade-off space —
and the next two sections show the two trade-offs that bite hardest.

## Noise — the defining reality of NISQ

We live in the **NISQ** era: Noisy Intermediate-Scale Quantum. "Noisy" is the operative word.
Real gates are slightly wrong, qubits slowly leak their state to the environment
(**decoherence**), and measurement itself can misread. The result: the clean probability peaks
your circuit *should* produce smear out toward random noise, more so the deeper the circuit.

Two canonical error models capture most of it. **Depolarizing** noise nudges a qubit toward the
maximally mixed state — a coin that forgets which way it was leaning. **Amplitude damping**
models energy loss — an excited $\ket{1}$ relaxing back toward $\ket{0}$, the way a real qubit
decays. **Fidelity** measures how close the noisy result stays to the ideal.

Watch it happen. Below is the Bell pair you built in foundations. At error rate 0 the two peaks
($\ket{00}$ and $\ket{11}$) are crisp and the fidelity is 100%. Push the slider, and watch the
distribution rot toward flat noise — then switch the channel from depolarizing to amplitude
damping and see how differently they corrupt:

```qnoise
qubits 2
H 0
CNOT 0 1
```

This is *the* reason quantum computing is hard, and why so much of the field is about error
mitigation and, eventually, error correction. Every circuit you run on real hardware is a race
against this decay.

```qcard
{"id":"hw-nisq-noise-1","prompt":"On a noisy machine each gate comes out right with probability 0.98, independently of the others. What is the chance that every gate comes out right in a circuit of 10 gates? And in a circuit of 50? Give each as a probability from 0 to 1, with two decimals.","check":{"type":"number","fields":[{"label":"10 gates","answer":0.8171,"tolerance":0.005},{"label":"50 gates","answer":0.3642,"tolerance":0.005}],"misses":[{"values":[0.8,0],"why":"You took off 2% for each gate. The chances multiply, 0.98 × 0.98 and so on, so the result keeps shrinking and never reaches zero."},{"values":[0.98,0.98],"why":"That is the chance for one gate. The circuit is clean only when all of its gates are."},{"values":[0.1829,0.6358],"why":"That is the chance that at least one gate fails. Subtract it from 1."}]},"answer":"0.98^10 ≈ 0.82 and 0.98^50 ≈ 0.36. The deeper circuit runs clean only about one time in three, and errors in the other runs spread counts over the wrong outcomes. That is how the ideal peaks flatten into noise as a circuit gets deeper. Decoherence and readout error push the same way."}
```

Decay needs a yardstick, and the Bell pair above is the classic one: its two-qubit correlation
has an exact ideal value, and how far a device falls short of it is one of the simplest
witnesses of lost fidelity. Compute the number the hardware is chasing:

```qexpect
{
  "id": "hw-readout-zz-1",
  "prompt": "An ideal device runs the Bell circuit (H 0, CNOT 0 1) many times and averages the product of the two ±1 readings. What is the ideal correlation ⟨Z₀Z₁⟩ it reports?",
  "program": "H 0\nCNOT 0 1",
  "observable": "Z 0 Z 1",
  "qubits": 2,
  "hint": "Every ideal shot reads 00 or 11 — never a disagreement. The product of the two ±1 readings is (+1)(+1) or (−1)(−1), which is +1 either way, so the shot average is exactly +1. Noise is what drags a real device's number below that ceiling."
}
```

## Connectivity — the wiring constraint

The second tax is geometric. A two-qubit gate needs the two qubits to be physically adjacent. If
your hardware only wires up nearest neighbors and your algorithm wants qubit 0 to talk to qubit
8, the compiler must first **SWAP** the states along a chain of intermediate qubits to bring them
together — and every SWAP is three more two-qubit gates, adding depth and, per the section above,
more noise.

Pick the two endpoints from the Qubit A / Qubit B dropdowns below on a 3×3 grid (IQM-style
nearest-neighbor lattice) and watch the SWAP chain the router has to insert. Then imagine the
same gate on a trapped-ion machine, where every qubit is already connected to every other:
**zero** SWAPs.

```qcard
{"id":"hw-swap-tax-1","prompt":"Five qubits sit in a line, 0–1–2–3–4, and each is wired only to its neighbors. You want one `CNOT` between qubit 0 and qubit 4. The router uses `SWAP`s to make the two states adjacent and moves nothing back. What is the smallest number of `SWAP`s, and how many extra two-qubit gates is that?","check":{"type":"number","fields":[{"label":"SWAPs","answer":3,"tolerance":0},{"label":"Extra two-qubit gates","answer":9,"tolerance":0}],"misses":[{"values":[4,12],"why":"There are four links between qubits 0 and 4, but the two states only have to end up next to each other. The last link is where the `CNOT` runs."},{"values":[3,3],"why":"Three `SWAP`s is right. Each `SWAP` is built from three two-qubit gates."},{"values":[3,10],"why":"You counted the `CNOT` you asked for. The extra gates are the ones the `SWAP`s add."}]},"answer":"Three `SWAP`s carry the state of qubit 0 to qubit 3, next to qubit 4. Each `SWAP` is three two-qubit gates, so the router adds nine, with the depth and noise that come with them. On an all-to-all machine it adds none."}
```

```qtopo
{"topology": "grid", "qubits": 9, "gate": [0, 8]}
```

Connectivity is why an algorithm that looks shallow on paper can balloon in depth on real
hardware — and why all-to-all machines are prized for densely connected problems.

Routing has one more sharp edge: a CNOT is not symmetric. Control and target are distinct
roles, and a gate wired backwards runs without complaint — it just computes the wrong thing.
Here is that failure on a chain like the one above; fix the wiring to match the intent:

```qdebug
{
  "id": "hw-debug-chain-cnot-1",
  "prompt": "On a nearest-neighbor chain 0–1–2, this circuit was meant to entangle the far ends through the middle qubit and produce the GHZ state (|000⟩ + |111⟩)/√2. Instead qubit 2 never budges — shots show only 000 and 110. One CNOT is wired against the intent. Fix it.",
  "qubits": 3,
  "broken": { "program": "H 0\nCNOT 0 1\nCNOT 2 1" },
  "target": { "program": "H 0\nCNOT 0 1\nCNOT 1 2" },
  "allowedGates": ["H", "CNOT"],
  "hint": "Read each CNOT as control first, target second. The last gate uses qubit 2 — still |0⟩ — as its control, so it never fires. The entanglement has to hop down the chain 0 → 1 → 2: the middle qubit must control the far one."
}
```

## The three hardware families

With those two trade-offs in hand, the devices on Braket sort into three physical families, each
sitting at a different point in the space.

**IonQ — trapped ions.** Individual charged atoms held in electromagnetic fields; qubits encoded
in their energy levels, gates driven by laser pulses. Braket carries two 36-qubit *Forte*
machines: **Forte Enterprise 1** (Basel), which is online, and **Forte 1** (Maryland), which is
offline for maintenance as this is written. Their predecessor *Aria* (25 qubits) is retired for
good. Native gates on Forte are GPi, GPi2, and the ZZ entangler. (Aria's entangler was the
Mølmer–Sørensen, MS, gate; the two differ only by single-qubit rotations.) Their superpower is
**all-to-all connectivity** (no SWAP tax) and high fidelity (single-qubit above 99.5%,
two-qubit above 97%) with coherence measured in *seconds*. The cost: slow, microsecond-scale
gates, and fewer qubits. Best for circuits where connectivity and fidelity matter more than raw
speed.

A second trapped-ion vendor sits in the same family: **AQT** (Innsbruck) runs *IBEX Q1*, 12
qubits, native PRx, XX and RZ, fully connected. Twelve qubits is small, but it is the same
physics and the same wiring story, and a 12-qubit machine you can actually get onto is worth
more than a 36-qubit one in a maintenance window.

**IQM — superconducting.** Tiny transmon circuits cooled to ~15 millikelvin, driven by microwave
pulses. *Garnet* (20 qubits, square lattice, Espoo) and its larger sibling *Emerald* (54 qubits,
Munich) are both on Braket with native gates CZ and PRx. Gates run in *nanoseconds* — orders of
magnitude faster — and the fabrication leverages decades of semiconductor manufacturing. The
cost: **nearest-neighbor connectivity** (the SWAP tax above) and ~100-microsecond coherence.
Best for circuits with local structure where speed wins.

**Rigetti** builds on the same physics and is back on Braket with *Cepheus-1-108Q* (California),
native RX, RZ and CZ on a lattice — the largest gate-model machine in the fleet. Bigger lattice,
bigger SWAP tax: routing cost grows with the distance between the qubits your circuit wants to
entangle, so a hundred-qubit lattice does not make a dense-graph problem cheap. It makes a
*locally structured* problem bigger.

**QuEra — neutral atoms (analog).** Arrays of rubidium atoms held in optical tweezers. *Aquila*
(256 atoms) is fundamentally different: it does **not** run gate circuits. Instead you place the
atoms in a geometry, drive them with time-dependent fields (Rabi frequency, detuning), and let
the system evolve under the Rydberg Hamiltonian — **analog** quantum computation. Its superpower
is scale (256 qubits) and a natural fit for problems with geometric structure, like Maximum
Independent Set. The cost: it's not a general gate-model machine.

The interactive table makes the trade-offs concrete — sort by qubit count, or filter to one
technology. Note that Aquila is the lone non-gate-model row:

```qdevices
```

One way to feel the difference: an entangling chain that hops qubit to qubit. On Garnet's
lattice every link below needs adjacent qubits; on Forte the same gates land anywhere for free.
Either way, the machine is graded against the same ideal output — name it:

```qpredict
{
  "id": "hw-predict-ghz-1",
  "prompt": "A four-qubit entangling chain — H 0, then CNOT 0 1, CNOT 1 2, CNOT 2 3 — runs on an ideal machine. Which basis states appear with nonzero probability? (These are the peaks a noisy device only approximates.)",
  "program": "H 0\nCNOT 0 1\nCNOT 1 2\nCNOT 2 3",
  "mode": "nonzero-states",
  "hint": "Each CNOT passes the leading qubit's value one link down the chain, so all four bits always agree. Only the two unanimous states carry probability — the other fourteen are exactly zero, and any counts you see there on real hardware are pure error."
}
```

### The fleet changes under you

Every specification above is a snapshot. Machines come online, drop offline for recalibration,
and get retired outright; the fleet you get is whatever Braket exposes to your account and
region on the day you ask. Here is that snapshot as of 2026-09-04:

| Device | Vendor | Family | Qubits | Wiring | Region | Status |
| --- | --- | --- | ---: | --- | --- | --- |
| Forte Enterprise 1 | IonQ | Trapped ion | 36 | all-to-all | `us-east-1` | ONLINE |
| Forte 1 | IonQ | Trapped ion | 36 | all-to-all | `us-east-1` | OFFLINE |
| IBEX Q1 | AQT | Trapped ion | 12 | all-to-all | `eu-north-1` | ONLINE |
| Garnet | IQM | Superconducting | 20 | lattice | `eu-north-1` | ONLINE |
| Emerald | IQM | Superconducting | 54 | lattice | `eu-north-1` | ONLINE |
| Cepheus-1-108Q | Rigetti | Superconducting | 107 | lattice | `us-west-1` | ONLINE |
| Aquila | QuEra | Neutral atom (analog) | 256 | geometric | `us-east-1` | ONLINE |
| SV1 | AWS | Simulator (state vector) | 34 | — | four regions | ONLINE |
| DM1 | AWS | Simulator (density matrix) | 17 | — | four regions | ONLINE |
| TN1 | AWS | Simulator (tensor network) | 50 | — | — | **RETIRED** |

Three rows in that table carry the whole lesson.

**`OFFLINE` is temporary; `RETIRED` is permanent.** Forte 1 is offline — a maintenance or
recalibration window, and it will come back. TN1 and IonQ's Aria are retired: their ARNs still
parse, the machines are gone, and a task submitted to either simply fails. Nothing in the ARN
string tells you which case you are in. Only `status` does, and only at the moment you ask.

**The name is not the spec.** Rigetti's *Cepheus-1-108Q* reports `qubitCount = 107`. Read the
number off the device, not off the label.

**So resolve devices; do not retype them.** Every table in this GUIDE — including the one above
— is teaching material with a date on it. Working code should ask the service:
`AwsDevice.get_devices()` returns the live fleet with each machine's `status`, and
`python 02-hardware/scripts/device_status.py` prints exactly that. Inside this repo, device
identity lives in one file, `lib/hardware/devices.py`, so there is one place to fix when a
machine is retired instead of a dozen hardcoded copies to hunt down. TN1's retirement is the
reason that rule exists rather than a style preference: it was a rung of the simulator ladder
below, taught in a notebook, quoted in three files, and none of them found out from the ARN.

## The simulator ladder — your defense

Given all of the above, you almost never start on a QPU. You climb a ladder of classical
simulators, each a defense against wasting time and money on real hardware:

- **Local simulator** (free, instant) — runs on your laptop, exact state-vector up to ~25 qubits
  (each qubit doubles memory: $2^n$ amplitudes). Your default for development and debugging.
- **SV1** (state vector, up to 34 qubits, $0.075/min, 3-second minimum per task) — exact, managed, for validating algorithms
  at a scale your laptop can't hold.
- **DM1** (density matrix, up to 17 qubits, $0.075/min) — the only *managed* simulator that models **noise**. A state vector describes one definite quantum state; a density matrix can also describe a probabilistic blend of them, called a **mixed state**, which is what noise produces. Locally, the real SDK's `LocalSimulator("braket_dm")` runs the same noise channels for free on about a dozen qubits; it is not part of the browser kernel, which is why the notebooks model noise in NumPy.
  This is where you study the decay you saw above before paying a real machine to show it to you.
- **TN1** (tensor network, up to ~50 qubits, $0.275/min) — **RETIRED by AWS; you can no longer
  submit to it.** It stays in this ladder because its reasoning is the most transferable part:
  a tensor-network simulator's cost tracks how *entangled* a circuit is, not how many qubits it
  has, which is why "how big is my circuit" is the wrong question about classical simulability.
  Practically, though, the managed ladder now stops at SV1's 34 qubits. Above that you are on
  your own tensor-network software or on hardware.

```qcard
{"id":"hw-dm1-noise-sim-1","prompt":"You want to see how amplitude damping lowers the fidelity of a 10-qubit circuit, using a managed Braket simulator. Which one do you submit to, and why?","check":{"type":"choice","options":[{"text":"DM1, because a density matrix can hold the mixed states that noise makes","correct":true},{"text":"SV1, because a state vector keeps all of the amplitudes and so records every error","why":"A state vector describes one definite state. Noise leaves a probabilistic blend of states, and SV1 has no way to hold one."},{"text":"SV1, because it takes 34 qubits while DM1 stops at 17","why":"Ten qubits fit on either one. What decides here is that SV1 is noiseless, so it cannot apply the damping."},{"text":"TN1, because its cost follows entanglement and damping reduces entanglement","why":"TN1 is retired, so a task sent to it fails. The managed simulator that models noise is DM1."}]},"answer":"DM1 is the density-matrix simulator. A density matrix can describe a probabilistic blend of states, called a mixed state, so DM1 can apply noise channels such as depolarizing and amplitude damping, up to 17 qubits. SV1 is an exact, noiseless state-vector simulator."}
```

The ladder only works if you know the clean answer before noise ever touches it — that is what
the local rung hands you for free. Prove it on a lopsided circuit: predict the ideal histogram
that DM1 would then show you decaying:

```qpredict
{
  "id": "hw-predict-biased-1",
  "prompt": "Run ideally, this circuit produces a lopsided histogram; a noisy QPU only approximates it. Which single outcome sits on top?",
  "program": "X 0\nRY 1 1.0472",
  "mode": "top-outcome",
  "hint": "X pins qubit 0 — the leftmost bit — to 1. RY(π/3) tilts qubit 1 only partway: it stays |0⟩ with probability cos²(π/6) = 3/4. So three shots in four read 10. Noise flattens that peak toward the others, but it does not move it."
}
```

The Bell pair you debug locally costs nothing and returns instantly:

```qsim
qubits 2
H 0
CNOT 0 1
```

The discipline, in order: **develop on Local → validate at scale on SV1 → study noise on DM1 →
run on a QPU only when the algorithm is proven.** Skipping rungs is how you burn a budget.

## Cost — the discipline

That last rung is metered, and the model has two shapes. QPUs charge **per task** (a flat fee each
time you submit a circuit, $0.30) plus **per shot** (each repetition; e.g. $0.08 on IonQ). Managed
simulators charge **per minute** of compute, with a minimum of 3 seconds per task. The local
simulator is free.

The minimum decides the bill for small circuits. A Bell pair that takes SV1 4 milliseconds is billed
as 3 seconds, which is \$0.00375. That is small once, and a training loop that submits thousands of
tiny tasks pays it every time, so price those by counting tasks.

```qcard
{"id":"hw-cost-model-1","prompt":"IonQ charges $0.30 per task and $0.08 per shot. SV1 charges $0.075 per minute, with a 3-second minimum per task. You send one 100-shot task to IonQ. You send the same 100-shot task to SV1, where it computes for 2 minutes. What is each bill, in dollars?","check":{"type":"number","fields":[{"label":"IonQ","answer":8.3,"tolerance":0.005},{"label":"SV1","answer":0.15,"tolerance":0.001}],"misses":[{"values":[8,0.15],"why":"You left out the flat fee. A QPU charges for the task as well as for its shots."},{"values":[8.3,0.45],"why":"SV1 has no task fee. It bills only the minutes it computes."},{"values":[30.08,0.15],"why":"You swapped the two IonQ rates. The larger one is paid once for the task and the smaller one for each shot."}]},"answer":"IonQ costs 0.30 + 100 × 0.08 = 8.30 dollars, a flat fee for the task plus a charge for each shot. SV1 costs 2 × 0.075 = 0.15 dollars, because managed simulators bill compute time. The shot count is not on the SV1 bill, and the 3-second minimum matters only for shorter tasks."}
```

The arithmetic matters: 1,000 shots on IonQ (Forte) is \$0.30 + 1,000 × \$0.08 = \$80.30 — per
task. Submit a 100-point parameter sweep and that's over eight thousand dollars. Estimate before you
run:

```qcost
```

This is exactly why the workflow above exists, and why the project's rule is *local simulator
first, QPU only when validated, always with a cost estimate.*

Now do the discipline itself: price a run in your head and commit before the breakdown is
revealed. Remember what the shots are for — each one is a sample, and the statistical error of
your histogram shrinks like $1/\sqrt{N}$ (the shot-noise story from Foundations) — so every
extra digit of precision is bought with real dollars:

```qcostestimate
{
  "id": "hw-cost-estimate-1",
  "prompt": "You submit one task of 2,000 shots to IonQ. What does it cost?",
  "provider": "IonQ",
  "shots": 2000,
  "tasks": 1,
  "hint": "Two meters run at once: a flat {perTask} the moment you submit the task, plus {perShot} for each of the {shots} shots inside it."
}
```

Keep straight what those shots are buying: not certainty, an average. Each shot returns ±1,
and the shot mean converges to the expectation value the device is estimating. For the
simplest superposition, work out where that average lands:

```qexpect
{
  "id": "hw-readout-plus-1",
  "prompt": "A 1,000-shot run of the one-gate circuit H 0 averages the ±1 readings of Z₀. What ideal value ⟨Z₀⟩ is that shot average converging to?",
  "program": "H 0",
  "observable": "Z 0",
  "hint": "H|0⟩ gives 0 and 1 with equal probability, so the +1 and −1 readings cancel in the long run: the expectation is 0, even though no single shot ever reads 0. Your finite-shot average just scatters around it, shrinking like 1/√N — that scatter is what more shots (and more dollars) buy down."
}
```

Now change providers. The task fee is universal, but the shot meter is not — and assuming
every QPU bills like IonQ is how estimates go wrong:

```qcostestimate
{
  "id": "hw-cost-iqm-1",
  "prompt": "You submit one task of 1,000 shots to IQM Garnet. What does it cost?",
  "provider": "IQM",
  "shots": 1000,
  "tasks": 1,
  "hint": "The per-shot rate is provider-specific: IQM charges {perShot} per shot, roughly 1/55 of IonQ's Forte rate. One flat {perTask} for the task, plus {shots} × {perShot}."
}
```

And the parameter sweep from above — the way budgets actually burn. Submitted one by one, every
point in a sweep is its own task, and the flat fee rides along every single time:

```qcostestimate
{
  "id": "hw-cost-ionq-sweep-1",
  "prompt": "A 20-point parameter sweep on IonQ: 20 separate tasks of 100 shots each. What does the whole sweep cost?",
  "provider": "IonQ",
  "shots": 100,
  "tasks": 20,
  "hint": "The flat {perTask} is charged per task, not per experiment — twenty submissions pay it twenty times. Each point costs {perTask} + {shots} × {perShot}; the sweep is twenty of those."
}
```

## Choosing a device

Putting it together, a quick decision flow:

1. **Developing or debugging?** Local simulator. Always.
2. **Validating a gate circuit at scale, noiselessly?** SV1.
3. **Studying how noise affects results?** DM1.
4. **Large but lightly entangled circuit?** There is no managed rung for this any more — TN1
   is retired. Run it on your own tensor-network simulator, or move to hardware.
5. **Ready for real hardware, densely connected problem (e.g. dense-graph QAOA)?** IonQ —
   all-to-all connectivity, high fidelity.
6. **Real hardware, local structure, speed matters?** IQM.
7. **Optimization or simulation with geometric structure (e.g. Maximum Independent Set)?** QuEra
   Aquila (analog).

From step 5 on there is a second number to work out: how many shots the device will need. Suppose
noise shrinks every average you measure by a factor $F$, so that a true 0.8 comes back as
$0.8 \times F$. A rough estimate multiplies the survival of each part: the two-qubit fidelity to the
power of the two-qubit gates you run, counting three for every `SWAP` the router adds, times the
**readout fidelity**, the chance that one qubit is read correctly, to the power of the qubits you
read. To correct a measured average you divide it by $F$. That divides its error bar by $F$ too.

So the shots go up by a factor of $1/F^2$. Take 20 two-qubit gates at 98% and 6 qubits read at 98.5%:
$F = 0.98^{20} \times 0.985^{6} \approx 0.61$. An average of ±1 readings has a standard error of at
most $1/\sqrt{N}$, so 0.05 takes 400 shots on a perfect machine. Here it takes about 1,080. At
$F = 0.5$ it would be four times the 400, and at $F = 0.25$ sixteen times.

The readout factor in that estimate is the chance that no bit is misread, and for one common kind of
quantity it is too optimistic. A **parity** multiplies the ±1 values of several qubits together, so one
misread bit flips its sign: a wrong reading counts against you, where the estimate only lets it fade
to zero. Each qubit in the product then keeps $2f - 1$ of the signal, for a readout fidelity $f$, and
not $f$. If the 6 qubits above feed one parity, the factor is $0.97^{6}$ in place of $0.985^{6}$. $F$
drops from 0.61 to 0.56, and the 1,080 shots become about 1,290. Count only the qubits that enter the
product. So before you trust an $F$, ask what the quantity is made of.

Work in that order: fidelity, then shots, then cost. The cheapest shot is not always the cheapest
answer. Hold the shot count against the most one task may take, which is 2,000 on AQT, 5,000 on
IonQ, 20,000 on IQM and 50,000 on Rigetti. And keep in mind what shots buy: they shrink the scatter,
and they do nothing about an $F$ you guessed wrong.

Steps 5–7 all end at a metered machine, so close the loop with two more pricing calls you can
make cold. First IQM — where *how you batch the shots* changes the bill:

```qcostestimate
{
  "id": "hw-cost-iqm-batch-1",
  "prompt": "You split an IQM run into 5 tasks of 2,000 shots each. What do the 5 tasks cost in total?",
  "provider": "IQM",
  "shots": 2000,
  "tasks": 5,
  "hint": "Only the flat {perTask} cares how you split the run — five tasks pay it five times, while the shot meter ({shots} × {perShot} per task) tracks total shots. The same 10,000 shots in a single task would save four task fees: $1.20."
}
```

And QuEra — analog, no gate circuits, but the meter neither knows nor cares:

```qcostestimate
{
  "id": "hw-cost-quera-1",
  "prompt": "One task of 400 shots on QuEra Aquila (an analog run). What does it cost?",
  "provider": "QuEra",
  "shots": 400,
  "tasks": 1,
  "hint": "Analog is a different computing model, not a different billing model: Aquila meters exactly like the gate QPUs — one flat {perTask} at submission, plus {perShot} for each of the {shots} shots."
}
```

Check yourself. Pick or type an answer. The site marks it, says why, and brings the question back for
review, sooner if you missed it.

```quiz
{
  "questions": [
    {
      "id": "hard-device-topology-dense-qaoa",
      "q": "You have a 20-qubit gate circuit for a dense graph, so every pair of qubits must interact. Which machine runs it with the fewest two-qubit gates, and why?",
      "hint": "Some of these machines have to add gates that your circuit never asked for. When does that happen, and to which pairs?",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "IonQ Forte, because every pair is linked and no `SWAP` is needed",
            "correct": true
          },
          {
            "text": "IQM Garnet, because nanosecond gates get through the `SWAP` chains quickly",
            "why": "Fast gates shorten the run, but the `SWAP`s are still there. Each one adds three two-qubit gates and their errors."
          },
          {
            "text": "Rigetti Cepheus, because 107 qubits leave room to route around busy ones",
            "why": "Spare qubits on a lattice do not link distant pairs. The circuit still needs `SWAP`s for every pair that is not adjacent."
          },
          {
            "text": "QuEra Aquila, because 256 atoms can be placed so that every pair is close",
            "why": "Aquila is an analog machine. It evolves atoms under a Hamiltonian and does not run gate circuits at all."
          }
        ]
      },
      "a": "Trapped-ion machines such as IonQ Forte have all-to-all connectivity, so any pair interacts directly and the router adds nothing. On a lattice such as Garnet or Cepheus most pairs in a dense graph are not adjacent, and each distant pair costs a chain of `SWAP`s at three two-qubit gates apiece.",
      "review": "02-hardware#the-three-hardware-families"
    },
    {
      "id": "hard-local-sim-first",
      "q": "You are debugging a 6-qubit circuit and expect to run it 25 times before it is right, each time as one task of 200 shots. IonQ charges $0.30 per task and $0.08 per shot. What do the 25 runs cost in dollars on IonQ? And on the local simulator?",
      "hint": "Price a single run first. The flat fee comes back with every task. Then recall which rung of the ladder has no meter.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "IonQ",
            "answer": 407.5,
            "tolerance": 0.5
          },
          {
            "label": "Local simulator",
            "answer": 0,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              400.3,
              0
            ],
            "why": "You paid the flat fee once at most. Each of the 25 runs is its own task, so the fee is charged 25 times."
          },
          {
            "values": [
              16.3,
              0
            ],
            "why": "That is one run. You plan to make 25 of them."
          }
        ]
      },
      "a": "One run costs 0.30 + 200 × 0.08 = 16.30 dollars, so 25 runs cost 407.50. The local simulator is free and instant, so it is where you find the bugs. Move up to a managed simulator or a QPU once the circuit is right.",
      "review": "02-hardware#the-simulator-ladder-your-defense"
    },
    {
      "id": "hard-dm1-vs-sv1",
      "q": "Which of these jobs can you give to DM1 but not to SV1? Select every one that applies.",
      "hint": "Check two things for each job. Does it need a noise channel, and does it fit within DM1's qubit limit?",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Apply a 1% depolarizing channel after every gate of a 12-qubit circuit",
            "correct": true
          },
          {
            "text": "Apply an amplitude damping channel to one qubit of a 5-qubit circuit",
            "correct": true
          },
          {
            "text": "Apply a 1% depolarizing channel after every gate of a 25-qubit circuit",
            "why": "DM1 has the channel but stops at 17 qubits, so this job fits on neither simulator."
          },
          {
            "text": "Run a 30-qubit circuit with no noise and check its answer",
            "why": "Without noise this is a job for SV1, which goes up to 34 qubits. It is too large for DM1."
          },
          {
            "text": "Take 1,000 shots of a noiseless 10-qubit circuit and look at the scatter",
            "why": "Shot scatter comes from sampling, and both simulators can sample. It is not device noise."
          }
        ]
      },
      "a": "DM1 works with a density matrix, so it can apply noise channels such as depolarizing and amplitude damping, up to 17 qubits. SV1 works with a state vector. It is exact and noiseless, and it goes up to 34 qubits. Both can return shots, which scatter even with no noise.",
      "review": "02-hardware#the-simulator-ladder-your-defense"
    },
    {
      "id": "hard-swap-routing-cnot",
      "q": "A 4×4 square lattice links each qubit only to its neighbors along rows and columns. You want one `CNOT` between two opposite corners. The router brings the two states next to each other with as few `SWAP`s as it can and moves nothing back. How many `SWAP`s is that, how many extra two-qubit gates, and how many extra on an all-to-all machine?",
      "hint": "Count the links on the shortest path between the corners. The two states have to end up at the two ends of one link.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "SWAPs, lattice",
            "answer": 5,
            "tolerance": 0
          },
          {
            "label": "Extra gates, lattice",
            "answer": 15,
            "tolerance": 0
          },
          {
            "label": "Extra gates, all-to-all",
            "answer": 0,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              6,
              18,
              0
            ],
            "why": "The path has six links, but the `CNOT` itself runs on the last one. The `SWAP`s only have to cover the other five."
          },
          {
            "values": [
              5,
              5,
              0
            ],
            "why": "Five `SWAP`s is right. Each one is built from three two-qubit gates."
          },
          {
            "values": [
              2,
              6,
              0
            ],
            "why": "That is a path along the diagonal, and this lattice has no diagonal links. Go along rows and columns."
          }
        ]
      },
      "a": "The shortest path has six links, three across and three down. Five `SWAP`s leave the two states on neighboring qubits, and at three two-qubit gates each they add 15 gates to a single `CNOT`, with more depth and more error. On an all-to-all machine the two qubits are already connected, so nothing is added.",
      "review": "02-hardware#connectivity-the-wiring-constraint"
    }
  ]
}
```

---

## Mixed practice

Every exercise so far sat under the heading that named its tool. These four do not. Each one needs an idea from this section and one from an earlier section, and the first job is to work out which. Pick your answer and the site marks it and says why. Each question joins your review queue, and one you miss comes back sooner.

```quiz
{
  "questions": [
    {
      "id": "mix-hard-bell-wrong-outcomes",
      "q": "You run `H 0`, `CNOT 0 1` for 1,000 shots. A QPU returns `00`: 486, `11`: 473, `01`: 22, `10`: 19. The local simulator, with the same code, returns `00`: 508, `11`: 492. Where do the 41 odd counts come from?",
      "hint": "Recall from Foundations which outcomes an ideal Bell pair can produce. Then ask what the free run rules out.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "From gate and readout error on the device, since the circuit is right",
            "correct": true
          },
          {
            "text": "From shot noise, since 1,000 shots leave a scatter of a few percent",
            "why": "Shot noise moves counts between outcomes that can happen. An ideal Bell pair gives `01` and `10` with probability zero, so no number of shots produces them."
          },
          {
            "text": "From a `CNOT` with its control and target the wrong way round",
            "why": "The simulator ran the same code and got only `00` and `11`. A reversed `CNOT` would give `00` and `10`, about half each, and the simulator would show it."
          },
          {
            "text": "From the ideal state, since `H` leaves a little weight on `01` and `10`",
            "why": "The ideal state is `(|00⟩ + |11⟩)/√2`, with no weight on `01` or `10`. The simulator's counts agree."
          }
        ]
      },
      "a": "An ideal Bell pair returns only `00` and `11`. The local simulator confirms that the code does this, for free, so the circuit is right. What is left is the hardware, where imperfect gates and misread qubits put about 4% of the shots on `01` and `10`.",
      "review": "02-hardware#noise-the-defining-reality-of-nisq"
    },
    {
      "id": "mix-hard-more-shots-or-not",
      "q": "An ideal 3-qubit GHZ state gives `000` half the time. On a QPU the fraction of `000` is 0.45 after 100 shots, 0.437 after 1,000 and 0.441 after 10,000. Which changes can bring the fraction closer to 0.50? Select every one that applies.",
      "hint": "Two things blur a histogram. One shrinks as the shot count grows and the other is the same in every shot. Which one is left at 10,000 shots?",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "A shorter circuit for the same state, with fewer two-qubit gates",
            "correct": true
          },
          {
            "text": "Qubits with higher gate and readout fidelity",
            "correct": true
          },
          {
            "text": "100,000 shots in place of 10,000, for a more precise average",
            "why": "The scatter is already about 0.005 at 10,000 shots. More shots settle more firmly on 0.44, because the device draws every shot from a shifted distribution."
          },
          {
            "text": "The same 10,000 shots split into 20 separate tasks",
            "why": "Splitting the run changes the bill, which now has 20 task fees. Every shot still goes through the same noisy gates."
          }
        ]
      },
      "a": "Shot noise falls like 1/√N, and by 10,000 shots it is about 0.005, far less than the gap of 0.06. The gap comes from gate and readout error, which shift the distribution that every shot is drawn from, so more shots converge on the wrong value. Fewer gates or better qubits reduce the error itself.",
      "review": "02-hardware#noise-the-defining-reality-of-nisq"
    },
    {
      "id": "mix-hard-ghz-chain-or-fan",
      "q": "You need a 5-qubit GHZ state on a device wired in a line, 0–1–2–3–4. After `H` on qubit 0 you can use a fan, with a `CNOT` from qubit 0 to each of the others, or a chain, 0→1, 1→2, 2→3, 3→4. Which costs fewer two-qubit gates on the device, and why?",
      "hint": "Mark which `CNOT`s act on neighbors. Then follow the value of qubit 1, in each branch of the superposition, once the first `CNOT` has run.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "The chain, because every `CNOT` in it joins two neighbors",
            "correct": true
          },
          {
            "text": "The chain, because its circuit starts with fewer `CNOT`s than the fan does",
            "why": "Count them before routing. Each circuit has four. The gap opens afterwards, when the fan needs `SWAP`s and the chain needs none."
          },
          {
            "text": "The fan, because four `CNOT`s with the same control can all run in one step",
            "why": "Gates that share a qubit cannot run at the same step, and qubits 2, 3 and 4 are not next to qubit 0. The router has to add `SWAP`s."
          },
          {
            "text": "Neither, because both have four `CNOT`s and routing treats them the same way",
            "why": "The four in the chain all join neighbors, so nothing is added. Three of the four in the fan need `SWAP`s, at three two-qubit gates each."
          }
        ]
      },
      "a": "Every `CNOT` in the chain acts on neighbors, so the router adds nothing. The fan needs `SWAP`s to reach qubits 2, 3 and 4. Both make the same GHZ state: after the first `CNOT`, qubit 1 has the same value as qubit 0 in each branch, so it works just as well as the control for the next link.",
      "review": "02-hardware#connectivity-the-wiring-constraint"
    },
    {
      "id": "mix-hard-hh-cancels",
      "q": "A compiler may delete two neighboring gates only when, together, they leave every state unchanged. Which of these pairs can it delete before the circuit reaches the device? Select every one that applies.",
      "hint": "Foundations describes these gates as turns, swaps and conditional flips. For each pair, ask whether the second gate undoes the first.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "`H 0`, then `H 0`",
            "correct": true
          },
          {
            "text": "`S 0`, then `S 0`",
            "why": "`S` is a quarter-turn around Z. Two of them make a half-turn, which is the `Z` gate, so the relative phase changes."
          },
          {
            "text": "`CNOT 0 1`, then `CNOT 0 1`",
            "correct": true
          },
          {
            "text": "`CNOT 0 1`, then `CNOT 1 0`",
            "why": "The second gate uses the other qubit as its control, so it does not undo the first. Start from `|10⟩` and you end at `|01⟩`."
          }
        ]
      },
      "a": "`H` swaps the Z and X axes, so a second `H` swaps them back. A second `CNOT` with the same control and target flips the target back. Deleting either pair leaves the state as it was, and on hardware that is a gain: every gate adds some error and takes time in which the qubits decohere, so fewer gates give a more faithful result.",
      "review": "01-foundations#the-named-gates-and-what-phase-does"
    }
  ]
}
```

---

## Hands-On Exercises

1. **`notebooks/01-device-discovery.ipynb`** — See how `AwsDevice.get_devices()` lists all available hardware (shown, guarded behind a flag). Read a device-properties schema offline: qubit count, native gates, connectivity, status, queue depth. Run a Bell pair on the local simulator.

2. **`notebooks/02-ionq-exploration.ipynb`** — Build IonQ's native gates (GPi, GPi2 and the trapped-ion entangler) as NumPy matrices and verify their properties. Compile a Hadamard into them exactly. See what all-to-all connectivity saves.

3. **`notebooks/03-iqm-exploration.ipynb`** — Route a CNOT across a nearest-neighbor chain by inserting SWAP gates. Prove the routed circuit prepares the same state. Compare two-qubit gate count and depth before/after routing.

4. **`notebooks/04-quera-analog.ipynb`** — Define atom arrangements with `AnalogHamiltonianSimulation`. Set driving fields (Rabi frequency, detuning). Inspect the program locally, check its Maximum Independent Set with a classical solve, and run it for free on the SDK's local analog simulator (`LocalSimulator("braket_ahs")`) to compare its shots with that answer. This notebook needs the real Braket SDK on your own machine; it does not run in the browser. The Aquila submission is shown, guarded, with a cost note.

5. **`notebooks/05-simulator-comparison.ipynb`** — Run a circuit on the local simulator, then compare the ladder's rungs (SV1, DM1 and the retired TN1) on qubit limit, noise and cost. Read the code that would submit to SV1 and DM1 (shown, not run) and model DM1's noise in NumPy. Understand when each is appropriate — and what a retirement removes.

6. **`notebooks/06-noise-and-errors.ipynb`** — Apply noise channels (depolarizing, amplitude damping) to density matrices in NumPy. Compare noisy vs. ideal results with fidelity. Introduction to error mitigation (zero-noise extrapolation concept).

**Scripts:**
- `scripts/device_status.py` — Run from terminal: `python 02-hardware/scripts/device_status.py` to check current device availability without opening a notebook
- `scripts/cost_estimator.py` — Estimate costs: `python 02-hardware/scripts/cost_estimator.py --device IonQ --shots 1000`. `--device` takes a **provider** name from the pricing table (`IonQ`, `IQM`, `IQM_Emerald`, `AQT`, `QuEra`, `Rigetti`, `SV1`, `DM1`, `TN1`, `LocalSimulator`) — these are capitalized, unlike the lowercase device short-names (`ionq_forte`, `iqm_garnet`) that `run_circuit` takes. `TN1` is still priced there so the retired rung stays costable for teaching; it is not submittable. Run it with `--help` to see the accepted values.

## Put it to work

One request, as it might reach you. Work it through in the notebook, then answer the
questions below the request. The site marks each one. Allow most of an hour. Nothing here submits a
task.

> **From:** Ravi, materials group\
> **Subject:** Which machine, and how many shots?
>
> I need the average of a plus-or-minus-1 quantity from a 10-qubit circuit, in 8 measurement
> settings, each good to a standard error of 0.02 after correction. One task per setting, and all
> 10 qubits are read each time. My limit is \$300 in total. The circuit has 40 two-qubit gates as
> drawn.
>
> | | Device A | Device B | Device C |
> | --- | ---: | ---: | ---: |
> | Wiring | grid | all-to-all | grid |
> | Two-qubit gate fidelity | 99.3% | 99.4% | 99.0% |
> | Readout fidelity, per qubit | 98% | 99.5% | 96% |
> | SWAPs the router adds | 14 | 0 | 14 |
> | Price per task | \$0.30 | \$0.30 | \$0.30 |
> | Price per shot | \$0.00145 | \$0.08 | \$0.000425 |
> | Most shots in one task | 20,000 | 5,000 | 50,000 |
>
> Our rough model: noise shrinks every average by a factor F = (two-qubit fidelity)^(two-qubit gates
> run) × (readout fidelity)^10, and we divide the measured average by F to correct it. We do not
> trust a correction once less than a third of the signal is left, so F has to be at least 1/3.
>
> The intern says B, because it is the most accurate. Finance says C, because its shots are the
> cheapest. Which do I submit, how many shots per setting, and what will it cost? And what should we
> run first, for free?

The prices are the published rates of three machines on Braket. The fidelities and SWAP counts are
made up for this task.

**What he needs back**

- a table with one row or column per device: gates run, F, shots per setting, total cost, and
  whether it stays inside the limits
- one recommendation, with the main risk that remains
- what to run before paying anything

**Where to do it.** Exercise 4 in `notebooks/06-noise-and-errors.ipynb` takes the three devices and
asks for the function behind the table. Its check draws thousands of averages at your shot count,
corrects them with your F and looks at how far they scatter.

```quiz
{
  "task": {
    "minutes": 50,
    "example": "### The table\nA SWAP is three two-qubit gates, so A and C run 40 + 3 × 14 = 82.\n\n| | A | B | C |\n| --- | --- | --- | --- |\n| Two-qubit gates run | 82 | 40 | 82 |\n| F | 0.459 | 0.748 | 0.292 |\n| Shots per setting | 11,851 | 4,473 | 29,400 |\n| Cost per setting | $17.48 | $358.14 | $12.79 |\n| Cost, 8 settings | $139.87 | $2,865.12 | $102.36 |\n| Shots fit in one task | yes | yes | yes |\n| Within $300 | yes | no | yes |\n| F at least 1/3 | yes | yes | no |\n\nThe shots come from the error bar. An average of ±1 readings has a standard error of at most 1/√N, so 0.02 takes 2,500 shots on a perfect machine. Dividing by F divides that error bar too, so the raw average has to be good to 0.02 × F, and that takes 2,500/F².\n\nLeave that step out and the totals read $31.40, $1,602.40 and $10.90. C then looks like a bargain, and its corrected answers would carry an error bar of 0.069, more than three times what Ravi asked for.\n\n### The recommendation\nSubmit A at 12,000 shots a setting, and add a ninth task whose answer you already know. That is 9 × $17.70 = $159.30.\n\n- B has the best signal, needs no SWAPs and wants the fewest shots. It costs over nine times the budget. What $300 buys there is 465 shots a setting, for an error bar of about 0.062.\n- C is $37.51 cheaper than A and inside the budget. Only 29% of the signal is left, which is under Ravi's limit of a third. Each raw average would be multiplied by 3.4 to correct it, against 2.2 on A, and any fault the model leaves out, such as a readout that favours 0, is multiplied by the same number.\n\n### The main risk\nThe main risk is F itself. It is a rough model fed with published averages, and it can be wrong in two ways.\n\nThe model may not fit the quantity. 0.98^10 is the chance that no bit is misread. If Ravi's ±1 quantity is the parity of all 10 bits, one misread bit flips its sign, and each qubit keeps 2 × 0.98 − 1 = 0.96 of the signal. A's F is then 0.374 and not 0.459, so dividing by 0.459 leaves every answer 19% too small: a true 0.50 reads 0.41. The comparison changes too. A would need 17,900 shots a setting, which it can take. C would need about 68,900, more than its 50,000 for one task, and drops out.\n\nThe inputs may be off. Suppose A's two-qubit fidelity is 99.4% and not 99.3%. Over 82 gates F is then 0.499 and not 0.459, and every corrected answer comes out 8.6% too large: a true 0.50 reads 0.54.\n\nAt 0.50 both errors are larger than the error bar Ravi asked for, and no number of shots brings them down. The ninth task is there for this, so run it first. Its measured average, divided by the exact one, is a measured F, and 12,000 shots gives it to about 2% if the exact average is close to 1. Correct with that F, and set the shots for the other 8 from it. If it comes back near 0.37, 18,000 shots a setting still fits the budget: 9 × $26.40 = $237.60.\n\n### What to run first, for free\n- Ask Ravi how many of the 10 bits the quantity multiplies together. The answer decides which F applies.\n- Ask what the run is for. Ten qubits fit on a laptop, so the local simulator gives all 8 averages exactly, at no cost. If Ravi only wants the numbers, he is done and should submit nothing. Hardware is worth paying for if the point is to test the method before a circuit too large to simulate.\n- Keep those exact averages. They are the known answers to hold the hardware against, and the setting with the largest one makes a good ninth task.\n- Try the plan on a simulated noisy device: draw 12,000 readings from an average shrunk by 0.459, divide by 0.459, repeat a few thousand times, and check that the answers scatter by 0.02.\n- Route the circuit for A's grid and count the SWAPs. The whole table rests on the figure 14.\n\n### Where answers go wrong\nUsing the same shots on every device is the usual one. The other is counting a SWAP as one gate, which puts A at F = 0.56 and 7,997 shots, and an error bar a fifth too wide."
  },
  "questions": [
    {
      "id": "apply-hw-gates",
      "q": "A circuit has 40 two-qubit gates as drawn, and the router adds 14 SWAPs to fit a device's grid. How many two-qubit gates does the device run?",
      "hint": "A SWAP is built from the device's own two-qubit gates.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Two-qubit gates",
            "answer": 82
          }
        ],
        "misses": [
          {
            "values": [
              54
            ],
            "why": "That counts each SWAP as one gate. A SWAP takes three."
          },
          {
            "values": [
              40
            ],
            "why": "Those are the gates as drawn. The SWAPs run on the device too."
          }
        ]
      },
      "a": "A SWAP is three two-qubit gates, so 40 + 3 × 14 = 82. Routing has more than doubled the circuit.",
      "review": "02-hardware#connectivity-the-wiring-constraint"
    },
    {
      "id": "apply-hw-signal",
      "q": "A device runs 82 two-qubit gates at 99.3% fidelity each, then reads 10 qubits at 98% each. By the rough model F = (gate fidelity)^(gates) × (readout fidelity)^(qubits read), what fraction of the signal survives?",
      "hint": "Work out the two powers and multiply them.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "F",
            "answer": 0.459,
            "tolerance": 0.003
          }
        ],
        "misses": [
          {
            "values": [
              0.562
            ],
            "why": "That is the gates alone. All 10 qubits are read, and each reading can be wrong."
          },
          {
            "values": [
              0.551
            ],
            "why": "That counts one readout. There are 10."
          }
        ]
      },
      "a": "0.993^82 is 0.562 and 0.98^10 is 0.817. Together they leave 0.459 of the signal, a little under half.",
      "review": "02-hardware#noise-the-defining-reality-of-nisq"
    },
    {
      "id": "apply-hw-shots",
      "q": "Noise shrinks an average of plus-or-minus-1 readings to 0.459 of its size, and you divide by 0.459 to correct it. How many shots give the corrected average a standard error of 0.02? Take the error of a raw average as 1/√shots.",
      "hint": "Start from the end. How precise must the raw average be, if dividing by 0.459 has to leave 0.02?",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Shots",
            "answer": 11866,
            "tolerance": 120
          }
        ],
        "misses": [
          {
            "values": [
              2500
            ],
            "why": "That is enough for a perfect machine. Dividing by 0.459 stretches the error bar as well, to 0.044."
          },
          {
            "values": [
              5447
            ],
            "why": "That divides by F once. The error goes as one over the square root of the shots, so F comes in squared."
          }
        ]
      },
      "a": "The raw average has to be good to 0.02 × 0.459, so the shots are 1/(0.02 × 0.459)², about 11,900. A perfect machine would need 2,500.",
      "review": "02-hardware#noise-the-defining-reality-of-nisq"
    },
    {
      "id": "apply-hw-cost",
      "q": "You run 8 settings, one task each, at 12,000 shots a task. The device charges $0.30 per task and $0.00145 per shot. What is the total, in dollars?",
      "hint": "Work out one task first, its fee included.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Total cost in dollars",
            "answer": 141.6,
            "tolerance": 0.01
          }
        ],
        "misses": [
          {
            "values": [
              139.5
            ],
            "why": "That charges the $0.30 fee once. Each of the 8 tasks pays it."
          },
          {
            "values": [
              17.7
            ],
            "why": "That is one setting. There are 8."
          }
        ]
      },
      "a": "One task is $0.30 + 12,000 × $0.00145 = $17.70, and 8 of them are $141.60. The shots make up nearly all of it.",
      "review": "02-hardware#cost-the-discipline"
    },
    {
      "id": "apply-hw-choice",
      "q": "You need 8 averages for at most $300, on a device that keeps at least a third of the signal. A needs $139.87 and keeps 46%. B needs $2,865.12 and keeps 75%. C needs $102.36 and keeps 29%. Which do you submit?",
      "hint": "Hold each device against both limits before you compare prices.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "B, because it keeps the most signal",
            "why": "B costs more than nine times the budget. For $300 it would give about 465 shots a setting, and an error bar three times too wide."
          },
          {
            "text": "A, the only one inside both limits",
            "correct": true
          },
          {
            "text": "C, because it is the cheapest that meets the budget",
            "why": "C keeps 29%, under the one-third limit. Each raw average would be multiplied by 3.4, and so would any fault the model leaves out."
          },
          {
            "text": "None, because no device meets the budget and the signal limit",
            "why": "Check A again: $139.87 is under $300, and 46% is above a third."
          }
        ]
      },
      "a": "B is out on price and C on signal. A costs $37.51 more than C, and that buys a correction of 2.2 times instead of 3.4.",
      "review": "02-hardware#choosing-a-device"
    },
    {
      "id": "apply-hw-left-over",
      "q": "You correct every average by dividing it by F, and F comes from published fidelities. Which error stays, however many shots you take?",
      "hint": "More shots narrow the spread around a value. Ask whether it is the right value.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "The scatter from counting a finite number of shots",
            "why": "That one shrinks as one over the square root of the shots."
          },
          {
            "text": "The wider error bar that comes from dividing by F",
            "why": "That is scatter too, stretched by 1/F. More shots bring it down."
          },
          {
            "text": "A wrong F, which shifts every corrected answer",
            "correct": true
          },
          {
            "text": "The cost of the task fee, spread over the shots",
            "why": "That is money and not an error, and it falls per shot as the shots go up."
          }
        ]
      },
      "a": "If the two-qubit fidelity is really 99.4% and not 99.3%, F over 82 gates is 0.499 and not 0.459, and every answer comes out 8.6% too large. A task whose exact answer you know measures F directly.",
      "review": "02-hardware#noise-the-defining-reality-of-nisq"
    },
    {
      "id": "apply-hw-free-first",
      "q": "The circuit has 10 qubits, and you have not paid for anything yet. Which of these are worth doing first, and cost nothing?",
      "hint": "Ask of each one whether it reaches a machine that charges.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Simulate the circuit on the local simulator to get the exact averages",
            "correct": true
          },
          {
            "text": "Send one setting to the cheapest device to see how it looks",
            "why": "That is a paid task, on whichever device it runs."
          },
          {
            "text": "Route the circuit for the device's grid and count the SWAPs",
            "correct": true
          },
          {
            "text": "Draw simulated readings from a shrunken average, correct them and check the spread",
            "correct": true
          },
          {
            "text": "Run a task with a known answer on the device to measure F",
            "why": "This is the right first task to pay for. It does cost money."
          }
        ]
      },
      "a": "Ten qubits fit on a laptop, so the local simulator gives the exact answers to hold the hardware against. Counting the SWAPs checks the figure the whole table rests on, and the simulated readings check the shot count.",
      "review": "02-hardware#the-simulator-ladder-your-defense"
    }
  ]
}
```

## Where this goes next

You now know what real machines are and how to choose one. The next module, **`03-algorithms`**,
puts them to work: Deutsch–Jozsa, Grover's search, the Quantum Fourier Transform, and QAOA — the
circuits that make all this hardware worth building. You'll develop them on the simulator ladder
you just learned, exactly as the workflow prescribes.

---

## References

### AWS Documentation
- [Amazon Braket supported devices](https://docs.aws.amazon.com/braket/latest/developerguide/braket-devices.html) — Complete list of available hardware and regions
- [Amazon Braket pricing](https://aws.amazon.com/braket/pricing/) — Current per-shot and per-task pricing for all devices
- [Testing with simulators](https://docs.aws.amazon.com/braket/latest/developerguide/braket-test.html) — SV1 and DM1 capabilities and limits
- [IonQ device properties](https://docs.aws.amazon.com/braket/latest/developerguide/braket-devices-ionq.html) — Native gates, connectivity, specifications
- [IQM device properties](https://docs.aws.amazon.com/braket/latest/developerguide/braket-devices-iqm.html) — Topology, native gates, compilation
- [QuEra Aquila documentation](https://docs.aws.amazon.com/braket/latest/developerguide/braket-devices-quera.html) — Analog Hamiltonian simulation setup

### Video Resources
- [Trapped-Ion Quantum Computing Explained — IonQ](https://www.youtube.com/watch?v=F8OU-XtqkKs) — Chris Monroe, IonQ co-founder, 45 min, how trapped ion hardware works from physics up
- [Superconducting Quantum Computing — IBM Research](https://www.youtube.com/watch?v=OGPyyDlHwCY) — Jay Gambetta, 40 min, transmon physics and engineering challenges
- [Neutral Atom Quantum Computing — QuEra](https://www.youtube.com/watch?v=tnYkR3fTTW8) — Alex Keesling, 35 min, Rydberg atoms and analog simulation
- [Amazon Braket Hardware Overview — AWS re:Invent 2023](https://www.youtube.com/watch?v=d0cNmPHKPcY) — Richard Moulds, 45 min, comparing hardware on Braket with live demos
- [Quantum Error Correction Explained](https://www.youtube.com/watch?v=1WHJCOotCkI) — Veritasium, 25 min, accessible intro to why noise matters
- [How a Quantum Computer Works — Kurzgesagt](https://www.youtube.com/watch?v=-UlxHPIEVqA) — 10 min, excellent visual overview of hardware types

### Papers & Further Reading
- [Quantum Computing: An Applied Approach (Hidary)](https://link.springer.com/book/10.1007/978-3-030-83274-2) — Chapter 15 covers hardware platforms in detail
- [IonQ Aria Architecture Paper](https://arxiv.org/abs/2312.10847) — Technical details of the Aria system
- [Neutral atom quantum computing review (Henriet et al.)](https://arxiv.org/abs/2006.12326) — Comprehensive review of neutral atom approaches
- [Quantum Computing in the NISQ era and beyond (Preskill)](https://arxiv.org/abs/1801.00862) — Foundational paper on what's possible with noisy hardware
