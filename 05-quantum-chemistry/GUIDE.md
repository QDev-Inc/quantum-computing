# Quantum Chemistry & Biochemistry

Every drug that works, every catalyst that speeds a reaction, every battery that holds a charge comes down to one calculation no classical computer can do exactly: where do the electrons go? Solve that and you can predict chemistry before you ever touch a beaker. This is the application people point to when they say quantum computers will change the world — and it is the one place where a real molecule, hydrogen, collapses neatly onto a single qubit you can watch find its own ground state.

## Learning Objectives

After completing this section, you will be able to:
- Construct molecular Hamiltonians using second quantization
- Map fermionic operators to qubit operators (Jordan-Wigner, Bravyi-Kitaev)
- Implement the Variational Quantum Eigensolver (VQE) for ground state estimation
- Design and compare ansatz circuits (UCCSD, hardware-efficient)
- Select active spaces to reduce qubit requirements for larger molecules
- Understand applications to drug discovery and materials science

## Prerequisites

- Completed: `01-foundations`, `02-hardware`, `03-algorithms` (especially QPE and variational sections)
- Basic chemistry: atomic orbitals, molecular bonds, electron configuration
- Linear algebra: eigenvalue problems, Hermitian operators

---

## The Molecule Problem

Pin the nuclei of a molecule in place and one question decides everything that follows: what is the lowest energy the electrons can settle into, and what does that state look like? That ground-state energy is the molecule's stability. Track how it changes as you stretch a bond and you have a reaction. Compare it between a drug and its target and you have binding affinity. All of chemistry is, at bottom, a search for the bottom of an energy well.

The trouble is that the electrons refuse to be treated one at a time. They repel each other, so each electron's position depends on every other's — and the honest description of that dance is a wavefunction that lives in a space of dimension $2^n$ for $n$ spin-orbitals. Twenty orbitals is already a million-dimensional vector; a hundred is more numbers than there are stars in the observable universe.

Classical chemistry survives by approximating. Density functional theory and coupled cluster are extraordinary engineering, and for most molecules they are close enough. But they lean on the assumption that electrons are only weakly correlated — and that assumption shatters exactly where the interesting chemistry lives: bond-breaking transition states, transition-metal catalysts, the stretched bonds of an enzyme mid-reaction. These are *strongly correlated*, and there the approximations quietly fail.

A quantum computer offers a different bargain. A register of $n$ qubits *is* a $2^n$-dimensional state — the exponential space is not something it has to store, it is something it natively is. Encode a wavefunction of $n$ spin-orbitals into $n$ qubits and the representation cost stops being the problem. What remains is a much narrower question: how do we write a molecule down as something a quantum computer can hold, and how do we coax it toward its ground state?

```qcard
{"id":"chem-qubit-native-space","prompt":"You add 10 spin-orbitals to a molecular model. How many more qubits does the register need, and how many times longer does the vector get that a classical computer needs for the full wavefunction? Give the exact factor.","check":{"type":"number","fields":[{"label":"Extra qubits","answer":10,"tolerance":0},{"label":"Times longer","answer":1024,"tolerance":0}],"misses":[{"values":[10,10],"why":"Each extra spin-orbital doubles the vector. Ten doublings multiply it by 2^10, where adding 10 entries or a factor of 10 would be far too small."},{"values":[10,20],"why":"That is 2 × 10. Each extra spin-orbital doubles the vector again, so the factor is 2 multiplied by itself ten times."},{"values":[10,100],"why":"That is 10². The vector has `2^n` entries, so the number of orbitals sits in the exponent and the base is 2."},{"values":[1024,1024],"why":"The register grows one qubit at a time. Only the classical vector doubles with each spin-orbital."}]},"answer":"One qubit holds one spin-orbital, so 10 more orbitals need 10 more qubits. The full wavefunction has `2^n` amplitudes, so the classical vector grows by 2^10 = 1,024. A register of `n` qubits is a `2^n`-dimensional state, so it holds that space without storing it number by number."}
```

## From Electrons to Operators

Tracking electrons by position is hopeless and, worse, redundant — electrons are identical, so labelling "electron 1 here, electron 2 there" double-counts reality. Second quantization throws the labels away and tracks *occupation* instead: for each spin-orbital, is there an electron in it or not?

```qcard
{"id":"chem-second-quantization-occupation","prompt":"Two electrons sit in four spin-orbitals, at most one in each. How many different configurations does second quantization count?","check":{"type":"number","fields":[{"label":"Configurations","answer":6,"tolerance":0}],"misses":[{"values":[12],"why":"That counts \"electron 1 in A, electron 2 in B\" and the swapped version as two. Electrons are identical, so both are the same configuration."},{"values":[16],"why":"That is every pattern of four filled-or-empty answers, 2^4. It includes patterns with zero, one, three or four electrons, and here there are two."},{"values":[4],"why":"That is the number of places for one electron. With two electrons, count the pairs of filled spin-orbitals."}]},"answer":"Second quantization asks one thing of each spin-orbital: is there an electron in it or not? Two filled out of four gives 6 patterns: 1100, 1010, 1001, 0110, 0101 and 0011. Naming the electrons would give 12 and count each configuration twice, because electrons are identical."}
```

