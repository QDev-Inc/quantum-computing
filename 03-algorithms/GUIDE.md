# Quantum Algorithms

Three modules in, you can build circuits, you know what real hardware costs, and you can read a
measurement. Now the payoff: **where does quantum actually beat classical, and why?** The
answer, every time, is **interference**. A quantum algorithm is choreographed interference — you
arrange amplitudes so the wrong answers cancel and the right ones add up, then measure what's
left. This module walks that idea from its simplest demonstration to its most practical, running
each algorithm live in your browser.

> **You'll come away able to** explain the quantum speedup of oracle algorithms (Deutsch–Jozsa,
> Grover), build and read the Quantum Fourier Transform, understand phase estimation, and run
> QAOA for optimization. **You'll want first:** `01-foundations` (gates, entanglement,
> measurement) and a little linear algebra (eigenvalues, unitaries, tensor products). Everything
> here is a self-contained simulation — no AWS needed for the page.

---

## The shared trick: oracles and phase kickback

```qcard
{"id":"algo-interference-core","prompt":"Two paths lead to a wrong answer, with amplitudes +1/2 and −1/2. Two paths lead to the right answer, with amplitudes +1/2 and +1/2. What is the probability of measuring each answer?","hint":"Which comes first: squaring the amplitudes, or combining the paths that end in the same answer?","check":{"type":"number","fields":[{"label":"P(wrong answer)","answer":0,"tolerance":0},{"label":"P(right answer)","answer":1,"tolerance":0}],"misses":[{"values":[0.5,0.5],"why":"That squares each path on its own and adds the results, the way classical chances combine. Amplitudes that end in the same answer add first, signs included. The sum is what you square."},{"values":[0,0.5],"why":"The wrong answer does cancel. For the right one, add 1/2 and 1/2 before you square: the amplitude is 1, so the probability is 1."}]},"answer":"The wrong answer's amplitudes cancel, 1/2 − 1/2 = 0, and the right answer's add up, 1/2 + 1/2 = 1, so every measurement gives the right answer. This is interference, and every speedup in this lesson comes from it: arrange the amplitudes so that wrong answers cancel and right ones add up, then measure what is left."}
```

Most quantum algorithms query a black box — an **oracle** — that encodes the problem as a
reversible gate $U_f$. The trick that makes them fast: prepare a superposition over *all* inputs
with Hadamards, query the oracle *once* on that superposition, and let the answer ride home as a
**phase**. A phase oracle flips the sign of the amplitudes where $f(x)=1$:

$$
\ket{x} \;\longmapsto\; (-1)^{f(x)}\ket{x}.
$$

Signs are invisible to a single measurement — until you run the Hadamards again and the signs
**interfere**, concentrating probability onto the answer. That superpose → query → interfere
pattern is the whole game. Start it yourself: put both qubits into the equal superposition every
oracle algorithm opens with.

```qcard
{"id":"algo-phase-kickback-pattern","prompt":"Two qubits start in the equal superposition, so each of the four basis states has amplitude 1/2. You query a phase oracle once, for a function with `f(x) = 1` only on the bitstring x = 10. Right after the query, what are the amplitude of |10⟩ and the probability of measuring 10?","check":{"type":"number","fields":[{"label":"Amplitude of |10⟩","answer":-0.5,"tolerance":0.005},{"label":"P(10)","answer":0.25,"tolerance":0.005}],"misses":[{"values":[0.5,0.25],"why":"The probability is right. The amplitude has changed: the oracle multiplies it by (−1)^f(x), and f(10) = 1."},{"values":[-0.5,-0.25],"why":"The amplitude is right. A probability is the amplitude squared, and a square is never negative."},{"values":[-0.5,0.5],"why":"The amplitude is right. The probability is its square: (−1/2)² = 1/4."},{"values":[-1,1],"why":"The oracle multiplies the amplitude that is already there by −1. It does not collect the other three into |10⟩."}]},"answer":"A phase oracle maps |x⟩ to (−1)^f(x)|x⟩, so |10⟩ goes from 1/2 to −1/2 and the other three states keep 1/2. The probability is still 1/4, because squaring removes the sign. That is why oracle algorithms have a third step: superpose over all inputs, query once, then run the Hadamards again so that the signs interfere."}
```

```qchallenge
{
  "id": "c1hegrk5",
  "prompt": "Put two qubits into an equal superposition over all four basis states (the H-on-all-qubits step that opens Deutsch–Jozsa).",
  "qubits": 2,
  "target": { "program": "H 0\nH 1" },
  "starter": "H 0",
  "allowedGates": ["H"],
  "hint": "A Hadamard on each qubit creates an equal superposition of |00⟩, |01⟩, |10⟩, and |11⟩."
}
```

The same opener, written by someone in a hurry — and it silently does *nothing*. The bug
hinges on the very fact Deutsch–Jozsa exploits below: $H$ is its own inverse, so the second
$H^{\otimes n}$ un-computes the first unless the oracle intervenes. Spot it and fix it:

