# Prerequisites: From Zero to Ready-for-Quantum

This is the on-ramp module. If you have **no quantum background**, start here. By the end
of this module you will have the math, code, and intuition you need to start
[01-foundations](../01-foundations/GUIDE.md) without getting lost in notation.

If you already feel comfortable with complex numbers, vectors, matrices, NumPy, basic
probability, and the idea of a qubit as a unit vector in C^2, you can skip to
[01-foundations](../01-foundations/GUIDE.md). Check first with the
[placement quiz](#placement-quiz) at the end of this lesson. It has ten questions, and seven
right means you are ready.

Going the other way: this module moves quickly through matrices, and by notebook 02 it
assumes you can already multiply two of them by hand and say why `A @ B` and `B @ A`
differ. If that is not yet true, spend a few hours in
[00-linear-algebra](../00-linear-algebra/GUIDE.md) first. It starts at solving two
equations on paper and ends exactly where this module begins.

## Learning Objectives

After completing this section, you will be able to:

- Use Python and NumPy to manipulate vectors, matrices, and complex numbers fluently
- Read and write Dirac (bra-ket) notation and translate it to NumPy code on sight
- Explain in plain English what a qubit is, what superposition is, and what measurement does
- Compute inner products, tensor products, and decide whether a matrix is unitary
- Reason about probabilities, sampling, and the Born rule before any quantum machinery is introduced
- Visualize single-qubit states on the Bloch sphere and predict measurement outcomes

## Prerequisites for this prerequisites module

- High-school algebra
- Comfort running Python (you do not need to be an expert)
- A web browser. To work on your own machine instead, a laptop that can run
  `pip install numpy matplotlib jupyterlab`

**You do NOT need:** AWS credentials, an AWS account, Docker, or any quantum SDK to
complete this module. Everything runs in NumPy, in your browser or on your own machine.

## How this module is different from the rest of the curriculum

The rest of the repo assumes you can read `|psi> = alpha|0> + beta|1>` and know what
"unitary" means. This module assumes you cannot, and teaches both. Every formal symbol is
introduced in plain English first, then translated into NumPy code, and only then written
in mathematical notation.

Notebook 1 is laid out in exactly this shape. The others are organized by topic, and
every one ends with the same self-check:

1. **Plain English** — the idea, no math
2. **Code first** — the idea in NumPy
3. **Notation** — the formal symbols, mapped one-to-one back to the code
4. **Self-check** — three short exercises with answers in the companion solution cells

---

## Setup (nothing to install)

Nothing to install: each notebook opens in your browser. Start with
[Python & NumPy Warm-Up](notebooks/01-python-numpy-warmup.ipynb), the first notebook. The
list at the end of this lesson opens the rest, and the exercise checks run in the same tab.

<details>
<summary>Prefer your own machine?</summary>

Clone the course and set up a virtual environment from its root:

```bash
git clone https://github.com/QDev-Inc/quantum-computing.git
cd quantum-computing
python -m venv .venv
source .venv/bin/activate    # on Windows: .venv\Scripts\activate
pip install numpy matplotlib jupyterlab ipywidgets
pip install -e . --no-deps   # puts the course's own lib/ on the path; installs nothing else
jupyter lab 00-prereqs/notebooks
```

The `pip install -e .` line makes the repo's own `lib/` importable: the exercise checks
live there, and without it every check cell stops on `No module named 'lib'`. No
`make setup`, no AWS credentials, no IAM roles. Those come later in `02-hardware`.

</details>

---

## Concepts

This module covers six tightly scoped topics. Each maps to one notebook.

### 1. Python and NumPy warm-up

The whole quantum stack is built on linear algebra, and the whole linear algebra stack
in this repo is built on NumPy. Before we touch a single qubit you need to be able to:

- Create vectors and matrices with `np.array`
- Multiply them with `@`
- Take dot products, norms, conjugates, and transposes
- Build block matrices and tensor (Kronecker) products with `np.kron`
- Work with complex numbers using Python's built-in `1j`

If those names already feel routine, skim the first notebook and move on.

### 2. Linear algebra for quantum

You need a working memory of five things:

- **Vectors** — ordered lists of complex numbers. A qubit state is a 2-vector. An n-qubit
  state is a 2^n-vector.
- **Inner product** `<a|b>` — measures overlap between two states. Zero means orthogonal.
- **Norm** — the length of a vector. Quantum states always have norm 1.
- **Unitary matrix** — a matrix `U` such that `U† U = I`. Unitary matrices preserve norm,
  which is why every quantum gate is unitary.
- **Tensor product** `⊗` — how you build multi-qubit states out of single-qubit ones.

```qcard
{"id":"prereq-unitary-1","prompt":"Which of these matrices are unitary, so they could be a gate on one qubit? Select every one that is.","check":{"type":"multi","options":[{"text":"`[[0, 1], [1, 0]]`","correct":true},{"text":"`[[1, 0], [0, 1j]]`","correct":true},{"text":"`[[1, 1], [1, -1]]`","why":"Here `U† U` is `2I`, so every vector comes out √2 times too long. Dividing the matrix by √2 would make it unitary."},{"text":"`[[1, 1], [0, 1]]`","why":"It turns `[0, 1]`, of length 1, into `[1, 1]`, of length √2. A unitary matrix never changes a length."},{"text":"`[[2, 0], [0, 0.5]]`","why":"It doubles the first amplitude and halves the second. `[1, 0]` comes out with length 2."}]},"answer":"A matrix is unitary when `U† U = I`, its conjugate transpose times itself. It then keeps the norm of every vector, and every gate must do that because quantum states always have norm 1. An entry of `1j` is fine, since the conjugate transpose turns it into `-1j` and `-1j * 1j` is 1."}
```

You do NOT need eigenvalues, determinants, or rank for this module. They show up later
in `03-algorithms` and we will introduce them there.

### 3. Probability and measurement (no quantum yet)

Quantum measurement is probabilistic. Before you can understand the Born rule you need to
be fluent in classical probability:

- A probability distribution assigns non-negative numbers summing to 1 across outcomes
- "Sampling" means drawing a random outcome according to that distribution
- The empirical distribution from N samples converges to the true distribution as N grows
- An **expectation value** is a weighted average over a distribution

We will simulate weighted coin flips in NumPy until this feels obvious. Then in the next
notebook we will reinterpret quantum measurement as nothing more than sampling from a
distribution computed from a state vector.

Here is that reinterpretation in miniature, one section early. The observable `Z` is just a
scoring rule: outcome `0` scores `+1`, outcome `1` scores `-1`, and the expectation value is
the weighted average of those scores. A qubit nobody has touched gives outcome `0` every
single time — so this average takes no computing at all. Commit to it:

```qexpect
{
  "id": "prereq-expect-certain-1",
  "prompt": "A fresh qubit starts in |0⟩ and nothing touches it (the circuit applies only the identity). The observable Z scores outcome 0 as +1 and outcome 1 as −1. What is the expectation value ⟨Z⟩?",
  "program": "I 0",
  "observable": "Z 0",
  "hint": "An expectation value is a weighted average: (+1)·P(0) + (−1)·P(1). Here the distribution is certain — P(0) = 1, P(1) = 0 — so the average equals the only score ever produced. Certainty is the one case where the long-run average and a single sample agree."
}
```

### 4. What is a qubit, in words

Most introductions jump straight to `|psi> = alpha|0> + beta|1>` and lose people. We will
not. The progression is:

1. A classical bit is a coin lying flat: heads or tails.
2. A qubit is a coin that has been **spun**: it has a direction it is leaning, but you
   only ever see heads or tails when you stop it (measure).
3. The "direction it is leaning" is captured by two complex numbers `(alpha, beta)`.
4. The probability of seeing heads when you stop the spin is `|alpha|^2`.

```qcard
{"id":"prereq-born-rule-1","prompt":"A qubit has amplitudes `(-0.6, 0.8)`. What is the probability of measuring heads, the `|0>` outcome?","check":{"type":"number","fields":[{"label":"P(0)","answer":0.36,"tolerance":0.005}],"misses":[{"values":[-0.6],"why":"That is the amplitude. A probability is never negative, and you get it from the square of the amplitude's magnitude."},{"values":[0.6],"why":"That is the magnitude of the amplitude. It still has to be squared."},{"values":[0.64],"why":"That is the probability of tails, from the second amplitude."},{"values":[-0.36],"why":"Squaring removes the minus sign, and a probability is never negative."}]},"answer":"The probability of `|0>` is `|alpha|^2`, the squared magnitude of the first amplitude. Here that is 0.6² = 0.36, and the minus sign makes no difference. The other outcome has probability 0.8² = 0.64, and the two add up to 1."}
```

That is it. The rest of the module builds the math machinery to make this precise. The
intuition stays the same all the way to the end of the curriculum.

One move is available before any spinning, and classical intuition already covers it: the
gate `X` flips the coin over without spinning it. The coin starts heads-up, `|0>`. Predict
what stopping it reads:

```qpredict
{
  "id": "prereq-predict-flip-1",
  "prompt": "A qubit starts as the coin lying heads-up: |0⟩. The gate X flips it over without spinning it. Which outcome does measurement read?",
  "program": "X 0",
  "mode": "top-outcome",
  "hint": "X swaps the two amplitudes: (1, 0) becomes (0, 1). All the probability now sits on the |1⟩ outcome — no randomness involved, because a flipped coin is still a definite coin."
}
```

Reading someone else's flip is one thing; writing it is another. This is your first circuit
— one gate, one line:

```qchallenge
{
  "id": "prereq-challenge-flip-1",
  "prompt": "Prepare |1⟩ — the coin lying tails-up — starting from |0⟩.",
  "qubits": 1,
  "target": { "program": "X 0" },
  "allowedGates": ["X"],
  "hints": [
    "Look at your circuit's bars: where is the weight, and where should it be? The only qubit here is qubit 0.",
    "You only have the flip. A single X turns the amplitudes (1, 0) into (0, 1), which is exactly |1⟩ — one line is enough."
  ]
}
```

Before you watch a spin, commit to a graded prediction of which faces a spun coin can land
on:

```qpredict
{
  "id": "prereq-predict-spun-coin-1",
  "prompt": "Spin the coin: apply H to a qubit starting in |0⟩. Which measurement outcomes have nonzero probability?",
  "program": "H 0",
  "mode": "nonzero-states",
  "hint": "H turns the amplitudes (1, 0) into (1/√2, 1/√2). Both amplitudes are nonzero, so both outcomes can happen — each with probability |1/√2|² = 1/2. A spun coin can land either way."
}
```

Now watch the spin happen. Below, qubit 0 starts as the coin lying flat — `|0>`, heads-up with
certainty. Apply a Hadamard (`H`) and it becomes the perfectly balanced spin `|+>`. This is the
whole story of section 4 in one gate — read the probabilities for yourself.

```qsim
qubits 1
H 0
```

### 5. Dirac notation, decoded

Dirac notation is just compact NumPy. We will build a one-to-one translation table:

| Dirac | NumPy | Plain English |
|---|---|---|
| `|0>` | `np.array([1, 0])` | The "zero" state |
| `|1>` | `np.array([0, 1])` | The "one" state |
| `<psi|` | `psi.conj()` (as a row) | The "bra" — the conjugate-transpose of a ket |
| `<a|b>` | `a.conj() @ b` | Inner product (a complex number) |
| `|a><b|` | `np.outer(a, b.conj())` | Outer product (a matrix) |
| `|a> ⊗ |b>` | `np.kron(a, b)` | Tensor product (a longer vector) |
| `U|psi>` | `U @ psi` | Apply a gate |

```qcard
{"id":"prereq-inner-product-1","prompt":"`a = np.array([1, 2j])` and `b = np.array([3, 1])`. What is the inner product `<a|b>`? Give the real part and the imaginary part, the number that multiplies `1j`.","check":{"type":"number","fields":[{"label":"Real part","answer":3,"tolerance":0},{"label":"Imaginary part","answer":-2,"tolerance":0}],"misses":[{"values":[3,2],"why":"The vector in the bra has to be conjugated, so its `2j` becomes `-2j`. That vector is `a`, the one on the left."}]},"answer":"In NumPy, `<a|b>` is `a.conj() @ b`. The conjugate of `a` is `[1, -2j]`, so the result is `1*3 + (-2j)*1 = 3 - 2j`. An inner product is always a single complex number."}
```

One sandwich built from that table deserves special billing: `<psi|Z|psi>` — bra, matrix,
ket — is how every expectation value in quantum mechanics is written, and it is nothing but
`psi.conj() @ Z @ psi`, with `Z = np.array([[1, 0], [0, -1]])`. Evaluate it for the flipped
coin:

```qexpect
{
  "id": "prereq-expect-sandwich-1",
  "prompt": "Evaluate the sandwich ⟨ψ|Z|ψ⟩ for |ψ⟩ = |1⟩, prepared by applying X to |0⟩. Z scores outcome 0 as +1 and outcome 1 as −1. What is the expectation value?",
  "program": "X 0",
  "observable": "Z 0",
  "hint": "In NumPy this is psi.conj() @ Z @ psi with psi = [0, 1]. Z flips the sign of the |1⟩ amplitude, so Z|ψ⟩ = −|ψ⟩ and the inner product gives −1 — the mirror image of ⟨0|Z|0⟩ = +1. Both are certainties, sitting at opposite ends of the scale."
}
```

By the end of this notebook you will read `<0|H|+>` and immediately reach for
`zero.conj() @ H @ plus` without thinking.

That expression is worth a prediction of its own. Read it right to left: start in `|+>`,
apply `H`, then ask how much of the result is `|0>`. `|+>` is itself `H` applied to `|0>`, so
the question is what two Hadamards in a row do. Run the sequence in your head, then commit:

```qpredict
{
  "id": "prereq-predict-double-h-1",
  "prompt": "Apply H twice in a row to a qubit starting in |0⟩. Which single outcome does measurement read?",
  "program": "H 0\nH 0",
  "mode": "top-outcome",
  "hint": "The first H makes |+⟩ = (|0⟩ + |1⟩)/√2; the second sends |+⟩ straight back to |0⟩ — that is exactly what ⟨0|H|+⟩ = 1 says. H is its own inverse, so the result is outcome 0 with certainty, not a second 50/50 spin."
}
```

### 6. Bloch-sphere playground

The Bloch sphere is the standard mental model for a single qubit. We will make it
interactive: drag `theta` and `phi` sliders, watch the state update, and watch the predicted
measurement probabilities update.

This notebook is where intuition consolidates. If you walk away believing that

- the north pole is `|0>`
- the south pole is `|1>`
- the equator is "maximum superposition"
- rotations on the sphere are exactly what gates do

```qcard
{"id":"prereq-bloch-poles-1","prompt":"Which of these states sit on the equator of the Bloch sphere? Select every one that does.","check":{"type":"multi","options":[{"text":"`(|0> + |1>)/√2`","correct":true},{"text":"`(|0> - 1j|1>)/√2`","correct":true},{"text":"`0.6|0> + 0.8|1>`","why":"It is a superposition, but outcome 1 is more likely, 0.64 against 0.36. The arrow points below the equator."},{"text":"`|1>`","why":"This is the south pole. Its outcome is certain, so it is as far from equal odds as a state can be."}]},"answer":"The equator holds the states with equal odds, where both amplitudes have magnitude 1/√2. The phase of the second amplitude, such as a minus sign or a `1j`, only decides where along the equator the arrow points. The north pole is `|0>` and the south pole is `|1>`."}
```

Prove the second of those poles to yourself. On the sphere, the flip gate `X` is a
half-turn that carries the north pole to the south pole. Drive the vector there and check
your placement:

```qblochtarget
{
  "id": "prereq-bloch-south-1",
  "prompt": "Drive the Bloch vector to the south pole — |1⟩, the state X prepares from |0⟩.",
  "target": { "program": "X 0" },
  "toleranceDeg": 5,
  "hint": "The polar angle θ measures how far the arrow has tilted away from |0⟩ at the north pole. The south pole is all the way down: θ = π — and φ does not matter, because every meridian meets at a pole."
}
```

Drag $\theta$ below and watch the Bloch vector swing from the north pole ($\ket{0}$) toward the equator — this is exactly what $R_y(\theta)$ does. Drag the sphere itself to rotate your view, or press play to sweep the rotation:

```qscrub
qubits 1
RY 0 theta
```

Stop that sweep at $\theta = \pi/2$ and the arrow rests on the equator — the exact state
the Hadamard produced back in section 4. Land on it precisely:

```qblochtarget
{
  "id": "prereq-bloch-equator-1",
  "prompt": "Drive the Bloch vector to |+⟩ = (|0⟩ + |1⟩)/√2 — the equator point where the spun coin from section 4 lives.",
  "target": { "program": "H 0" },
  "toleranceDeg": 5,
  "hint": "Maximum superposition means equal odds, which pins the arrow to the equator: θ = π/2. The plus sign picks the meridian: φ = 0, pointing along the +X axis."
}
```

Gates do not have to go all the way to a pole or the equator — any tilt of the arrow is a
legal state. Dial a partial rotation:

```qblochtarget
{
  "id": "prereq-bloch-angle-1",
  "prompt": "Place the state RY(π/3) prepares from |0⟩: one third of the way to the south pole, where P(0) = 3/4.",
  "target": { "program": "RY 0 1.0472" },
  "toleranceDeg": 5,
  "hint": "RY(θ) tilts the arrow θ radians away from the north pole in the φ = 0 plane, so set θ = π/3 and leave φ = 0. Mind the halving trap: P(0) = cos²(θ/2) = cos²(π/6) = 3/4, not cos²(π/3)."
}
```

…then you are ready for `01-foundations`.

Here is the handoff. Everything in this module taught you to **describe** a qubit: to write
its state, read off its probabilities, and find it on the sphere. `01-foundations` hands you
the **verbs** — how to *act* on that state with gates, *combine* two qubits into one
inseparable whole, and *read* the answer back out as a measurement. Same spun coin you met
here, now set in motion.

One capstone before you go. The Placement Quiz below asks you to tell `|+>` and `|->`
apart; here you build the `|->` half of that pair. The starter spins the coin the
plain way and lands on `|+>` — your job is to work the minus sign in:

```qchallenge
{
  "id": "prereq-challenge-minus-1",
  "prompt": "Prepare |−⟩ = (|0⟩ − |1⟩)/√2 — the spun coin whose minus sign measurement alone cannot see. The starter lands on |+⟩; fix it.",
  "qubits": 1,
  "target": { "program": "X 0\nH 0" },
  "starter": "H 0",
  "allowedGates": ["X", "H"],
  "hints": [
    "Your bars may already match the target: |+⟩ and |−⟩ measure the same. Compare the signs in the two state lines, and ask which starting state would produce a minus sign.",
    "Order matters: adding X after H gets you nowhere, because X leaves |+⟩ unchanged. Flip first, then spin — H applied to |1⟩ puts the minus sign on the |1⟩ amplitude: (|0⟩ − |1⟩)/√2."
  ]
}
```

---

## Hands-On Exercises

Complete these notebooks in order. Each takes 20-40 minutes.

1. **`notebooks/01-python-numpy-warmup.ipynb`** — Vectors, matrices, complex numbers,
   `np.kron`, `@`. All in NumPy, no quantum yet.

2. **`notebooks/02-linear-algebra-for-quantum.ipynb`** — Inner products, norms,
   conjugate transpose, unitarity check, tensor products. Verify properties numerically.

3. **`notebooks/03-probability-and-measurement.ipynb`** — Probability distributions,
   sampling, expectation values, law of large numbers. The Born rule is teased at the end.

   **`notebooks/03b-complex-numbers.ipynb`** — Complex numbers from the one rule
   `i² = −1`: arithmetic, magnitude and phase, Euler's formula, and why a phase is
   invisible to one measurement but decides what happens when amplitudes add. Do it
   between notebooks 3 and 4.

4. **`notebooks/04-what-is-a-qubit.ipynb`** — The spinning-coin metaphor, then the
   formal definition. Build `|0>`, `|1>`, `|+>`, `|->` as NumPy arrays. Compute their
   measurement probabilities by hand.

5. **`notebooks/05-dirac-notation-decoded.ipynb`** — The full Dirac-to-NumPy translation
   table, with every line of notation cross-validated by code. Includes a "Rosetta stone"
   reference card at the end.

6. **`notebooks/06-bloch-sphere-playground.ipynb`** — Interactive Bloch sphere. Sliders
   for `theta` and `phi`, live probability bars.

**Scripts:**

- `scripts/check_prereqs.py` — Run from terminal: `python 00-prereqs/scripts/check_prereqs.py`
  to verify your environment has NumPy, Matplotlib, JupyterLab, and ipywidgets installed,
  and that you are on Python 3.10 or newer.

---

## Self-Assessment

When you finish, take the **Placement Quiz** at the end of this GUIDE without looking
anything up. Seven right out of ten means you are ready for `01-foundations`. With fewer,
go back to the chapters your missed questions link to and replay their notebooks first.

By now you can do these, and the quiz tests several of them:

- You can write a 2x2 unitary matrix in NumPy and verify `U† U = I` in two lines
- You can compute the probability of measuring `|0>` from a state vector in your head
  (it is `|alpha|^2` where `alpha` is the first amplitude)
- You can translate `<0|H|+>` into NumPy without pausing
- You can explain in one sentence why measurement is probabilistic
- You can draw `|+>` on a Bloch sphere

When the quiz says you can start at Computing Foundations, go on to [01-foundations](../01-foundations/GUIDE.md).

---

## References

### Visual and intuition-first

- [Quantum Country](https://quantum.country/qcvc) — Andy Matuschak and Michael Nielsen's
  spaced-repetition essay. The single best zero-to-quantum web resource.
- [3Blue1Brown — Essence of Linear Algebra](https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab) — Visual linear algebra. Watch episodes 1-9 before notebook 02.
- [Bloch Sphere Visualization](https://www.youtube.com/watch?v=vUVkS1XZVCg) — Looking Glass Universe, 12 min, intuitive Bloch-sphere explanation.

### Math foundations

- [Khan Academy — Linear Algebra](https://www.khanacademy.org/math/linear-algebra) — Free, paced, with practice problems. Vectors and matrices sections are enough.
- [Khan Academy — Probability](https://www.khanacademy.org/math/statistics-probability/probability-library) — Distributions, expected value, sampling.

### Going further (after this module)

- [Qiskit Textbook: Linear Algebra](https://learning.quantum.ibm.com/course/basics-of-quantum-information/single-systems) — Interactive companion, covers the same material with quantum framing.
- [Nielsen & Chuang, Chapter 2](https://www.cambridge.org/highereducation/books/quantum-computation-and-quantum-information/01E10196D0A682A6AEFFEA52D53BE9AE) — The canonical reference. Read after this module, not before.

---

## Placement Quiz

Ten questions that tell you where to start. Seven right means you are ready for
`01-foundations`. Pick or type each answer without looking anything up. The site marks it,
says why, counts your score and tells you where to go next, and every question you miss
links to the chapter that teaches it.

If you do not know one, say "I don't know". It is an honest answer, and it counts as a miss.
Every question comes back for review later, and a miss comes back sooner.

```quiz
{
  "questions": [
    {
      "id": "prereq-numpy-matmul-vs-elementwise",
      "q": "`M = np.array([[1, 2], [3, 4]])` and `v = np.array([10, 1])`. Which line applies the matrix `M` to the vector `v`, and what does it return?",
      "hint": "One operator pairs entries by position and adds nothing. The other walks each row of `M` along `v` and adds the products. Work out that second result by hand.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`M @ v`, which returns `[12, 34]`",
            "correct": true
          },
          {
            "text": "`M * v`, which returns `[12, 34]`",
            "why": "The numbers are right for `M` applied to `v`, but `*` multiplies entry by entry and never adds. It returns a 2-by-2 grid."
          },
          {
            "text": "`M @ v`, which returns `[13, 24]`",
            "why": "The operator is right. Those numbers come from walking the columns of `M` against `v`, and the rule uses its rows."
          },
          {
            "text": "`M * v`, which returns `[[10, 2], [30, 4]]`",
            "why": "`*` does return that grid, but the products were never added. A matrix applied to a vector gives a vector."
          }
        ]
      },
      "a": "`@` is matrix multiplication, so the entries are `1*10 + 2*1 = 12` and `3*10 + 4*1 = 34`. `*` multiplies entry by entry and returns the grid `[[10, 2], [30, 4]]`. It raises no error, so nothing warns you if you type the wrong one.",
      "review": "00-prereqs#1-python-and-numpy-warm-up"
    },
    {
      "id": "prereq-conj-transpose",
      "q": "`M = [[1, 2+1j], [3j, 4]]`. What is `M†`, its conjugate transpose?",
      "hint": "It is two operations, in either order. One changes only the imaginary parts, and the other changes only the positions.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`[[1, -3j], [2-1j, 4]]`",
            "correct": true
          },
          {
            "text": "`[[1, 3j], [2+1j, 4]]`",
            "why": "This is `M.T`. The rows became columns, but the imaginary parts kept their signs."
          },
          {
            "text": "`[[1, 2-1j], [-3j, 4]]`",
            "why": "This is `M.conj()`. The signs changed, but every entry stayed in its place."
          },
          {
            "text": "`[[1, -3j], [-2-1j, 4]]`",
            "why": "The conjugate changes only the sign of the imaginary part. The real part 2 stays positive."
          }
        ]
      },
      "a": "In NumPy it is `M.conj().T`. The conjugate turns `2+1j` into `2-1j` and `3j` into `-3j`, and the transpose swaps their two positions. On a complex matrix `.T` alone is a common mistake.",
      "review": "00-prereqs#1-python-and-numpy-warm-up"
    },
    {
      "id": "prereq-unitary-property",
      "q": "`c` is a positive number, and `U = c * [[3, 4], [4, -3]]` is unitary. What is `c`?",
      "hint": "Write down the condition for a unitary matrix, with its conjugate transpose and the identity. Then look at how long each column of `[[3, 4], [4, -3]]` is.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "c",
            "answer": 0.2,
            "tolerance": 0.005
          }
        ],
        "misses": [
          {
            "values": [
              0.04
            ],
            "why": "`U† U` contains `c` twice, once from each factor. That makes `c²` equal to 1/25, so take the square root."
          },
          {
            "values": [
              0.142857
            ],
            "why": "You divided by 3 + 4. The length of a column is the square root of 3² + 4²."
          },
          {
            "values": [
              5
            ],
            "why": "5 is the length of each column. You have to divide by it to bring the length down to 1."
          }
        ]
      },
      "a": "A matrix is unitary when `U† U = I`. For `[[3, 4], [4, -3]]` that product is `25 I`, and the factor `c` enters it twice, so `c² * 25 = 1` and `c = 1/5`. Every column then has length 1 and the matrix keeps the norm of any state.",
      "review": "00-prereqs#2-linear-algebra-for-quantum"
    },
    {
      "id": "prereq-born-rule-complex-amplitudes",
      "q": "`psi = [(1 + 2j)/3, 2/3]`. What are `P(0)` and `P(1)`? A fraction or two decimals is fine.",
      "hint": "Square the magnitude of each amplitude. The magnitude of `a + bj` is the length of the arrow `(a, b)`. The two probabilities must add up to 1.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "P(0)",
            "answer": 0.5556,
            "tolerance": 0.006
          },
          {
            "label": "P(1)",
            "answer": 0.4444,
            "tolerance": 0.006
          }
        ],
        "misses": [
          {
            "values": [
              1,
              0.4444
            ],
            "why": "You added 1 and 2 before squaring. The squared magnitude of `1 + 2j` is 1² + 2² = 5."
          },
          {
            "values": [
              0.1111,
              0.4444
            ],
            "why": "The imaginary part counts too. The squared magnitude of `1 + 2j` is 1² + 2² = 5."
          },
          {
            "values": [
              0.7454,
              0.6667
            ],
            "why": "Those are the magnitudes of the amplitudes. Square them, and they will add up to 1."
          },
          {
            "values": [
              0.4444,
              0.5556
            ],
            "why": "The two are swapped. The first amplitude belongs to outcome 0."
          }
        ]
      },
      "a": "A probability is the squared magnitude of an amplitude. For `(1 + 2j)/3` that is (1² + 2²)/9 = 5/9, and for `2/3` it is 4/9. They add up to 1, as they must.",
      "review": "00-prereqs#4-what-is-a-qubit-in-words"
    },
    {
      "id": "prereq-dirac-to-numpy-inner-product",
      "q": "`a` and `b` are single-qubit states with complex amplitudes, and `U` is a gate. Which NumPy line computes `<a|U|b>`?",
      "hint": "Translate the symbols one at a time with the table in section 5. Decide which of the two vectors is the bra, and what a bra does to its amplitudes.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`a.conj() @ U @ b`",
            "correct": true
          },
          {
            "text": "`a @ U @ b`",
            "why": "A bra is the conjugate of its vector. Without `.conj()` the result can be wrong as soon as `a` has an imaginary part."
          },
          {
            "text": "`b.conj() @ U @ a`",
            "why": "This is `<b|U|a>`. The bra is the vector written on the left, which is `a`."
          },
          {
            "text": "`a.conj() * U * b`",
            "why": "`*` multiplies entry by entry and returns a 2-by-2 grid. `<a|U|b>` is a single number."
          }
        ]
      },
      "a": "The bra `<a|` becomes `a.conj()`, the gate stays in the middle, the ket `|b>` is just `b`, and each join is an `@`. The result is one complex number. In the same way `<0|H|+>` is `zero.conj() @ H @ plus`, which equals 1.",
      "review": "00-prereqs#5-dirac-notation-decoded"
    },
    {
      "id": "prereq-kronecker-two-qubit",
      "q": "Qubit 0 is in `0.6|0> + 0.8|1>` and qubit 1 is in `|1>`, so the pair is `np.kron([0.6, 0.8], [0, 1])`. What are its four amplitudes? The labels read `|q0 q1>`.",
      "hint": "Each entry of the first vector multiplies a whole copy of the second one, and the copies go one after the other. Qubit 1 is certain, so ask which labels are impossible.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "|00>",
            "answer": 0,
            "tolerance": 0.001
          },
          {
            "label": "|01>",
            "answer": 0.6,
            "tolerance": 0.001
          },
          {
            "label": "|10>",
            "answer": 0,
            "tolerance": 0.001
          },
          {
            "label": "|11>",
            "answer": 0.8,
            "tolerance": 0.001
          }
        ],
        "misses": [
          {
            "values": [
              0,
              0,
              0.6,
              0.8
            ],
            "why": "That is `np.kron([0, 1], [0.6, 0.8])`, with the two qubits swapped. The order of the arguments matters."
          },
          {
            "values": [
              0,
              0.36,
              0,
              0.64
            ],
            "why": "Those are the probabilities. The state vector holds the amplitudes, before squaring."
          }
        ]
      },
      "a": "The result is `[0.6*0, 0.6*1, 0.8*0, 0.8*1]`, which is `[0, 0.6, 0, 0.8]`. Qubit 1 is always 1, so only `|01>` and `|11>` have weight. A state of two qubits needs four amplitudes, in the order `|00>`, `|01>`, `|10>`, `|11>`.",
      "review": "00-prereqs#2-linear-algebra-for-quantum"
    },
    {
      "id": "prereq-bloch-plus-minus",
      "q": "On the Bloch sphere, `θ` is measured down from the north pole and `φ` around the equator, starting at `|+>`. Which angles give `|->`? Answer in degrees, with `φ` from 0 up to 360.",
      "hint": "Write `|->` as a sum of `|0>` and `|1>`. The odds of the two outcomes fix `θ`, and the sign in front of `|1>` fixes `φ`.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "θ (degrees)",
            "answer": 90,
            "tolerance": 0
          },
          {
            "label": "φ (degrees)",
            "answer": 180,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              90,
              0
            ],
            "why": "That is `|+>`. The minus sign takes you to the opposite side of the equator."
          },
          {
            "values": [
              180,
              0
            ],
            "why": "`θ = 180` is the south pole, which is `|1>`. `|->` has equal odds, so it sits on the equator."
          },
          {
            "values": [
              90,
              90
            ],
            "why": "That is `(|0> + 1j|1>)/√2`, only halfway to it. A minus sign is a phase of 180 degrees."
          }
        ]
      },
      "a": "`|->` is `(|0> - |1>)/√2`. Its two outcomes are equally likely, so it sits on the equator, at `θ = 90`. The minus sign is a phase of 180 degrees, which puts it on the opposite side from `|+>`. On the X axis, `|+>` is at the positive end and `|->` at the negative end.",
      "review": "00-prereqs#6-bloch-sphere-playground"
    },
    {
      "id": "prereq-bloch-polar-p0",
      "q": "A qubit has `P(0) = 1/4`. What is its polar angle `θ` on the Bloch sphere? Answer in degrees, from 0 to 180.",
      "hint": "`P(0) = cos²(θ/2)`. Work backwards, and remember that the formula uses half of the angle.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "θ (degrees)",
            "answer": 120,
            "tolerance": 0.5
          }
        ],
        "misses": [
          {
            "values": [
              60
            ],
            "why": "That is `θ/2`. Double it to get the angle on the sphere."
          },
          {
            "values": [
              135
            ],
            "why": "That assumes `P(0)` falls in a straight line from pole to pole. It follows `cos²(θ/2)`."
          },
          {
            "values": [
              151
            ],
            "why": "You used `cos(θ/2) = 1/4`. The cosine is squared, so `cos(θ/2)` is 1/2."
          }
        ]
      },
      "a": "`P(0) = cos²(θ/2)`, so `cos(θ/2)` is 1/2, `θ/2` is 60 degrees and `θ` is 120 degrees. The state sits below the equator, which fits because outcome 1 is the more likely one.",
      "review": "00-prereqs#6-bloch-sphere-playground"
    },
    {
      "id": "prereq-plus-minus-same-z-stats",
      "q": "A machine hands you many qubits, all in `|+>` or all in `|->`. How can you find out which?",
      "hint": "Write both states as `(|0> ± |1>)/√2`. Ask what the Born rule does with the sign, and then what each gate you know does to each state.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "Apply `H`, then measure. `|+>` always gives 0 and `|->` always gives 1.",
            "correct": true
          },
          {
            "text": "Measure them all. The minus sign makes outcome 1 less frequent for `|->`.",
            "why": "The probability of outcome 1 is the squared magnitude of its amplitude, and squaring removes the sign. Both states give 1 half the time."
          },
          {
            "text": "Measure each one twice in a row. The sign shows up in the second outcome.",
            "why": "The first measurement leaves the qubit in the state it found, so the second one repeats the same outcome. The sign is already gone."
          },
          {
            "text": "You cannot. A sign between amplitudes never changes the outcome of a circuit.",
            "why": "The sign is invisible to a direct measurement. A gate that combines the two amplitudes turns it into a difference you can measure."
          }
        ]
      },
      "a": "Measured directly, both states give 0 and 1 half the time each, because the Born rule only sees `|alpha|^2` and `|beta|^2` and the sign does not survive the square. `H` is its own inverse, so it turns `|+>` back into `|0>` and `|->` back into `|1>`. Those two give different outcomes every time.",
      "review": "00-prereqs#6-bloch-sphere-playground"
    },
    {
      "id": "prereq-born-rule-sentence",
      "q": "You prepare the state `0.5|0> + beta|1>` 1,000 times and measure each copy once. How many times do you expect outcome 1?",
      "hint": "You do not need `beta` itself. Find the probability of the other outcome first, and remember what the two probabilities add up to.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Times outcome 1",
            "answer": 750,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              500
            ],
            "why": "An amplitude of 0.5 is not a probability of 0.5. The probability is its squared magnitude, 0.25."
          },
          {
            "values": [
              250
            ],
            "why": "That is how often you expect outcome 0. The other copies give 1."
          },
          {
            "values": [
              866
            ],
            "why": "That uses the magnitude of `beta`, about 0.866. The probability is its square."
          }
        ]
      },
      "a": "The Born rule says that measuring `alpha|0> + beta|1>` gives 0 with probability `|alpha|^2` and 1 with probability `|beta|^2`. Here P(0) = 0.5² = 0.25, and the two add up to 1, so P(1) = 0.75. You expect 750 of the 1,000, and a real run lands close to that.",
      "review": "00-prereqs#4-what-is-a-qubit-in-words"
    }
  ],
  "placement": {
    "pass": 7,
    "next": "01-foundations"
  }
}
```