The bookkeeping is done by two operators per orbital $p$ — a creation operator $a_p^\dagger$ that drops an electron into orbital $p$, and an annihilation operator $a_p$ that removes one:

- $a_p^\dagger\ket{0} = \ket{1_p}$ — create an electron in orbital $p$
- $a_p\ket{1_p} = \ket{0}$ — remove it
- $\{a_p, a_q^\dagger\} = \delta_{pq}$ — the anticommutation relation that encodes the Pauli exclusion principle

In this language the entire molecular Hamiltonian — kinetic energy, electron-nucleus attraction, electron-electron repulsion — folds into one compact expression:

$$
H = \sum_{pq} h_{pq}\, a_p^\dagger a_q + \frac{1}{2} \sum_{pqrs} h_{pqrs}\, a_p^\dagger a_q^\dagger a_s a_r
$$

The numbers $h_{pq}$ (one-electron integrals) and $h_{pqrs}$ (two-electron integrals) are pure geometry and basis set — a classical computer grinds them out once from the nuclear positions. What is left is an operator built entirely from $a^\dagger$ and $a$. The only thing standing between this and a quantum circuit is that qubits do not speak fermion.

## Fermions Become Qubits

Qubits and fermions disagree on one crucial point. Swap two electrons and the wavefunction must flip sign — that antisymmetry is what keeps two electrons out of the same state. Qubits have no such rule; flipping qubit 3 is a purely local act that ignores qubits 0 through 2. A fermion-to-qubit mapping exists to smuggle the missing minus signs back in.

The **Jordan-Wigner transformation** is the most direct one. Occupation of orbital $p$ becomes the state of qubit $p$: $\ket{0}$ empty, $\ket{1}$ occupied. But a creation operator cannot be a bare local flip — it has to carry a *Z-string* trailing across every lower-index qubit:

$$
a_p^\dagger = \frac{X_p - i Y_p}{2}\; Z_{p-1} Z_{p-2} \cdots Z_0
$$

That chain of $Z$ operators is the antisymmetry made concrete: it reads the parity of every orbital below $p$ and stamps the right sign on the operation. Toggle the occupation below and watch the string light up:

```qcard
{"id":"chem-jw-z-string","prompt":"A Jordan–Wigner creation operator acts on orbital 5, counting from 0. Orbitals 0, 2 and 3 are occupied, and 1, 4 and 5 are empty. How many `Z` operators does it carry, and what sign do they give together? Enter the sign as 1 or -1.","check":{"type":"number","fields":[{"label":"Z operators","answer":5,"tolerance":0},{"label":"Sign","answer":-1,"tolerance":0}],"misses":[{"values":[5,1],"why":"Each occupied orbital below 5 contributes a −1. There are three of them, and three factors of −1 multiply to −1."},{"values":[3,-1],"why":"The sign is right. The string covers every orbital below 5, and an empty one still carries its `Z`, which reads +1."},{"values":[6,-1],"why":"The sign is right. Qubit 5 itself carries the raising part of the operator, so the `Z`s sit only on the qubits below it."},{"values":[4,-1],"why":"The sign is right. Orbitals are counted from 0, so the ones below 5 are 0, 1, 2, 3 and 4."}]},"answer":"The string puts a `Z` on every orbital below 5, which is 0 to 4, so five of them. A `Z` reads +1 on an empty orbital and −1 on an occupied one, and three occupied orbitals give (−1)³ = −1. That sign is the electrons' antisymmetry. The price is that the operator touches every qubit beneath it, so its Pauli weight grows with the system."}
```

```qjw
{ "modes": 4, "electrons": 2, "mode": 0, "dagger": true }
```

The other half of the dictionary is the states themselves — and it is simpler than the operators. A Hartree-Fock reference is a definite occupation pattern, so preparing it takes nothing but $X$ gates on the occupied orbitals (the Z-strings only contribute a global phase on a basis state). Build the smallest one:

```qchallenge
{
  "id": "chem-hf-reference-1",
  "prompt": "One electron in two spin-orbitals: prepare the Hartree-Fock reference |10⟩ — orbital 0 occupied, orbital 1 empty — using X gates only.",
  "qubits": 2,
  "target": { "program": "X 0" },
  "allowedGates": ["X"],
  "hint": "Under Jordan-Wigner, occupied means flipped: qubit p holds orbital p, so occupying orbital 0 is a single X on qubit 0. The trap is flipping qubit 1 because a little-endian habit puts qubit 0 on the right of |10⟩, handing the leftmost 1 to qubit 1 — read the string left to right, orbital 0 first."
}
```

The mapping is exact but it has a cost: an operator on orbital $p$ now touches every qubit beneath it, so its Pauli weight grows with the system. The **Bravyi-Kitaev transformation** is a cleverer ledger that stores occupation and parity together, trading the linear $Z$-string for operators of weight $O(\log n)$ — less intuitive, but cheaper for large molecules. **Parity mapping** stores cumulative parity directly and, because it makes two symmetries (total electron number and spin) explicit, lets you delete two qubits outright. For the small molecules in this section, Jordan-Wigner is the natural starting point; the others are optimizations you reach for when qubit count bites.