```qdebug
{
  "id": "algo-debug-hh-1",
  "prompt": "This circuit was meant to spread two qubits over all four basis states, but every measurement returns 00 — as if no gate ran at all. Fix the circuit.",
  "qubits": 2,
  "broken": { "program": "H 0\nH 0" },
  "target": { "program": "H 0\nH 1" },
  "allowedGates": ["H"],
  "hint": "Count which qubit each H touches. Two Hadamards on the SAME qubit cancel (H² = I) — the second one un-computes the first, exactly the interference trick DJ uses on purpose."
}
```

Fixed. Now build the other half of the oracle story — a state that actually *carries* a mark. The
smallest phase oracle acts on one qubit and flips the sign of the $\ket{1}$ branch (that's $f(x)=x$
written as pure phase): identical 50/50 statistics, opposite sign — and that sign is everything the
algorithms below trade in.

```qchallenge
{
  "id": "algo-phase-mark-1",
  "prompt": "Prepare the phase-marked superposition |−⟩ = (|0⟩ − |1⟩)/√2: put the qubit into equal superposition, then flip the sign of its |1⟩ branch.",
  "qubits": 1,
  "target": { "program": "H 0\nZ 0" },
  "starter": "H 0",
  "allowedGates": ["H", "Z"],
  "hint": "H alone gives |+⟩ = (|0⟩ + |1⟩)/√2 — no mark yet. Z leaves |0⟩ untouched and multiplies |1⟩ by −1, so H then Z lands on (|0⟩ − |1⟩)/√2. The measurement probabilities never move; only the relative sign does — which is exactly why oracles write their answers there."
}
```

On hardware the oracle usually arrives as a *bit* oracle, which writes its answer onto a helper
qubit, an **ancilla**: $\ket{x}\ket{y} \mapsto \ket{x}\ket{y \oplus f(x)}$. Put that ancilla in |−⟩ first
and the bit oracle acts as the phase oracle above: the ancilla comes back unchanged and the sign
$(-1)^{f(x)}$ lands on $\ket{x}$. That is **phase kickback**.

Now assemble the whole opener the way you would on hardware — in real Braket Python, graded by
running your code in the browser: the query qubit in superposition, and a phase-kickback ancilla
sitting in |−⟩ so the oracle's sign has somewhere to land.

```qchallenge
{
  "id": "algo-oracle-input-py-1",
  "prompt": "Assemble the oracle's input register in real Braket Python: put the query qubit 0 into equal superposition, and prepare the phase-kickback ancilla, qubit 1, in |−⟩ = (|0⟩ − |1⟩)/√2. Assign your circuit to `circuit`.",
  "qubits": 2,
  "target": { "program": "H 0\nX 1\nH 1" },
  "starter": "from braket.circuits import Circuit\ncircuit = Circuit()",
  "hint": "Qubit 0 needs a single Hadamard. For the ancilla, drive |0⟩ down to |1⟩ with an X first, then a Hadamard turns |1⟩ into |−⟩ — the minus sign the oracle kicks its answer onto. Skipping the X leaves the ancilla in |+⟩, which carries no mark.",
  "tier": "py"
}
```

## Deutsch–Jozsa: one query is enough

The cleanest proof that interference buys speedup. You're handed $f:\{0,1\}^n\to\{0,1\}$ promised
to be either **constant** (same output everywhere) or **balanced** (0 on half the inputs, 1 on
the other half). Classically, you might need $2^{n-1}+1$ queries to be sure. Quantum mechanically:
**exactly one.**

The engine opens the way every oracle algorithm does — Hadamards across the entire input register.
Lay down the three-qubit opener the demo below will use:

```qchallenge
{
  "id": "algo-dj-register-1",
  "prompt": "Prepare the Deutsch–Jozsa input register on three qubits: an equal superposition over all eight basis states, ready to query the oracle once.",
  "qubits": 3,
  "target": { "program": "H 0\nH 1\nH 2" },
  "starter": "H 0\nH 1",
  "allowedGates": ["H"],
  "hint": "One Hadamard per wire: H⊗H⊗H spreads |000⟩ evenly over all eight basis states. The starter stops at two wires, so qubit 2 never leaves |0⟩ and half the input space is never queried."
}
```

Apply $H^{\otimes n}$, the phase oracle, then $H^{\otimes n}$ again. The amplitude that lands back
on $\ket{0\dots0}$ is $\frac{1}{N}\sum_x (-1)^{f(x)}$ — which is $\pm 1$ for a constant function
(every term agrees) and exactly $0$ for a balanced one (the $+$ and $-$ terms cancel). So: measure
all-zeros ⇒ constant; measure anything else ⇒ balanced. Pick an oracle and watch the interference
decide:

```qdj
{"qubits": 3}
```

Before trusting the widget, run the smallest instance in your head. On two qubits the constant
oracle $f(x)=0$ is an *empty* layer, so the whole algorithm collapses to Hadamards followed
immediately by Hadamards — and you already know what $H$ does twice:

```qpredict
{
  "id": "algo-dj-constant-1",
  "prompt": "Deutsch–Jozsa on two qubits with the constant oracle f(x) = 0: the oracle layer is empty, leaving H 0, H 1, H 0, H 1. What is the most likely measurement outcome?",
  "program": "H 0\nH 1\nH 0\nH 1",
  "mode": "top-outcome",
  "hint": "H is its own inverse, so with nothing between them the second pair of Hadamards un-computes the first pair completely. Every amplitude interferes back onto |00⟩ — the all-zeros readout is the algorithm announcing 'constant'."
}
```

(Bernstein–Vazirani is the same trick aimed at a hidden bit-string $s$ where $f(x)=s\cdot x$: one
query recovers all $n$ bits of $s$ that a classical attacker would need $n$ queries to find.)

In our gate set that oracle is nothing exotic: $(-1)^{s\cdot x}$ is just a $Z$ on every wire where
$s_i = 1$. The circuit below hides a three-bit string in its $Z$s — one query, read it out:

```qpredict
{
  "id": "algo-bv-readout-1",
  "prompt": "A Bernstein–Vazirani instance: Hadamards on all three qubits, a phase oracle built from Z gates, then Hadamards again. What is the most likely measurement outcome? (It spells out the hidden string s.)",
  "program": "H 0\nH 1\nH 2\nZ 0\nZ 2\nH 0\nH 1\nH 2",
  "mode": "top-outcome",
  "hint": "Work wire by wire. A qubit with a Z between its Hadamards feels HZH = X and flips to |1⟩; a qubit without one feels HH = I and returns to |0⟩. The Zs sit on qubits 0 and 2, so the register reads out the hidden string directly — all n bits from a single query."
}
```

## Grover's search: amplitude amplification

Deutsch–Jozsa finishes in one shot. Grover's search shows what happens when you have to *repeat*
the interference. Given an oracle that marks one item out of $N=2^n$, classical search needs
$O(N)$ checks; Grover needs $O(\sqrt N)$ — a quadratic speedup that underlies countless other
algorithms.

Each **Grover iteration** is two reflections: the oracle flips the sign of the marked state, then
the **diffusion** operator reflects every amplitude about their mean. Geometrically that's a small
rotation of the whole state toward the marked item — so the marked amplitude climbs, step by step.
Step through it: the marked bar grows, success probability peaks near $\frac{\pi}{4}\sqrt N$
iterations, and — crucially — if you keep going, it **over-rotates** and falls back. Knowing when
to stop is part of the algorithm.

```qcard
{"id":"algo-grover-rotation","prompt":"A Grover search over 64 items with one marked item peaks after 6 iterations. On a perfect simulator you run 12 instead. What happens to the probability of measuring the marked item?","check":{"type":"choice","options":[{"text":"It drops close to 0, because the state has rotated past the marked item.","correct":true},{"text":"It stays close to 1, because the state has reached the marked item and stops there.","why":"Nothing stops the rotation. Each iteration turns the state by the same angle, whether or not it has arrived."},{"text":"It gets even closer to 1, because each iteration adds amplitude to the marked item.","why":"That holds only up to the peak. After it, the same rotation takes amplitude away from the marked item."},{"text":"It drops to about 1/2, because the extra iterations undo half of the work.","why":"The state does rotate past the peak, but 6 extra iterations are about a quarter turn. That takes the probability almost all the way down."}]},"answer":"One iteration is two reflections, and together they rotate the state by a fixed angle toward the marked item. Here 6 iterations make about a quarter turn, which lands almost exactly on it. The next 6 make another quarter turn, and the probability falls below 0.001. The peak comes near (π/4)√N iterations, so knowing when to stop is part of the algorithm."}
```

One subtlety before you drive it: the instant after the oracle fires, a computational-basis
measurement shows *nothing* — every probability is exactly what it was, only a sign has moved. The
mark is physically real all the same. Convince yourself on the one-qubit version, where the
oracle's flip turns $\ket{+}$ into $\ket{-}$:

```qexpect
{
  "id": "algo-expect-mark-x-1",
  "prompt": "The circuit H 0, Z 0 prepares the phase-marked state |−⟩ = (|0⟩ − |1⟩)/√2, which a computational-basis measurement cannot tell apart from |+⟩. What is the expectation value ⟨X⟩ for this state?",
  "program": "H 0\nZ 0",
  "observable": "X 0",
  "hint": "In the Z basis |+⟩ and |−⟩ both read 50/50 — the mark is invisible there. But |−⟩ is an eigenstate of X with eigenvalue −1 (X|−⟩ = −|−⟩), so ⟨X⟩ = −1 exactly. A phase mark only becomes visible to an interference-type (X-basis) measurement — which is precisely the job the diffusion step does."
}
```

```qgrover
{"qubits": 3, "marked": 5}
```