However the ledger is kept, reading it back out is a measurement. Under Jordan-Wigner the number operator is $n_p = (I - Z_p)/2$, which makes $Z_p$ the occupation meter itself: $+1$ on an empty orbital, $-1$ on an occupied one. Create an electron and take the reading:

```qexpect
{
  "id": "chem-jw-number-occupied-1",
  "prompt": "X on qubit 0 creates an electron in orbital 0 — the JW occupied state |1⟩. What is ⟨Z₀⟩, the expectation the number operator n₀ = (I − Z₀)/2 is built from?",
  "program": "X 0",
  "observable": "Z 0",
  "hint": "An occupied orbital is the |1⟩ eigenstate of Z with eigenvalue −1, so every shot reads −1 and the long-run average is exactly −1 — giving n₀ = (1 − (−1))/2 = 1 electron. The trap is +1, which is the empty orbital's reading, or 0, which would mean a half-occupied superposition rather than a definite occupation."
}
```

## The Molecule as a Matrix

Run hydrogen through this pipeline in the minimal STO-3G basis and something concrete falls out: two H atoms, four spin-orbitals, four qubits, and a Hamiltonian that is a weighted sum of fifteen Pauli strings. No approximation has been made beyond the choice of basis: this is the exact electronic structure problem for H2 within STO-3G, rewritten as something a four-qubit device could measure. STO-3G is itself a coarse approximation, so "exact" from here on means exact in this basis, not equal to experiment. The coefficients are physics: stretch the bond and they shift.

```qham
{ "R": 0.75, "tapered": false }
```

Every one of those fifteen strings is estimated the same way: prepare a state, measure the string, average over shots. The $ZZ$ terms are occupation-parity meters — they ask whether two orbitals agree. Put a single electron in a two-orbital pair and commit to the reading:

```qexpect
{
  "id": "chem-zz-parity-1",
  "prompt": "X 1 puts one electron in orbital 1, preparing the two-orbital configuration |01⟩. The Hamiltonian's ZZ terms read occupation parity: what is ⟨Z₀Z₁⟩ in this state?",
  "program": "X 1",
  "observable": "Z 0 Z 1",
  "hint": "Multiply the two occupation meters: orbital 0 is empty (Z₀ reads +1) and orbital 1 is occupied (Z₁ reads −1), so every shot of Z₀Z₁ reads (+1)(−1) = −1. Disagreeing occupations mean odd parity, −1; the trap is +1, which would say the orbitals agree — both empty or both occupied."
}
```

Now the payoff. Those four qubits carry redundancy — the symmetries that parity mapping exposes, together with a third that comes from the molecule's mirror symmetry, mean the real problem is far smaller than it looks. Tapering away the conserved quantities collapses the four-qubit, fifteen-term operator down to a **single qubit** with just three terms:

$$
H_{\text{H}_2} \approx -0.34\, I + 0.78\, Z + 0.18\, X
$$

That is the entire ground-state problem for a hydrogen molecule, living on one qubit. Flip the taper toggle above and watch fifteen terms fold into three. The lesson generalizes: the naive qubit count is almost never the real one, and choosing the right symmetries and active orbitals is the difference between a calculation that fits on today's hardware and one that does not.

None of those terms can be measured until the register holds the state they are meant to probe — and for H2 the reference is fixed by counting: two electrons fill the two lowest spin-orbitals, $\ket{1100}$. The circuit below was meant to prepare exactly that and flipped the wrong orbital. Diagnose it from the state it actually made:

```qdebug
{
  "id": "chem-hf-debug-1",
  "prompt": "This circuit was meant to prepare H2's Hartree-Fock reference |1100⟩ — electrons in the two lowest spin-orbitals — but it produced |1010⟩, a configuration with one electron promoted too high. Fix it.",
  "qubits": 4,
  "broken": { "program": "X 0\nX 2" },
  "target": { "program": "X 0\nX 1" },
  "allowedGates": ["X"],
  "hint": "Hartree-Fock fills from the bottom: orbitals 0 and 1 occupied, 2 and 3 empty. The stray X 2 creates its electron one orbital too high, producing a singly-excited configuration instead of the reference. Move that X down to qubit 1."
}
```

## Minimizing the Energy

We have the molecule as an operator. Finding its ground state means finding the lowest eigenvalue of $H$ — and for anything bigger than a toy, diagonalizing $H$ is exactly the exponential wall we were trying to avoid. The **Variational Quantum Eigensolver** sidesteps it with a single, deep idea from physics: the variational principle. For *any* trial state $\ket{\psi(\theta)}$,

$$
\expval{\psi(\theta)|H|\psi(\theta)} \ge E_{\text{ground}}
$$

The expected energy of any state you can prepare is an upper bound on the true ground energy. The true expectation value never falls below the floor — an optimizer can only get closer to it. (A finite-shot estimate can land below by sampling error.) So VQE turns ground-state finding into optimization: prepare a parameterized state on the quantum computer, measure $\expval{H}$, hand the number to a classical optimizer, adjust $\theta$, repeat. The quantum device does the part it is good at (holding and measuring an exponential state); the classical optimizer does the part it is good at (nudging a few knobs downhill).