The oracle inside that widget has one job: flip the sign of a single basis state and touch nothing
else. On two qubits that is a controlled-$Z$ — and without a native CZ you build one by sandwiching
a CNOT's target between Hadamards. The attempt below lost half its sandwich: the CNOT shuffles
basis states, the uniform superposition shrugs, and the mark never lands. Repair it:

```qdebug
{
  "id": "algo-debug-oracle-cz-1",
  "prompt": "This circuit was meant to prepare the state Grover's oracle hands to the diffusion step: the uniform two-qubit superposition with the sign of |11⟩ flipped, (|00⟩ + |01⟩ + |10⟩ − |11⟩)/2. Instead it outputs the plain uniform superposition — no mark anywhere. Fix the circuit.",
  "qubits": 2,
  "broken": { "program": "H 0\nH 1\nCNOT 0 1" },
  "target": { "program": "H 0\nCNOT 0 1\nH 1" },
  "allowedGates": ["H", "CNOT"],
  "hint": "A bare CNOT only permutes basis states, and the uniform superposition is unchanged by any permutation — that is why the mark never lands. Sandwich the CNOT's target between Hadamards to turn its bit-flip into a sign-flip (that builds a controlled-Z). Then simplify: the sandwich's first H cancels the prep H on that wire (H·H = I), leaving H 0, CNOT 0 1, H 1."
}
```

Now chain the whole iteration: prep, the (repaired) oracle, then the diffusion — the same sandwich
trick wrapped in $X$s and $H$s so it flips the sign of $\ket{00}$ instead. On $N=4$, one Grover
iteration is not approximately right, it is *exact*. Call the outcome before you run it:

```qpredict
{
  "id": "algo-grover-one-iter-1",
  "prompt": "One complete Grover iteration on two qubits with |11⟩ marked: prep (H on both), the phase oracle (CZ as an H–CNOT–H sandwich), then the diffusion operator. What is the most likely measurement outcome?",
  "program": "H 0\nH 1\nH 1\nCNOT 0 1\nH 1\nH 0\nH 1\nX 0\nX 1\nH 1\nCNOT 0 1\nH 1\nX 0\nX 1\nH 0\nH 1",
  "mode": "top-outcome",
  "hint": "Track amplitudes: after the oracle, |11⟩ sits at −1/2 while the other three sit at +1/2, so the mean is +1/4. Diffusion reflects every amplitude about that mean, sending the three unmarked states to 0 and the marked one to magnitude 1. With N = 4, a single iteration hits the marked state with probability 1 — the one case where Grover is exact, not just amplified."
}
```

## The Quantum Fourier Transform: interference reads periodicity

The QFT is the quantum Discrete Fourier Transform, and it's how quantum computers *see structure*
in a state. It maps a basis state to an even spread of phases,

$$
\text{QFT}\ket{j} = \frac{1}{\sqrt{N}} \sum_{k=0}^{N-1} e^{2\pi i jk/N}\ket{k},
$$

built from Hadamards and controlled phase rotations in only $O(n^2)$ gates — exponentially fewer
than the classical FFT's $O(n\,2^n)$ on the amplitude vector. Its superpower is reading
**periodicity**: feed it a state that repeats with period $r$, and constructive interference
produces sharp spikes at multiples of $N/r$. The period falls right out. Watch a periodic comb
become a frequency comb:

```qft
{"qubits": 4, "input": "period:2"}
```

## Quantum Phase Estimation: reading an eigenphase

QPE is the QFT pointed at a different question: given a unitary $U$ with eigenvector $\ket{u}$ and
$U\ket{u}=e^{2\pi i\phi}\ket{u}$, estimate the phase $\phi$. You put $n$ ancilla qubits in
superposition, apply controlled-$U^{2^k}$ so each ancilla picks up a different power of the phase,
then run the **inverse QFT** to interfere those phases into a binary readout of $\phi$.

The classic check: estimate the phase of a $T$ gate (which adds a phase of $e^{i\pi/4}$, i.e.
$\phi=1/8$) and the ancillas read $0.001_2 = 1/8$. QPE is the engine of Shor's factoring algorithm
(find the period of modular exponentiation) and of quantum chemistry (measure molecular energy
eigenvalues) — exactly where `05-quantum-chemistry` is headed.

## Variational algorithms and QAOA

Everything above assumes deep, exact circuits. On today's noisy hardware (recall `02-hardware`),
the practical workhorse is **variational**: a shallow parameterized circuit whose knobs a
*classical* optimizer tunes to minimize a cost. Quantum proposes; classical disposes; repeat.