```qcard
{"id":"chem-vqe-variational-bound","prompt":"The exact ground energy of a small molecule is −1.137 Hartree. A VQE run that spends 500 shots on each Pauli string reports −1.149. The code is correct and the device is working well. What does that reading tell you?","check":{"type":"choice","options":[{"text":"Shot noise pulled it low, and the trial state's true energy is −1.137 or higher","correct":true},{"text":"The trial state beats the ground state, so −1.149 is the better value for the energy","why":"The ground energy is the lowest expected energy any state can have. No trial state goes below it, however good the ansatz is."},{"text":"The optimizer has converged, so the loop can stop here","why":"One reading below the floor says nothing about convergence. A different angle can read this low by chance too."},{"text":"The bound does not cover this state, because it holds only for the exact ground state","why":"The bound holds for every trial state. It limits the true expected energy, and an average over 500 shots only estimates that."}]},"answer":"For any trial state, the expected energy `⟨ψ|H|ψ⟩` is at or above the ground energy. That is what lets VQE hunt for the ground state by pushing the energy down. The bound is on the true expected value, so an estimate from a finite number of shots can scatter below it."}
```

"Measure $\expval{H}$" hides a bill. A Hamiltonian is a sum of Pauli strings; the identity string is a classical constant that costs nothing, and the naive protocol measures each of the other 14 as its own hardware task (grouping commuting strings can shrink that to about five settings — but price the naive run first):

```qcostestimate
{
  "id": "chem-vqe-cost-1",
  "prompt": "One VQE energy evaluation for four-qubit H2 naively measures each of the Hamiltonian's 14 non-identity Pauli strings as its own IonQ task of 1,000 shots. What does that single evaluation of ⟨H⟩ cost?",
  "provider": "IonQ",
  "shots": 1000,
  "tasks": 14,
  "hint": "Fourteen meters run at once: 14 tasks at {perTask} each, plus {perShot} for every one of the {shots} shots inside each task. The classic slip is pricing one task and forgetting the ×14 — and remember, this buys a single point on the energy landscape; the optimizer will ask for hundreds."
}
```

For tapered H2 the whole landscape fits in one picture. The ansatz is a single rotation $R_Y(\theta)\ket{0}$, the energy is $E(\theta) = c_0 + c_z\cos\theta + c_x\sin\theta$, and the variational floor sits exactly at the minimum of that curve. Drag $\theta$ and try to push the energy below the line — you cannot. Then let the optimizer find the bottom:

```qvqe
{ "R": 0.74 }
```

There is something special about this case worth saying plainly: because a single qubit's ansatz can reach *every* state of that qubit, VQE here is not approximate — it lands exactly on the true ground energy, $-1.137$ Hartree. For larger molecules the ansatz can only cover part of the space, and the gap between the floor and what your circuit can reach becomes the central challenge of the field.

## Drawing a Chemical Bond

One geometry gives one energy. Sweep the geometry and you get chemistry. Move the two hydrogen atoms apart, re-solve at each separation, and the string of ground energies traces the molecule's **potential energy surface** — the curve whose minimum is the equilibrium bond length and whose depth is the energy that holds the molecule together.

```qpes
{ "mark": 0.74 }
```

The minimum sits near $0.74$ Angstrom at $-1.137$ Hartree, and the well is about $0.20$ Hartree deep — that is the bond. But the most instructive feature is the gap between the two curves. Hartree-Fock, the workhorse mean-field method, hugs the exact curve near equilibrium where electrons are weakly correlated. Pull the bond apart and it peels away, rising far above the truth: restricted Hartree-Fock simply cannot describe two atoms drifting toward independent radicals. That widening gap is the **correlation energy**, and it is the precise quantitative statement of why strongly correlated chemistry needs more than mean-field — the exact regime where quantum computers are meant to earn their keep.

There is a circuit-level picture of what those two stretched atoms are sharing. In occupation language, a covalent bond is one electron split across two orbitals — the superposition $(\ket{01} + \ket{10})/\sqrt{2}$ — and under Jordan-Wigner the hopping term $a_0^\dagger a_1 + a_1^\dagger a_0$ that stitches it together becomes $(X_0 X_1 + Y_0 Y_1)/2$. Measure its first half on the shared-electron state:

```qexpect
{
  "id": "chem-hopping-xx-1",
  "prompt": "H 0, CNOT 0 1, X 1 prepares (|01⟩ + |10⟩)/√2 — one electron shared between two orbitals. What is ⟨X₀X₁⟩, the hopping-term expectation, in this state?",
  "program": "H 0\nCNOT 0 1\nX 1",
  "observable": "X 0 X 1",
  "hint": "X₀X₁ swaps the two configurations, |01⟩ ↔ |10⟩, and this state is their symmetric combination — the swap returns it unchanged, so it is a +1 eigenstate and ⟨X₀X₁⟩ = +1. The trap is 0: each qubit alone reads like a coin flip, but the joint readout is perfectly definite — exactly the correlation a bond is made of."
}
```

## Designing the Ansatz

VQE is only as good as the states its ansatz can reach. The trial circuit $U(\theta)$ is the whole ballgame, and there are two philosophies for building it.

Both start from the same place: the Hartree-Fock reference, the mean-field occupation the ansatz then dresses with correlation. Build it once yourself, in real Braket Python — graded by running your code in the browser:

```qchallenge
{
  "id": "chem-hf-ref-py-1",
  "prompt": "Prepare the Hartree-Fock reference for H₂ in the minimal two-orbital picture, in real Braket Python: the occupation state |11⟩, both spin-orbitals filled. Assign your circuit to `circuit`.",
  "qubits": 2,
  "target": { "program": "X 0\nX 1" },
  "starter": "from braket.circuits import Circuit\ncircuit = Circuit()",
  "hint": "The Hartree-Fock reference is a single occupation state — no superposition, no entanglement. Occupied means |1⟩, so flip both qubits from |0⟩ with an X on each to land on |11⟩.",
  "tier": "py"
}
```

**Unitary Coupled Cluster (UCC)** borrows the structure of classical coupled cluster, the gold standard of quantum chemistry. UCCSD builds excitations on top of the Hartree-Fock state:

$$U(\theta) = e^{T - T^\dagger}, \quad T = T_1 + T_2$$

where $T_1$ promotes one electron at a time (singles) and $T_2$ promotes pairs (doubles). It is chemically motivated — every parameter corresponds to a physical excitation — so it searches where the physics is: it is exact for two electrons, as in H2, and a good approximation for larger molecules. The cost is depth: each excitation is a string of CNOTs, and on noisy hardware that depth is expensive.

What a double excitation actually does to the register is worth seeing once in basis states: acting on the H2 reference, $T_2$ moves the *pair* — both electrons leave orbitals 0, 1 and land in orbitals 2, 3 together, leaving a coherent superposition of the two configurations. Trace this doubles-style circuit and commit:

```qpredict
{
  "id": "chem-ucc-double-support-1",
  "prompt": "This circuit applies a doubles-style excitation to four spin-orbitals, superposing the H2 reference with the configuration where both electrons moved up together. Which basis states appear with nonzero probability?",
  "program": "H 0\nCNOT 0 1\nX 2\nCNOT 0 2\nX 3\nCNOT 0 3",
  "mode": "nonzero-states",
  "hint": "Follow qubit 0's two branches. In its 0-branch no CNOT fires, so the X gates fill orbitals 2 and 3: |0011⟩. In its 1-branch CNOT 0 1 fills orbital 1 and the later CNOTs undo both X fills: |1100⟩. The pair moves as one — no configuration with a split pair survives."
}
```

**Hardware-Efficient Ansatz (HEA)** abandons chemical meaning for shallowness: just layers of single-qubit rotations and the entangling gates your device happens to support. A single layer is one rotation followed by one entangler. Drag $\theta$ to sweep the parameter and scrub to watch the two-qubit state evolve — this is the elementary motif VQE's optimizer searches:

```qscrub
qubits 2
RY 0 theta
CNOT 0 1
```

HEA runs on any topology and stays shallow, but it pays for it: it can wander into regions with no chemical relevance, and stacking layers invites the barren plateaus from the previous module. **ADAPT-VQE** splits the difference — it grows the ansatz one operator at a time, each round adding whichever excitation has the steepest energy gradient. It spends more measurements during optimization but ends with a compact, problem-specific circuit. The choice among them is the recurring NISQ trade-off: accuracy against depth against trainability.

"No chemical relevance" has a concrete face. A molecule has a fixed electron count, but nothing in a hardware-efficient layer knows that — a bare Hadamard on an orbital qubit happily superposes *different numbers of electrons*. Predict where this HEA-style fragment puts its amplitude:

```qpredict
{
  "id": "chem-hea-number-leak-1",
  "prompt": "An HEA-style fragment: X occupies orbital 0, then H acts on orbital 1. Which two-orbital basis states appear with nonzero probability?",
  "program": "X 0\nH 1",
  "mode": "nonzero-states",
  "hint": "X pins orbital 0 at occupied; H splits orbital 1 evenly between empty and occupied. The support is |10⟩ and |11⟩ — one branch holds one electron, the other two. A molecule cannot superpose electron numbers, and this is exactly how an unconstrained ansatz wanders out of chemistry."
}
```

## Scaling Up: Basis Sets and Active Space

Two knobs decide how big the problem gets. The **basis set** is how finely you approximate each atomic orbital with Gaussian functions: STO-3G is minimal and fast but crude (it is what produced the H2 curve above, and why that curve is qualitatively right but quantitatively loose); 6-31G splits the valence shell; cc-pVDZ and cc-pVTZ climb a systematic ladder toward the basis-set limit. Richer basis means more orbitals — and more orbitals means more qubits.

The **active space** is how you cope when the full count is hopeless. You cannot put all eighty spin-orbitals of a medium molecule on a quantum computer, but you do not have to. Run a cheap classical Hartree-Fock to get the molecular orbitals, keep only the handful near the Fermi level where the action is, freeze the rest into an averaged background, and hand just that active window to VQE. A molecule with 20 electrons in 40 orbitals nominally needs 80 qubits; an active space of 4 electrons in 4 orbitals needs 8 — tractable today. It is the same move as the symmetry tapering that shrank H2 to one qubit, applied with chemical judgment: spend your scarce qubits only where correlation actually matters.