**QAOA** (Quantum Approximate Optimization Algorithm) is the variational approach to combinatorial
optimization like **MaxCut** (split a graph's vertices into two sets to cut the most edges). One
layer alternates a **cost** unitary $e^{-i\gamma C}$ — which imprints the problem as phases — with a
**mixer** $e^{-i\beta\sum_q X_q}$ — which spreads amplitude so good assignments can grow. The two
angles $(\gamma,\beta)$ are what the classical optimizer searches. Drive them yourself over a
triangle and watch the expected cut move across the landscape toward the optimum:

```qcard
{"id":"algo-qaoa-angles","prompt":"One-layer QAOA for MaxCut on a triangle (3 vertices, 3 edges) starts in the equal superposition over all 8 assignments. The angles are γ = 0.8 and β = 0, so the mixer does nothing. What is the expected cut, in edges?","hint":"What can the cost unitary change on its own: the probabilities, or only the phases?","check":{"type":"number","fields":[{"label":"Expected cut","answer":1.5,"tolerance":0.005}],"misses":[{"values":[2],"why":"That is the best cut of a triangle. With no mixer, the two assignments that cut nothing are as likely as the other six."},{"values":[3],"why":"That is the number of edges. No assignment of a triangle cuts all three, because two of the three vertices always share a side."},{"values":[0],"why":"With β = 0 the state is still spread over all 8 assignments, and six of them cut something."}]},"answer":"The cost unitary e^(−iγC) writes the problem into the phases and leaves all 8 assignments equally likely. Six of them cut 2 edges and two cut none, so the expected cut is 12/8 = 1.5, the same as guessing. The mixer e^(−iβΣX) is what turns those phases into higher probabilities for good cuts, and a classical optimizer searches for the angles (γ, β) that do it best."}
```

```qoptim
{"edges": [[0, 1], [1, 2], [2, 0]]}
```

Everything that outer loop "sees" comes from measurements of the cost observable. For an edge
$(i,j)$ the term is $\langle Z_i Z_j\rangle$: $+1$ when the endpoints agree (edge uncut), $-1$
when they disagree (edge cut). Take a state that anti-correlates two vertices perfectly and read
off its edge term:

```qexpect
{
  "id": "algo-expect-cut-zz-1",
  "prompt": "The circuit H 0, CNOT 0 1, X 1 prepares (|01⟩ + |10⟩)/√2 — two vertices forced into opposite partitions on every shot. What is the expectation value ⟨Z₀Z₁⟩?",
  "program": "H 0\nCNOT 0 1\nX 1",
  "observable": "Z 0 Z 1",
  "hint": "The state has support only on |01⟩ and |10⟩, and on both of those the qubits disagree, so every shot returns the Z₀Z₁ eigenvalue −1 and the expectation is exactly −1. In MaxCut terms, ⟨ZᵢZⱼ⟩ = −1 means the edge is cut — QAOA's cost observable is a sum of precisely these edge terms."
}
```

Common optimizers for that outer loop: **COBYLA** and **Nelder–Mead** (gradient-free, robust to
noise), **SPSA** (two evaluations per step), and **Adam** (gradient-based via the parameter-shift
rule, taught in [Quantum Machine Learning](../04-quantum-ml/GUIDE.md)).

## Amplitude estimation, and a check

**Amplitude estimation** generalizes Grover: instead of finding a marked item, it *estimates the
probability* of a "good" outcome, turning Grover's quadratic speedup into a quadratic speedup over
classical Monte Carlo ($O(1/\epsilon)$ queries vs $O(1/\epsilon^2)$ samples for precision
$\epsilon$). It's the basis of quantum approaches to option pricing and risk analysis.

```quiz
{
  "questions": [
    {
      "id": "algo-dj-one-query",
      "q": "In Deutsch–Jozsa on 3 qubits, someone hands you a function that breaks the promise: `f(x) = 1` on 2 of the 8 inputs and 0 on the other 6. You run the algorithm, with its single query. What is the probability of measuring 000?",
      "hint": "The amplitude of 000 is an average of eight signs. Count how many are + and how many are −.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "P(000)",
            "answer": 0.25,
            "tolerance": 0.005
          }
        ],
        "misses": [
          {
            "values": [
              0.5
            ],
            "why": "That is the amplitude, (6 − 2)/8. The probability is its square."
          },
          {
            "values": [
              0
            ],
            "why": "The amplitude cancels completely only when half of the signs are −. Here six + meet two −, and something is left over."
          },
          {
            "values": [
              0.75
            ],
            "why": "That is the share of inputs where f(x) = 0. The algorithm averages the signs +1 and −1, then a measurement squares the result."
          },
          {
            "values": [
              1
            ],
            "why": "That is what a constant function gives, when all eight signs agree. Here two of them disagree."
          }
        ]
      },
      "a": "The single query acts on all 8 inputs at once, and the final Hadamards bring their signs together: the amplitude of 000 is (1/8) Σ (−1)^f(x) = (6 − 2)/8 = 1/2, so the probability is 1/4. A constant function makes that amplitude ±1 and a balanced one makes it exactly 0. The promise leaves only those two cases, so one query settles what a classical algorithm may need 2^(n−1) + 1 queries for.",
      "review": "03-algorithms#deutschjozsa-one-query-is-enough"
    },
    {
      "id": "algo-grover-geometry",
      "q": "A Grover search has 16 items, one of them marked, and every amplitude starts at 1/4. You run one full iteration: the oracle, then the reflection of every amplitude about the mean. What is the probability of measuring the marked item?",
      "hint": "The mean is taken after the oracle has changed one of the 16 amplitudes. Reflecting an amplitude a about a mean m gives 2m − a.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "P(marked item)",
            "answer": 0.473,
            "tolerance": 0.005
          }
        ],
        "misses": [
          {
            "values": [
              0.0625
            ],
            "why": "That is the probability before the reflection. The oracle only changes a sign, and the reflection then turns that sign into a larger amplitude."
          },
          {
            "values": [
              0.6875
            ],
            "why": "That is the amplitude, 11/16. The probability is its square."
          },
          {
            "values": [
              0.5625
            ],
            "why": "That uses a mean of 1/4, from before the oracle. After the oracle one amplitude is −1/4, so the mean is 7/32."
          }
        ]
      },
      "a": "After the oracle the mean is (15 − 1)/64 = 7/32. Reflecting −1/4 about it gives 7/16 + 1/4 = 11/16, and (11/16)² ≈ 0.473, up from 1/16. Geometrically, the oracle reflects the state about the unmarked items and the diffusion step reflects it about the uniform superposition. Two reflections make a rotation, by the same angle every time.",
      "review": "03-algorithms#grovers-search-amplitude-amplification"
    },
    {
      "id": "algo-qft-period",
      "q": "A 7-qubit register holds a state that repeats with an unknown period r. After the QFT, measurements give only the values 0, 16, 32 and so on up to 112, all equally often. What is r?",
      "hint": "The spacing of the spikes depends on r and on the size of the register. How many basis states do 7 qubits have?",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "r",
            "answer": 8,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              16
            ],
            "why": "That is the spacing of the spikes, N/r. The period is N divided by that spacing, with N = 2⁷ = 128."
          },
          {
            "values": [
              7
            ],
            "why": "That is the number of spikes above 0, and also the number of qubits. The spike at 0 counts too, and there are r spikes in all."
          }
        ]
      },
      "a": "The QFT of a state with period r interferes constructively only at multiples of N/r and cancels everywhere else. Here N = 2⁷ = 128 and the spikes are 16 apart, so r = 128/16 = 8. Reading a period from the spacing of the spikes is the step at the heart of Shor's algorithm.",
      "review": "03-algorithms#the-quantum-fourier-transform-interference-reads-periodicity"
    },
    {
      "id": "algo-qaoa-gamma-beta",
      "q": "You run one-layer QAOA for MaxCut, with angle γ on the cost unitary and angle β on the mixer. Which of these are true? Select every one.",
      "hint": "Look at the two exponents. Which one contains the graph?",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Adding an edge to the graph changes the cost unitary and leaves the mixer as it was.",
            "correct": true
          },
          {
            "text": "With γ = 0, the final state carries no information about the graph.",
            "correct": true
          },
          {
            "text": "A classical optimizer picks the next angles from the expected cut measured so far.",
            "correct": true
          },
          {
            "text": "The larger γ is, the larger the expected cut, up to the best cut of the graph.",
            "why": "The expected cut rises and falls as γ grows, because phases wrap around. That is why the angles have to be searched."
          },
          {
            "text": "β sets how strongly each edge of the graph counts in the cost.",
            "why": "That is the job of γ, which scales the cost unitary. β scales the mixer, the same rotation on every qubit."
          },
          {
            "text": "A graph with ten edges needs ten values of γ in the layer, one for each edge.",
            "why": "One layer has one γ and one β, however many edges there are. Adding layers is what adds angles."
          }
        ]
      },
      "a": "γ scales the cost unitary e^(−iγC), the only part built from the graph, which writes the problem in as phases. β scales the mixer e^(−iβΣX), the same rotation on every qubit, which moves amplitude between assignments. A classical optimizer searches (γ, β) for the largest expected cut.",
      "review": "03-algorithms#variational-algorithms-and-qaoa"
    }
  ]
}
```

---

## Mixed practice

Every exercise so far sat under the heading that named its tool. These four do not. Most need an idea from this section and one from an earlier section, and the first job is to work out which. Pick or type your answer. The site marks it, says why, and brings the question back for review, sooner if you missed it.

```quiz
{
  "questions": [
    {
      "id": "mix-algo-which-algorithm",
      "q": "Which of these problems are matched with the right algorithm? Select every one.",
      "hint": "Do not start from the algorithms. Start from what each problem gives you: no structure at all, a repeating pattern, a promise about the whole function, a number to estimate.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Find the one valid key among a million, with only a yes-or-no check for each: Grover.",
            "correct": true
          },
          {
            "text": "Find the period of a function that repeats: the Quantum Fourier Transform.",
            "correct": true
          },
          {
            "text": "Tell whether a function, promised to be constant or balanced, is constant: Deutsch–Jozsa.",
            "correct": true
          },
          {
            "text": "Read the eigenphase of a unitary as a binary number: Grover.",
            "why": "That is phase estimation, which ends in an inverse QFT. Grover needs an oracle that marks items, and here there is nothing to mark."
          },
          {
            "text": "Estimate the probability of a good outcome to within 0.001: Deutsch–Jozsa.",
            "why": "That is amplitude estimation, which is built on Grover. Deutsch–Jozsa answers one yes-or-no question, for functions that keep its promise."
          },
          {
            "text": "Split a graph to cut many edges, on a noisy device: Quantum Phase Estimation.",
            "why": "Phase estimation needs a deep, exact circuit. QAOA is made for this job: a shallow circuit whose angles a classical optimizer tunes."
          }
        ]
      },
      "a": "With no structure and only a check, use amplitude amplification, for a quadratic speedup. With a pattern that repeats, use the QFT, because interference reads periodicity. With a promise about the whole function, Deutsch–Jozsa settles it in one query. An eigenphase calls for phase estimation, a probability for amplitude estimation, and an optimization problem on a noisy device for QAOA.",
      "review": "03-algorithms#grovers-search-amplitude-amplification"
    },
    {
      "id": "mix-algo-grover-fewer-iterations",
      "q": "A Grover search over 64 items finds the marked item with these ideal probabilities: 0.34 after 2 iterations, 0.59 after 3, 0.82 after 4, 0.96 after 5 and 1.00 after 6. On your QPU, noise multiplies the probability by 0.8 for every iteration you run. Which of these five numbers of iterations gives the best chance?",
      "hint": "Each iteration buys amplitude on the marked item and costs a factor of 0.8. Work out the product for each case.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Iterations",
            "answer": 4,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              6
            ],
            "why": "That is the best on a perfect simulator. Here six factors of 0.8 leave 1.00 × 0.26 = 0.26."
          },
          {
            "values": [
              5
            ],
            "why": "Close: 0.96 × 0.8⁵ ≈ 0.31. The fifth iteration gains less amplitude than the noise takes away."
          },
          {
            "values": [
              2
            ],
            "why": "That keeps the noise lowest, but the marked item has little amplitude yet: 0.34 × 0.8² ≈ 0.22."
          }
        ]
      },
      "a": "Multiply each ideal probability by 0.8 once per iteration: 0.22, 0.30, 0.34, 0.31 and 0.26. The best is 4 iterations, two short of the ideal peak. Every iteration adds depth, because the oracle and the diffusion step compile into many two-qubit gates, plus SWAPs on a device with limited connectivity. Past some point, one more iteration loses more to noise than it gains.",
      "review": "02-hardware#noise-the-defining-reality-of-nisq"
    },
    {
      "id": "mix-algo-phase-needs-interference",
      "q": "On one qubit, the phase oracle for `f(x) = x` is a Z gate. Circuit A is H, Z, then a measurement. Circuit B is H, Z, H, then a measurement. What is the probability of reading 1 in each?",
      "hint": "A measurement sees the size of each amplitude, and Z changes only a sign. Which circuit lets the two branches meet again?",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "P(1) in circuit A",
            "answer": 0.5,
            "tolerance": 0.005
          },
          {
            "label": "P(1) in circuit B",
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
            "why": "Circuit A is right. In circuit B the last H makes the two branches interfere, and it turns |−⟩ into |1⟩ exactly."
          },
          {
            "values": [
              0.5,
              0
            ],
            "why": "Circuit A is right. Reading 0 every time is what H, H gives with no oracle between them. The sign from the Z sends the result to 1."
          },
          {
            "values": [
              1,
              1
            ],
            "why": "Circuit B is right. In circuit A the sign is there, but both amplitudes still have size 1/√2, so the reading is 50/50."
          }
        ]
      },
      "a": "After H and Z the state is |−⟩ = (|0⟩ − |1⟩)/√2. Its two amplitudes have the same size, so circuit A reads 1 half of the time and the sign does not show. The last H turns |−⟩ into |1⟩, so circuit B reads 1 every time. Each algorithm in this section has a step like it: the closing Hadamards in Deutsch–Jozsa, the diffusion step in Grover, the inverse QFT in phase estimation.",
      "review": "01-foundations#the-named-gates-and-what-phase-does"
    },
    {
      "id": "mix-algo-maxcut-qaoa-or-grover",
      "q": "You have a 12-node MaxCut problem and a QPU with noticeable two-qubit error. What do you run, and why?",
      "hint": "Estimate how many Grover iterations 12 qubits need, and how deep each one is. Every cut has a mirror image with the same value, so at least two bitstrings are best.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "QAOA, because you choose the number of layers and can keep the circuit short.",
            "correct": true
          },
          {
            "text": "QAOA, because a single layer already puts all of the probability on the best cut.",
            "why": "QAOA is approximate. A layer raises the chance of good cuts, and more layers can raise it further, but it does not single out the best one."
          },
          {
            "text": "Grover, because its quadratic speedup lets it finish before noise can build up.",
            "why": "Even with the speedup, 4,096 bitstrings take dozens of iterations, each with a deep oracle. Noise wins long before the end."
          },
          {
            "text": "Grover, because 12 qubits are few enough for it to need only two or three iterations.",
            "why": "Iterations grow with √N, and here N = 2¹² = 4,096. With two best bitstrings it takes about 35."
          }
        ]
      },
      "a": "QAOA's depth is set by the number of layers you pick, so it can stay inside what the device can run, and the classical optimizer absorbs some of the noise. Grover over 4,096 bitstrings needs dozens of iterations of a deep oracle, about 35 when the best cut and its mirror image are the only two winners. A noisy device does not survive that much depth.",
      "review": "03-algorithms#variational-algorithms-and-qaoa"
    }
  ]
}
```

---

## Hands-On Exercises

1. **`notebooks/01-deutsch-jozsa.ipynb`** — Implement the Deutsch-Jozsa algorithm for n=3 qubits. Build constant and balanced oracles. Verify single-query determination. Compare to classical query complexity.

2. **`notebooks/02-grovers-search.ipynb`** — Implement Grover's algorithm for n=3 (search space of 8). Build custom oracles. Plot success probability vs. iteration count. Observe the optimal number of iterations.

3. **`notebooks/03-qft.ipynb`** — Build the QFT circuit from scratch (Hadamards + controlled rotations + swaps). Verify it transforms computational basis states correctly. Compare output to numpy FFT.

4. **`notebooks/04-qpe.ipynb`** — Implement QPE to estimate the phase of a T gate (should give phi = 1/8). Explore precision vs. ancilla qubit count. Connect to eigenvalue estimation.

5. **`notebooks/05-qaoa-maxcut.ipynb`** — Define a MaxCut problem on a small graph. Build the QAOA circuit (p=1 and p=2). Grid-search gamma and beta with NumPy (COBYLA wrappers are in `scripts/variational_utils.py`). Visualize the energy landscape.

6. **`notebooks/06-amplitude-estimation.ipynb`** — Implement basic amplitude estimation. Compare convergence rate to classical Monte Carlo. Apply to a toy financial pricing example.

**Scripts:**
- `scripts/oracles.py` — Reusable functions to build oracle circuits (constant, balanced, marking)
- `scripts/variational_utils.py` — Classical optimizer wrappers (COBYLA, SPSA) with per-iteration history and callbacks

## Where this goes next

You now have the algorithmic toolkit: oracles and amplitude amplification, the Fourier transform
and phase estimation, and the variational loop. The next two modules specialize it. **`04-quantum-ml`**
builds variational circuits into machine-learning models — encodings, quantum kernels, and
variational classifiers — and **`05-quantum-chemistry`** turns phase estimation and the variational
method onto molecules, computing ground-state energies with VQE.

---

## References

### AWS Documentation
- [Amazon Braket algorithm examples](https://github.com/amazon-braket/amazon-braket-examples/tree/main/examples/quantum_algorithms) — Official notebook examples for Grover's, QFT, QPE
- [Running circuits with OpenQASM 3.0](https://docs.aws.amazon.com/braket/latest/developerguide/braket-openqasm.html) — Alternative circuit specification format
- [Hybrid quantum algorithms on Braket](https://docs.aws.amazon.com/braket/latest/developerguide/braket-jobs.html) — Running QAOA/VQE as hybrid jobs

### Video Resources
- [Quantum Algorithms — IBM Qiskit Summer School 2020](https://www.youtube.com/watch?v=VPfQMh4uxEM) — Abe Asfaw, 90 min, covers Deutsch-Jozsa through Grover's with proofs
- [Grover's Algorithm Visualized](https://www.youtube.com/watch?v=ePr2MgQkqL0) — 3Blue1Brown-style visualization, 20 min, geometric intuition for amplitude amplification
- [Quantum Fourier Transform — Qiskit](https://www.youtube.com/watch?v=lOKq3rTrTjM) — Julien Gacon, 30 min, step-by-step QFT construction
- [QAOA Explained — Musty Thoughts](https://www.youtube.com/watch?v=AOKM9BkweVU) — Michal Stechly, 25 min, intuitive QAOA explanation with MaxCut
- [Variational Quantum Algorithms — AWS re:Invent 2022](https://www.youtube.com/watch?v=3KVqpRQjr5o) — AWS Braket team, 45 min, VQE and QAOA on Braket with code
- [Quantum Phase Estimation — Minutephysics](https://www.youtube.com/watch?v=5kcoaanYyZw) — 12 min, clear visual walkthrough of QPE circuit

### Papers & Further Reading
- [A fast quantum mechanical algorithm for database search (Grover, 1996)](https://arxiv.org/abs/quant-ph/9605043) — The original Grover's paper
- [Quantum Approximate Optimization Algorithm (Farhi et al., 2014)](https://arxiv.org/abs/1411.4028) — QAOA original paper
- [Quantum Computation by Adiabatic Evolution (Farhi et al., 2000)](https://arxiv.org/abs/quant-ph/0001106) — Theoretical foundation connecting to QAOA
- [Variational Quantum Eigensolver review (Tilly et al., 2022)](https://arxiv.org/abs/2111.05176) — Comprehensive review of variational approaches