Freezing an orbital is safe precisely because its measurements are foregone conclusions: an orbital that never receives an electron reads the same value on every shot, so every Hamiltonian term that touches only frozen orbitals collapses to a constant you add classically. Confirm the ledger entry for a frozen virtual:

```qexpect
{
  "id": "chem-frozen-empty-z-1",
  "prompt": "A frozen virtual orbital never receives an electron — the circuit leaves it untouched (identity). What is ⟨Z₀⟩ for this permanently empty orbital?",
  "program": "I 0",
  "observable": "Z 0",
  "hint": "Empty means |0⟩, the +1 eigenstate of Z: every shot reads +1 and the average is exactly +1, so n₀ = (1 − ⟨Z₀⟩)/2 = 0 electrons. Because that reading can never change, a frozen orbital contributes only a classical constant — which is why freezing it costs nothing but an energy offset. The trap is −1, the occupied orbital's reading."
}
```

## Where This Matters

The molecules quantum computers can treat accurately today — H2, LiH, BeH2, water — are small. The value is not in those answers, which classical methods already nail, but in proving out methods that will scale as hardware grows:

- **Drug binding.** How tightly a candidate molecule grips a protein pocket is a difference of large energies, and the binding interface is often strongly correlated — exactly where mean-field errors of a few kcal/mol decide whether a drug works.
- **Reaction mechanisms.** Mapping energy along a reaction coordinate means resolving transition states, which carry strong multireference character. Get the barrier height wrong and you mispredict the rate by orders of magnitude.
- **Materials by design.** Catalysts, battery electrolytes, and candidate superconductors are correlated-electron problems where first-principles accuracy would replace decades of trial and error.

That last bullet has a two-qubit toy you can already build. Superconductivity runs on electron pairing — configurations where two orbitals empty *together* or fill *together*, superposed. A mean-field product state cannot hold that correlation; your register can:

```qchallenge
{
  "id": "chem-pairing-state-1",
  "prompt": "Prepare the toy pairing state (|00⟩ + |11⟩)/√2 — two orbitals that are always empty together or occupied together, in superposition.",
  "qubits": 2,
  "starter": "H 0\nH 1",
  "target": { "program": "H 0\nCNOT 0 1" },
  "allowedGates": ["H", "CNOT"],
  "hint": "Two independent Hadamards give every configuration equal weight — including the broken-pair states |01⟩ and |10⟩. Pairing is a correlation, so it needs a two-qubit gate: superpose orbital 0 with H, then let CNOT copy its occupation onto orbital 1 so the pair fills or empties as one."
}
```

The throughline of this entire module is the one move we made with hydrogen: a molecule is an operator, the operator is a matrix, and the matrix has a lowest eigenvalue you can chase by minimizing an expectation value. Everything else — better mappings, better ansatze, active spaces — is engineering in service of pushing that one idea up to molecules that matter.

---

## Mixed practice

Every exercise so far sat under the heading that named its tool. These four do not. Each one needs an idea from this section and one from an earlier section, and the first job is to work out which. Pick or type an answer. The site marks it, tells you why, and brings the question back for review, sooner if you missed it.

```quiz
{
  "questions": [
    {
      "id": "mix-chem-why-vqe-not-qpe",
      "q": "Phase estimation, from the algorithms section, can read a molecule's ground-state energy directly. Your device is noisy, and its errors build up as a circuit gets deeper. Why does VQE suit it better?",
      "hint": "Compare what each one asks of a single run of the device.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "VQE runs many short circuits and gives the search to a classical optimizer",
            "correct": true
          },
          {
            "text": "VQE needs fewer circuit runs in total, so it finishes before the errors build up",
            "why": "VQE needs many more measurements than phase estimation. Errors build up inside one circuit, so the depth of each run is what matters."
          },
          {
            "text": "VQE energies are upper bounds, so device noise cannot change the value it reports",
            "why": "Noise does change the value, and it usually pushes the energy further up. The bound says only that the true expected energy is not below the ground energy."
          },
          {
            "text": "Phase estimation works only for molecules of two or three atoms",
            "why": "The method has no size limit of its own. It needs a device that can run a long circuit without errors taking over, and large molecules are what it is for."
          }
        ]
      },
      "a": "Phase estimation needs one long coherent circuit: controlled time evolution followed by an inverse QFT, far deeper than a noisy device can run. VQE uses short circuits and moves the search into a classical optimizer. The price is many more measurements.",
      "review": "05-quantum-chemistry#minimizing-the-energy"
    },
    {
      "id": "mix-chem-measuring-xx",
      "q": "A two-qubit Hamiltonian is a sum of the strings `II`, `ZI`, `IZ`, `ZZ` and `XX`. The device reads only in the computational basis, and you read each qubit on its own at the end of the circuit. What is the smallest number of different measurement circuits that gives you every term? How many `H` gates do you add just before the measurement in the circuit for `XX`?",
      "hint": "Ask which strings can be worked out from the same table of shots. Then recall the gate that turns the X basis into the Z basis.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Measurement circuits",
            "answer": 2,
            "tolerance": 0
          },
          {
            "label": "H gates for XX",
            "answer": 2,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              5,
              2
            ],
            "why": "The `H` count is right. `II` is a constant that needs no circuit, and `ZI`, `IZ` and `ZZ` all come from the same shots with both qubits read in Z."
          },
          {
            "values": [
              4,
              2
            ],
            "why": "The `H` count is right. One run with both qubits read in Z gives `ZI`, `IZ` and `ZZ` together, so those three share a circuit."
          },
          {
            "values": [
              1,
              2
            ],
            "why": "The `H` count is right. A qubit is read in one basis per shot, and the first qubit is needed in Z for `ZI` and in X for `XX`."
          },
          {
            "values": [
              2,
              1
            ],
            "why": "The circuit count is right. `XX` reads both qubits in the X basis, so each of them needs its own `H`."
          }
        ]
      },
      "a": "One circuit reads both qubits in Z and gives `ZI`, `IZ` and `ZZ` from the same shots, while `II` is a constant. The other adds an `H` to each qubit, which rotates the X basis onto the computational basis, and gives `XX`. One circuit cannot do both jobs: `ZI` and `XX` need the first qubit in two different bases, and those strings do not commute.",
      "review": "01-foundations#entanglement"
    },
    {
      "id": "mix-chem-ansatz-two-risks",
      "q": "You are choosing an ansatz for a six-electron molecule on a noisy QPU. Select every statement that is true.",
      "hint": "Ask three things of each ansatz: what the device does to a long circuit, which states it can reach, and how it trains as it grows.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "UCCSD's long strings of `CNOT`s can let noise add more error than chemistry can tolerate",
            "correct": true
          },
          {
            "text": "Hardware-efficient layers can mix states that hold different numbers of electrons",
            "correct": true
          },
          {
            "text": "Stacking many hardware-efficient layers can flatten the gradients the optimizer follows",
            "correct": true
          },
          {
            "text": "UCCSD contains the exact ground state here, so a converged optimizer will find it",
            "why": "UCCSD is exact for two electrons, as in H2. With six it leaves out triple and higher excitations, so it is a good approximation."
          },
          {
            "text": "A shallow hardware-efficient circuit is sure to reach the ground state, since it avoids noise",
            "why": "A shallow circuit collects less noise. That says nothing about which states it can prepare, and the ground state may not be one of them."
          }
        ]
      },
      "a": "UCCSD searches where the physics is, but its depth lets device noise add an error larger than the chemical accuracy you want, and beyond two electrons it is an approximation. A hardware-efficient ansatz is shallow, but nothing in it fixes the electron count or guarantees the ground state is reachable. As it grows deeper and wider it runs into barren plateaus, where gradients vanish.",
      "review": "05-quantum-chemistry#designing-the-ansatz"
    },
    {
      "id": "mix-chem-jordan-wigner-connectivity",
      "q": "Under Jordan–Wigner, orbital `p` lives on qubit `p`. A hopping term moves an electron between orbitals 0 and 5. How many qubits does each of its Pauli strings act on? To entangle them on a square-lattice chip, the compiler inserts 3 `SWAP`s; a trapped-ion device inserts none. How many extra two-qubit gates do those `SWAP`s cost?",
      "hint": "Look at what the string carries on the orbitals between the two ends. Then recall from the hardware section what one `SWAP` is built from.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Qubits in the string",
            "answer": 6,
            "tolerance": 0
          },
          {
            "label": "Extra two-qubit gates",
            "answer": 9,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              2,
              9
            ],
            "why": "The gate count is right. The two ends carry `X` or `Y`, and every orbital between them carries a `Z`, so those qubits are in the string too."
          },
          {
            "values": [
              6,
              3
            ],
            "why": "The string is right. Each `SWAP` is three two-qubit gates, so three of them cost more than three."
          },
          {
            "values": [
              5,
              9
            ],
            "why": "The gate count is right. Orbitals 0 to 5 make six qubits, counting both ends."
          },
          {
            "values": [
              4,
              9
            ],
            "why": "The gate count is right. Four is the number of `Z`s between the ends. The two ends belong to the string as well."
          }
        ]
      },
      "a": "The string is an `X` or a `Y` on qubits 0 and 5 with a `Z` on each of the four between them, so it acts on 6 qubits. Each `SWAP` is three two-qubit gates, so 3 of them add 9, and every one adds error. A trapped-ion device connects every pair directly and pays no routing cost. On a lattice, the more qubits a string has that are not neighbors, the more it pays.",
      "review": "02-hardware#connectivity-the-wiring-constraint"
    }
  ]
}
```

---

## Hands-On Exercises

1. **`notebooks/01-molecular-hamiltonians.ipynb`** — Inspect the precomputed STO-3G H2 Hamiltonian as a weighted sum of Pauli strings: count its terms and measure their locality. Build the matrix and diagonalize it for the exact ground energy. See why the Hartree-Fock determinant sits above it. The OpenFermion + PySCF pipeline is shown for reference, not run.

2. **`notebooks/02-fermion-qubit-mapping.ipynb`** — Build the Jordan-Wigner creation and annihilation operators on 4 modes as matrices and verify the anticommutation relations. Map a small hopping Hamiltonian to Pauli strings and watch the Z-string's weight grow with distance. Bravyi-Kitaev and parity mapping are discussed, not built.

3. **`notebooks/03-vqe-h2.ipynb`** — VQE for H2 two ways: a tapered single-qubit ansatz with a closed-form energy, and the four-qubit double-excitation ansatz. Minimize each with a grid search over its one angle. Confirm both reach the energy from exact diagonalization.

4. **`notebooks/04-vqe-lih.ipynb`** — Scale to LiH (more qubits). Use active space selection. Compare hardware-efficient vs. UCCSD ansatz. Analyze convergence and accuracy.

5. **`notebooks/05-ansatz-design.ipynb`** — Compare a one-parameter double-excitation ansatz with a hardware-efficient one on four-qubit H2. Measure circuit depth, CNOT count, parameter count, and energy accuracy for each. Place UCCSD, hardware-efficient, and ADAPT-VQE on the accuracy/depth/trainability triangle.

6. **`notebooks/06-active-space.ipynb`** — Taper the four-qubit H2 Hamiltonian to a single qubit using its symmetries and confirm the ground energy is unchanged. Connect this to active space selection: full-space H2O would need 14 qubits, an active space reduces that to 4-8 (described, not run).

7. **`notebooks/07-excited-states.ipynb`** — Implement SSVQE (Subspace-Search VQE) to find both eigenvalues of the tapered H2 Hamiltonian: the ground energy and the excited energy of the same symmetry sector. Compare to exact diagonalization.

8. **`notebooks/08-hybrid-chemistry-job.ipynb`** — Package VQE as a Braket Hybrid Job. Scan bond lengths in parallel. Use checkpointing for large parameter sweeps. Production chemistry workflow.

**Scripts:**
- `scripts/hamiltonians.py` — Molecular Hamiltonian construction pipeline (geometry -> integrals -> qubit operator)
- `scripts/ansatz.py` — Parameterized ansatz circuit builders (UCCSD-inspired singles-only, hardware-efficient)
- `scripts/vqe_runner.py` — End-to-end VQE runner (qubit Hamiltonian + ansatz -> optimized ground-state energy)

---

## References

### AWS Documentation
- [VQE Chemistry example on Braket](https://github.com/amazon-braket/amazon-braket-examples/blob/main/examples/hybrid_quantum_algorithms/VQE_Chemistry/VQE_chemistry_braket.ipynb) — Official VQE notebook
- [Hybrid Jobs for chemistry](https://docs.aws.amazon.com/braket/latest/developerguide/braket-jobs.html) — Running VQE as a managed job with QPU priority
- [PennyLane quantum chemistry](https://pennylane.ai/qml/demos/tutorial_quantum_chemistry/) — PennyLane's chemistry module documentation

### Video Resources
- [Quantum Chemistry with VQE — IBM Qiskit](https://www.youtube.com/watch?v=Z-A6G0WVI9w) — Antonio Mezzacapo, 60 min, full VQE theory and implementation for chemistry
- [Simulating Molecules using Quantum Computers — Google AI](https://www.youtube.com/watch?v=w7398u8G588) — Ryan Babbush, 45 min, frontier of quantum chemistry simulation
- [Electronic Structure Problem — Qiskit Summer School](https://www.youtube.com/watch?v=fACEhn55XRA) — 90 min, from Schrodinger equation to qubit Hamiltonians
- [OpenFermion Tutorial](https://www.youtube.com/watch?v=fHBZ6JVoP7M) — Google Quantum AI, 40 min, using OpenFermion for molecular simulation
- [Active Space Methods — Quantum Computing for Chemistry](https://www.youtube.com/watch?v=Rf8h3pKXgio) — 35 min, how to select which orbitals to put on the quantum computer
- [Drug Discovery and Quantum Computing](https://www.youtube.com/watch?v=jTjz9PReryo) — Zapata Computing, 30 min, industry perspective on quantum chemistry for pharma

### Papers & Further Reading
- [Quantum computational chemistry (McArdle et al., 2020)](https://arxiv.org/abs/1808.10402) — Comprehensive review of quantum algorithms for chemistry
- [Hardware-efficient VQE (Kandala et al., 2017)](https://arxiv.org/abs/1704.05018) — VQE for H2, LiH and BeH2 on IBM superconducting hardware
- [ADAPT-VQE (Grimsley et al., 2019)](https://arxiv.org/abs/1812.11173) — Adaptive ansatz construction
- [Quantum chemistry in the age of quantum computing (Cao et al., 2019)](https://arxiv.org/abs/1812.09976) — Broad review connecting chemistry to quantum algorithms
- [OpenFermion: The Electronic Structure Package for Quantum Computers](https://arxiv.org/abs/1710.07629) — OpenFermion paper and tutorial
- [Modern Quantum Chemistry (Szabo and Ostlund)](https://store.doverpublications.com/0486691861.html) — Classical reference for the quantum chemistry background

---

The next module, **`06-hybrid-jobs`**, takes the VQE workflow you just built — prepare, measure, optimize, repeat — and packages it as a managed, production-grade hybrid quantum-classical job that scans geometries in parallel and checkpoints long sweeps.
