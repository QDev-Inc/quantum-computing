# Linear Algebra: The Math Behind Quantum Computing

Linear algebra is the language quantum computing is written in, and this module builds it
from high-school algebra in four notebooks of pure NumPy. Everything here is arithmetic on
grids of numbers: linear equations, matrix addition, matrix multiplication, and the
transpose, and it asks for no calculus, no complex numbers, no quantum mechanics and no AWS
account. When you finish you are ready for [00-prereqs](../00-prereqs/GUIDE.md),
where these same objects pick up their quantum names.

## Learning Objectives

After completing this module, you will be able to:

- Solve a system of two linear equations by elimination, and check the answer in NumPy
- Say which of the three outcomes a system has — one solution, none, or infinitely many
- Rewrite a system of equations as the single matrix equation $Ax = b$
- Add, subtract and scale matrices, and state exactly when each operation is defined
- Multiply matrices by the rows-times-columns rule, and explain why the order matters
- Apply a matrix to a column vector and read the result as a transformation of that vector
- Take a transpose, verify the four transpose identities numerically, and build a symmetric matrix
- Pull a submatrix out of a larger matrix by selecting the rows and columns you want

## Prerequisites

- High-school algebra: you can solve $2x + 3y = 8$ for $y$ and substitute it somewhere else
- Comfort running Python (you do not need to be an expert)
- A web browser. To work on your own machine instead, a laptop that can run
  `pip install numpy jupyterlab`

**You do NOT need:** AWS credentials, an AWS account, calculus, complex numbers, or any
quantum background whatsoever. Each notebook ends with a short note on where its idea shows
up in quantum computing; no exercise depends on it.

## Who should skip this module

Skip straight to [00-prereqs](../00-prereqs/GUIDE.md) if all five of these are already
routine for you:

- You can multiply a 2-by-2 matrix by a 2-by-1 column vector without looking up the rule
- You know why `A @ B` and `A * B` are different operations in NumPy
- You can say instantly whether `(3, 4)` and `(4, 3)` shaped matrices can be added, multiplied, or neither
- You know that $(AB)^T = B^T A^T$ and that the order flip is not a typo
- You can define a symmetric matrix in one sentence

If two or more of those made you hesitate, spend the four notebooks here first. Everything
in `00-prereqs` — inner products, unitary matrices, tensor products — is built out of the
operations on this page, and it moves fast because it assumes them.

## Setup (nothing to install)

Nothing to install: each notebook opens in your browser. Start with
[Linear Equations](notebooks/01-linear-equations.ipynb), the first notebook. The list at the
end of this lesson opens the rest, and the drills and exercise checks run in the same tab.

<details>
<summary>Prefer your own machine?</summary>

Clone the course and set up a virtual environment from its root:

```bash
git clone https://github.com/QDev-Inc/quantum-computing.git
cd quantum-computing
python -m venv .venv
source .venv/bin/activate    # on Windows: .venv\Scripts\activate
pip install numpy jupyterlab
pip install -e . --no-deps   # puts the course's own lib/ on the path; installs nothing else
jupyter lab 00-linear-algebra/notebooks
```

One dependency does the mathematics; JupyterLab just renders it. The `pip install -e .`
line makes the repo's own `lib/` importable: the drills and the exercise checks live
there, and without it every check cell stops on `No module named 'lib'`. No `make setup`,
no AWS credentials, no IAM roles, no quantum SDK.

</details>

---

## Concepts

This module covers four tightly scoped topics. Each maps to one notebook.

### 1. Linear equations, and what "solving" means

An equation is **linear** when every unknown appears alone, to the first power, multiplied
by a number and added to the others. So $2x + 3y = 8$ is linear. $xy = 8$ is not (the
unknowns multiply each other), and $x^2 = 8$ is not (the power is two). That single
restriction is what makes the whole subject tractable — and, later, what makes quantum
mechanics computable.

Two linear equations in two unknowns draw two straight lines in the plane, and *solving*
the system means finding the point where they cross:

$$
2x + 3y = 8, \qquad x - y = -1
$$

There are exactly three things two lines can do, so there are exactly three answers a
system can have. They cross at one point (**one solution**), they run parallel and never
meet (**no solution**), or they are secretly the same line (**infinitely many
solutions**). Nothing else is possible, and that fact survives all the way up into
higher dimensions.

```qcard
{"id":"linalg-linear-equation-shape","prompt":"Which of these equations are linear in the unknowns `x` and `y`? Select every one that is.","check":{"type":"multi","options":[{"text":"`y = 3x - 4`","correct":true},{"text":"`x/2 + y = 7`","correct":true},{"text":"`x*y + x = 6`","why":"The term `x*y` multiplies one unknown by the other. In a linear equation each unknown is multiplied only by a number."},{"text":"`x² + y = 9`","why":"Here `x` is squared. Linear means the first power only."},{"text":"`1/x + y = 3`","why":"Dividing by `x` is the same as raising it to the power −1. Linear means the first power only."}]},"answer":"An equation is linear when every unknown appears alone, to the first power, multiplied by a number and added to the others. `y = 3x - 4` is linear because it can be rewritten as `-3x + y = -4`. `x/2 + y = 7` is linear because dividing `x` by 2 multiplies it by the number 1/2."}
```

```qcard
{"id":"linalg-solution-count-2x2","prompt":"How many solutions does the system `x + 2y = 4` and `3x + 6y = 15` have?","check":{"type":"choice","options":[{"text":"None: the lines are parallel and never meet","correct":true},{"text":"Exactly one: the lines cross at a single point","why":"Multiply the first equation by 3 and its left side becomes `3x + 6y`, the same as the second. Lines with the same direction cannot cross at a single point."},{"text":"Exactly two: one value for `x` and one for `y`","why":"One solution is a pair, a value for `x` together with a value for `y`. Two straight lines can never share exactly two points."},{"text":"Infinitely many: both equations describe the same line","why":"For that, 3 times the first equation would have to be the second one. Three times 4 is 12, and the second equation says 15."}]},"answer":"Three times the first equation is `3x + 6y = 12`, and the second one says that same left side is 15. Both cannot be true, so the lines are parallel and there is no solution. A system of two linear equations has one solution, none, or infinitely many, and nothing else is possible."}
```

The method that scales is **elimination**: scale one equation so a variable's coefficients
match, add or subtract to make that variable vanish, solve for what is left, then
back-substitute. Doing it by hand once is worth more than reading about it ten times, so
the notebook walks it step by step. Here is the same system handed to NumPy, with the
answer pushed back through the original equations as a check:

```runnable
import numpy as np

# The system:  2x + 3y = 8
#               x -  y = -1
A = np.array([[2, 3], [1, -1]], dtype=float)
b = np.array([8, -1], dtype=float)

solution = np.linalg.solve(A, b)
print("x, y =", solution)

# Never trust a solver you have not checked. Put the answer back in.
# `@` is NumPy's matrix product (section 3 explains it); here it substitutes
# the answer into both equations at once. `np.allclose` means equal up to rounding.
print("A @ solution =", A @ solution)
print("matches b:", np.allclose(A @ solution, b))
```

Look closely at what that code did. It never wrote the equations down as equations. It
stored the **coefficients** in a grid `A`, the **right-hand sides** in a list `b`, and let
the shape of the problem carry the meaning. That repackaging — from a paragraph of
equations to the single statement $Ax = b$ — is the first genuinely new idea in linear
algebra, and every later idea is a consequence of it.

```qcard
{"id":"linalg-system-as-matrix-equation","prompt":"The system `3y - x = 5` and `2x = 8 + y` is written as `A @ v = b`, with `v = [x, y]` and `b = [5, 8]`. What are the four entries of `A`?","check":{"type":"number","fields":[{"label":"Row 1, column 1","answer":-1,"tolerance":0},{"label":"Row 1, column 2","answer":3,"tolerance":0},{"label":"Row 2, column 1","answer":2,"tolerance":0},{"label":"Row 2, column 2","answer":-1,"tolerance":0}],"misses":[{"values":[3,-1,2,-1],"why":"The first row keeps the order in which the equation was written. Column 1 belongs to `x`, so the coefficient of `x` goes first."},{"values":[-1,3,2,1],"why":"In the second equation `y` moves to the left side, and its sign changes when it does."},{"values":[3,-1,2,1],"why":"Two things to fix. Column 1 belongs to `x`, so its coefficient goes first, and `y` changes sign when it moves to the left side."}]},"answer":"With the unknowns on the left in the order `x`, `y`, the equations read `-x + 3y = 5` and `2x - y = 8`. So `A = [[-1, 3], [2, -1]]` holds the coefficients, one equation per row, and `b = [5, 8]` holds the right-hand sides."}
```

### 2. Matrices: adding, subtracting, scaling

A **matrix** is a rectangular grid of numbers, described by its **shape**: rows first,
columns second. `[[1, 2], [3, 4]]` is 2-by-2; `[[1, 2, 3]]` is 1-by-3. In NumPy the shape
is always one attribute away, and you will check it constantly, because almost every error
in this module is a shape error wearing a disguise.

Addition and subtraction are the easy operations, and they are easy in the most literal
way: work entry by entry, in place. The entry in row 1, column 2 of $A + B$ is the entry in
row 1, column 2 of $A$ plus the entry in row 1, column 2 of $B$. Scaling by a number does
the same thing with multiplication: every entry gets multiplied, nothing moves.

That entrywise definition carries a hard requirement with it. If the entries do not pair
up one-for-one, the operation is not merely awkward, it is undefined — **two matrices can
be added only when their shapes are identical**. Not compatible, not close: identical.

```qcard
{"id":"linalg-addition-shape-rule","prompt":"`A = [[7, 0, 1], [2, 5, 8]]`. Which of these matrices can be added to `A`?","check":{"type":"choice","options":[{"text":"`[[1, 2, 3], [4, 5, 6]]`","correct":true},{"text":"`[[1, 2], [3, 4], [5, 6]]`","why":"This one is 3-by-2 and `A` is 2-by-3. The same two numbers in the other order make a different shape."},{"text":"`[[1, 2, 3, 4, 5, 6]]`","why":"It has six entries, as `A` does, but all of them in one row. Every entry needs a partner in the same row and the same column."},{"text":"`[[1, 2], [3, 4]]`","why":"It has two rows, as `A` does, but only two columns. The third column of `A` would have nothing to add to."}]},"answer":"Addition works entry by entry, so every entry needs a partner in the same position and the shapes must be identical. `A` has shape `(2, 3)`, two rows and three columns, and only another `(2, 3)` matrix can be added to it."}
```

```qcard
{"id":"linalg-scalar-multiplication","prompt":"`A = [[1, 4], [3, 2]]` and `B = [[5, 1], [2, 6]]`. What are the entries of `2 * A - B`?","check":{"type":"number","fields":[{"label":"Row 1, column 1","answer":-3,"tolerance":0},{"label":"Row 1, column 2","answer":7,"tolerance":0},{"label":"Row 2, column 1","answer":4,"tolerance":0},{"label":"Row 2, column 2","answer":-2,"tolerance":0}],"misses":[{"values":[-8,6,2,-8],"why":"That is `2 * (A - B)`. The 2 multiplies only `A`, before the subtraction."},{"values":[-4,3,1,-4],"why":"That is `A - B`. Multiply every entry of `A` by 2 first."},{"values":[3,-7,-4,2],"why":"That is `B - 2 * A`. The order of a subtraction decides the signs."}]},"answer":"Scaling multiplies every entry and moves none, so `2 * A` is `[[2, 8], [6, 4]]`, with the same shape as `A`. Subtracting `B` position by position gives `[[-3, 7], [4, -2]]`."}
```

Run the operations, then run the failure. The `try`/`except` at the bottom is not defensive
programming for its own sake — seeing the exact exception NumPy raises is how the shape rule
stops being a sentence you read and becomes a thing you expect:

```runnable
import numpy as np

A = np.array([[1, 2], [3, 4]])
B = np.array([[10, 20], [30, 40]])

print("A + B =\n", A + B)
print("B - A =\n", B - A)
print("3 * A =\n", 3 * A)
print("shape is preserved:", A.shape, "->", (3 * A).shape)

# Same shape is not a convention. It is a requirement.
C = np.array([[1, 2, 3]])
print("A.shape =", A.shape, " C.shape =", C.shape)
try:
    A + C
except ValueError as err:
    print("refused, as it should be:", err)
```

Addition of matrices behaves exactly like addition of ordinary numbers: the order does not
matter, the grouping does not matter, and the all-zeros matrix of the same shape leaves
everything it is added to unchanged. Hold on to that word *exactly*, because in the next
section it stops being true.

### 3. Matrix multiplication

Multiplication is where matrices earn their keep, and it is the one rule in this module
worth memorizing outright. The entry in **row $i$, column $j$** of the product $AB$ is the
row $i$ of $A$ walked against the column $j$ of $B$: multiply the pairs, add the results.

The shape rule falls straight out of that description. To walk a row of $A$ against a
column of $B$ they have to be the same length, so **the number of columns of $A$ must equal
the number of rows of $B$**. Line the shapes up and the compatible pair cancels in the
middle, leaving the shape of the answer at the ends:

$$
(m \times n) \cdot (n \times p) \longrightarrow (m \times p)
$$

```qcard
{"id":"linalg-multiplication-shape-rule","prompt":"`A` has shape `(5, 2)` and `C` has shape `(4, 3)`. What shape must `B` have for `A @ B @ C` to be defined?","check":{"type":"number","fields":[{"label":"Rows of B","answer":2,"tolerance":0},{"label":"Columns of B","answer":4,"tolerance":0}],"misses":[{"values":[4,2],"why":"Those are the right numbers in the wrong order. The rows of `B` must match the columns of `A`."},{"values":[5,3],"why":"That is the shape of the finished product. `B` has to fit between `A` and `C`."}]},"answer":"In a product, the columns of the left matrix must equal the rows of the right one. `A` has 2 columns, so `B` needs 2 rows, and `C` has 4 rows, so `B` needs 4 columns. The outer numbers remain, so the whole product has shape `(5, 3)`."}
```

NumPy will do both a matrix product and an entrywise product for you, and it uses two
different operators to keep them apart. `@` is the rows-times-columns product you just
learned. `*` is the entrywise product, which pairs up positions the way addition does and
has nothing to do with linear algebra. Confusing them is the single most common NumPy bug
in this entire curriculum, and it is a silent one: for square matrices both operators
return an answer, and outside a few special cases such as the identity it is not the same
answer.

```qcard
{"id":"linalg-at-versus-star","prompt":"`A = [[1, 2], [3, 4]]` and `B = [[2, 0], [1, 3]]` are NumPy arrays. What is the top-left entry of each result?","check":{"type":"number","fields":[{"label":"A @ B","answer":4,"tolerance":0},{"label":"A * B","answer":2,"tolerance":0}],"misses":[{"values":[2,4],"why":"The two are swapped. `@` walks a row against a column and adds, and `*` multiplies the two entries in the same position."},{"values":[2,2],"why":"That is right for `*`. For `@`, walk the whole first row of `A` against the whole first column of `B` and add the products."}]},"answer":"`@` walks row 1 of `A` against column 1 of `B` and adds, `1*2 + 2*1 = 4`. `*` multiplies the two entries in the same position, `1*2 = 2`. Both run without an error on square matrices of the same size, which is why mixing them up is so easy to miss."}
```

```runnable
import numpy as np

A = np.array([[1, 2], [3, 4]])
B = np.array([[0, 1], [1, 0]])

print("A @ B  (rows against columns):\n", A @ B)
print("A * B  (entry against entry):\n", A * B)
print("same answer?", np.array_equal(A @ B, A * B))

# And the property that separates matrices from ordinary numbers.
print("B @ A:\n", B @ A)
print("A @ B equals B @ A ?", np.array_equal(A @ B, B @ A))
print("A * B equals B * A ?", np.array_equal(A * B, B * A))
```

That last pair of lines is the punchline of the section. Entrywise multiplication commutes,
because ordinary number multiplication commutes. Matrix multiplication does **not**: $AB$
and $BA$ are usually different matrices, and for non-square shapes one of them may not even
exist. Order is information now. Every gate sequence you will ever write in `01-foundations`
depends on this, which is why "apply $H$ then $X$" and "apply $X$ then $H$" are two
different circuits.

```qcard
{"id":"linalg-multiplication-not-commutative","prompt":"`A = [[1, 1], [0, 1]]` and `B = [[2, 0], [0, 3]]`. What is the top-right entry of each product?","check":{"type":"number","fields":[{"label":"A @ B","answer":3,"tolerance":0},{"label":"B @ A","answer":2,"tolerance":0}],"misses":[{"values":[2,3],"why":"The two are swapped. In `A @ B` the rows come from `A` and the columns from `B`."},{"values":[3,3],"why":"`A @ B` is right. Work out `B @ A` separately, with the rows of `B` and the columns of `A`, because the order changes the result."},{"values":[0,0],"why":"That is what `A * B` gives, entry by entry. Here each entry is a row walked against a column."}]},"answer":"In `A @ B` that entry is `1*0 + 1*3 = 3`, and in `B @ A` it is `2*1 + 0*1 = 2`. Matrix multiplication is not commutative, so the order of the factors carries meaning. For non-square shapes one of the two orders may not even be defined."}
```

The most useful special case of the rule is a matrix times a **column vector** — an
$n$-by-1 matrix. The shapes work out as $(m \times n) \cdot (n \times 1) \to (m \times 1)$,
so a matrix takes a column vector in and hands a column vector back. That is the entire
picture: a matrix is a machine that transforms vectors, and multiplying by it is running
the machine.

```qcard
{"id":"linalg-matrix-times-vector","prompt":"`M = [[2, 1], [0, 3]]` takes in the column vector `v = [[4], [5]]`. What does `M @ v` hand back?","check":{"type":"number","fields":[{"label":"Top entry","answer":13,"tolerance":0},{"label":"Bottom entry","answer":15,"tolerance":0}],"misses":[{"values":[8,19],"why":"You walked the columns of `M` against `v`. Use its rows."},{"values":[8,15],"why":"The 1 in the top row of `M` was left out. It multiplies the 5 and adds to the top entry."}]},"answer":"Each row of `M` is walked against `v`, so the top entry is `2*4 + 1*5 = 13` and the bottom one is `0*4 + 3*5 = 15`. A `(2, 2)` matrix times a `(2, 1)` column vector gives another `(2, 1)` column vector. The matrix takes a vector in and hands a transformed vector back."}
```

```runnable
import numpy as np

# A matrix that stretches the first coordinate by 2 and the second by 3.
M = np.array([[2, 0], [0, 3]])
v = np.array([[1], [1]])          # a 2-by-1 column vector

print("v =\n", v)
print("M @ v =\n", M @ v)

# The same product, one entry at a time: a row of M walked against the column.
by_hand = [int(sum(M[i, k] * v[k, 0] for k in range(2))) for i in range(2)]
print("by hand:", by_hand)

# Shapes: (2, 2) @ (2, 1) -> (2, 1). The inner 2s cancel.
print("shapes:", M.shape, "@", v.shape, "->", (M @ v).shape)
```

### 4. Transpose, submatrices, and the properties that hold

The **transpose** of a matrix, written $A^T$, flips it across its main diagonal: row 1
becomes column 1, row 2 becomes column 2, and the shape reverses from $(m \times n)$ to
$(n \times m)$. In NumPy it costs three characters, `A.T`, and it is the single most common
piece of punctuation in quantum code — the bra in `00-prereqs` is a transpose with a
conjugation stapled on.

Five facts cover the whole of transposition. Three are the boring ones you would guess,
and subtraction follows the sum rule for the same reason:

$$
\begin{aligned}
(A^T)^T &= A \\
(cA)^T &= cA^T \\
(A + B)^T &= A^T + B^T
\end{aligned}
$$

The product rule is the one that catches people, every time:

$$
(AB)^T = B^T A^T
$$

The order **flips**. It is not a typo and it is not a convention someone chose. Follow one
entry: entry $(i, j)$ of $(AB)^T$ is entry $(j, i)$ of $AB$, which is row $j$ of $A$ against
column $i$ of $B$. Column $i$ of $B$ is row $i$ of $B^T$, and row $j$ of $A$ is column $j$ of
$A^T$, so that same number is row $i$ of $B^T$ against column $j$ of $A^T$: entry $(i, j)$ of
$B^T A^T$.

The shapes give a quick sanity check, and no more than that. $(m \times n)(n \times p)$
transposes to $(p \times m)$, which is the shape of $B^T A^T$, while $A^T B^T$ is
$(n \times m)(p \times n)$ and is not even defined unless $m = p$. For square matrices of
one size both orders are defined and have the same shape; $A^T B^T$ is then simply a
different matrix, as the code below shows.

The last fact is a definition rather than an identity. A square matrix that equals its own
transpose, $A^T = A$, is called **symmetric**. Verify the four identities at once rather than
taking anyone's word for them:

```runnable
import numpy as np

A = np.array([[1, 2], [3, 4]])
B = np.array([[5, 6], [7, 8]])
c = 3

checks = {
    "(A.T).T == A": np.array_equal(A.T.T, A),
    "(c * A).T == c * A.T": np.array_equal((c * A).T, c * A.T),
    "(A + B).T == A.T + B.T": np.array_equal((A + B).T, A.T + B.T),
    "(A @ B).T == B.T @ A.T": np.array_equal((A @ B).T, B.T @ A.T),
}

for name, holds in checks.items():
    print("PASS" if holds else "FAIL", name)

print("all four identities hold:", all(checks.values()))
print("and subtraction follows the sum rule:", np.array_equal((A - B).T, A.T - B.T))

# The product rule is the one people get wrong. Here is the wrong version, for contrast.
print("(A @ B).T:\n", (A @ B).T)
print("A.T @ B.T  (not the same matrix):\n", A.T @ B.T)
```

```qcard
{"id":"linalg-transpose-shape","prompt":"`A` has shape `(2, 5)`, and the number 7 sits in its row 2, column 4 (counting from 1). What is the shape of `A.T`, and where is the 7 in it?","check":{"type":"number","fields":[{"label":"Rows of A.T","answer":5,"tolerance":0},{"label":"Columns of A.T","answer":2,"tolerance":0},{"label":"Row of the 7","answer":4,"tolerance":0},{"label":"Column of the 7","answer":2,"tolerance":0}],"misses":[{"values":[5,2,2,4],"why":"The shape is right. The 7 moves too, because row 2 of `A` becomes column 2 of `A.T`."},{"values":[2,5,2,4],"why":"That is `A` itself. The transpose turns rows into columns."}]},"answer":"The transpose flips the matrix across its main diagonal, so rows become columns. The shape reverses from `(2, 5)` to `(5, 2)`, and the entry in row 2, column 4 moves to row 4, column 2."}
```

```qcard
{"id":"linalg-transpose-of-product","prompt":"The product `A @ B @ C` is defined. Which expression always equals `(A @ B @ C).T`?","check":{"type":"choice","options":[{"text":"`C.T @ B.T @ A.T`","correct":true},{"text":"`A.T @ B.T @ C.T`","why":"The factors keep their order here. Transposing a product reverses the order."},{"text":"`B.T @ A.T @ C.T`","why":"`A` and `B` are flipped, but `C` stayed at the end. Treat `A @ B` as one matrix, and the rule moves `C.T` to the front."},{"text":"`C.T @ A.T @ B.T`","why":"`C.T` is in the right place. `A @ B` is a product too, so its order also flips."}]},"answer":"Use the product rule twice. `((A @ B) @ C).T` is `C.T @ (A @ B).T`, and `(A @ B).T` is `B.T @ A.T`. The order flips because entry `(i, j)` of `(A @ B).T` is row `j` of `A` against column `i` of `B`, and that is row `i` of `B.T` against column `j` of `A.T`."}
```

A matrix that is its own transpose, $A = A^T$, is called **symmetric**. Symmetric matrices
are the well-behaved ones, and they show up everywhere downstream: covariance matrices in
machine learning, Hamiltonians in chemistry, and the real-valued cousins of the Hermitian
matrices `00-prereqs` introduces. You do not have to hunt for one — any square matrix
contains a symmetric matrix, extractable in a single line.

```qcard
{"id":"linalg-symmetric-definition","prompt":"`S = [[1, 4, p], [q, 2, 6], [5, r, 3]]` is symmetric. What are `p`, `q` and `r`?","check":{"type":"number","fields":[{"label":"p","answer":5,"tolerance":0},{"label":"q","answer":4,"tolerance":0},{"label":"r","answer":6,"tolerance":0}],"misses":[{"values":[-5,-4,-6],"why":"The mirrored entries are equal, with the same sign. Opposite signs would give `S.T == -S` off the diagonal."}]},"answer":"A matrix is symmetric when it equals its own transpose, so the entry in row i, column j matches the entry in row j, column i. `p` in row 1, column 3 matches the 5 in row 3, column 1. In the same way `q` matches the 4 and `r` matches the 6."}
```

```runnable
import numpy as np

M = np.array([[4, 1, 7], [2, 9, 0], [5, 3, 6]])

# Two constructions turn ANY square matrix into a symmetric one, both in integers.
S = M + M.T
P = M @ M.T

print("M + M.T:\n", S)
print("it equals its own transpose:", np.array_equal(S, S.T))
print("M @ M.T:\n", P)
print("so does this one:", np.array_equal(P, P.T))

# Halving the first keeps the symmetry and the original scale, at the cost of
# leaving the integers behind.
averaged = (M + M.T) / 2
print("the averaged version is symmetric too:", np.allclose(averaged, averaged.T))

# A submatrix: keep rows 0 and 2, and columns 0 and 2, discarding the middle.
# np.ix_ picks the listed rows and the listed columns.
sub = M[np.ix_([0, 2], [0, 2])]
print("submatrix:\n", sub)
print("its shape:", sub.shape)
```

The last three lines introduce the **submatrix**: pick a set of rows and a set of columns,
keep the entries where they cross, discard the rest. It is a humble operation with a large
future. Selecting a block of a matrix is how you look at two qubits inside a four-qubit
register, how a Hamiltonian gets carved into pieces small enough to run, and how any large
problem gets cut into ones that fit.

That is the whole module. You can solve a system, add and scale a grid of numbers, multiply
two matrices in the correct order, flip one over, and pull a piece out of it.
[00-prereqs](../00-prereqs/GUIDE.md) takes exactly these five operations and gives them
quantum names: a column vector becomes a state, a square matrix becomes a gate, the
transpose grows a conjugation and becomes the dagger, and the product $Ax$ becomes "apply
the gate." Nothing new has to be learned about the arithmetic. Only the vocabulary changes.

---

## Check yourself

Five questions that tie the module together. Pick or type an answer, and the site marks it
and says why. Every question then comes back for review, and one you miss comes back sooner.
If you are stuck, open the hint.

```quiz
{
  "questions": [
    {
      "id": "linalg-quiz-solution-count",
      "q": "The system `2x + y = 3` and `6x + 3y = k` has infinitely many solutions. What is `k`?",
      "hint": "Each equation is a straight line, and a solution is a point on both lines. Ask what the two lines must do to share infinitely many points.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "k",
            "answer": 9,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              3
            ],
            "why": "With `k = 3` the lines are parallel and there is no solution. Multiplying the first equation by 3 scales its right side too."
          },
          {
            "values": [
              1
            ],
            "why": "The left side was multiplied by 3. The right side must be multiplied by 3 too, and you divided it."
          }
        ]
      },
      "a": "Infinitely many solutions means both equations describe the same line. The second must then be the first multiplied by 3 on both sides, so `k = 9`. With any other `k` the lines are parallel and there is no solution.",
      "review": "00-linear-algebra#1-linear-equations-and-what-solving-means"
    },
    {
      "id": "linalg-quiz-shape-rules",
      "q": "`A` has shape `(2, 3)` and `B` has shape `(3, 2)`. Which of these are defined? Select every one that is.",
      "hint": "The two operations have different rules. Addition pairs entries by position. Multiplication walks rows against columns. Write the two shapes side by side for each one.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "`A + B`",
            "why": "Addition needs identical shapes, and `(2, 3)` is a different shape from `(3, 2)`."
          },
          {
            "text": "`A @ B`",
            "correct": true
          },
          {
            "text": "`B @ A`",
            "correct": true
          },
          {
            "text": "`A @ A`",
            "why": "The inner numbers of `(2, 3)` and `(2, 3)` are 3 and 2, and they must agree. Only a square matrix can be multiplied by itself."
          },
          {
            "text": "`A + B.T`",
            "correct": true
          }
        ]
      },
      "a": "Addition needs identical shapes, and `B.T` has shape `(2, 3)`, the same as `A`. Multiplication needs the inner numbers to agree. `A @ B` is `(2, 3)` times `(3, 2)` and gives shape `(2, 2)`, while `B @ A` is `(3, 2)` times `(2, 3)` and gives shape `(3, 3)`.",
      "review": "00-linear-algebra#3-matrix-multiplication"
    },
    {
      "id": "linalg-quiz-matmul-vs-star",
      "q": "You want the matrix product `A @ B` but type `A * B`. For which shapes does NumPy return an answer with no error, so the mistake goes unnoticed?",
      "hint": "Forget which one you wanted. `*` pairs entries by position, as addition does. Ask which pair of shapes lets it do that.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`A` is `(2, 2)` and `B` is `(2, 2)`",
            "correct": true
          },
          {
            "text": "`A` is `(2, 3)` and `B` is `(3, 2)`",
            "why": "`A @ B` is defined here, but `*` cannot pair the positions of a `(2, 3)` with those of a `(3, 2)`. NumPy raises an error, so you find out at once."
          },
          {
            "text": "`A` is `(2, 3)` and `B` is `(3, 4)`",
            "why": "The matrix product is defined and has shape `(2, 4)`. `*` needs matching positions, so NumPy raises an error."
          },
          {
            "text": "`A` is `(3, 3)` and `B` is `(3, 2)`",
            "why": "The rows match but the columns do not, 3 against 2. `*` cannot pair the entries, so NumPy raises an error."
          }
        ]
      },
      "a": "`@` walks row `i` of `A` against column `j` of `B` and adds, while `*` pairs entries by position. When both matrices are square and the same size, both operators run, and they generally return different numbers. The wrong answer arrives with no warning.",
      "review": "00-linear-algebra#3-matrix-multiplication"
    },
    {
      "id": "linalg-quiz-transpose-of-product",
      "q": "`A` and `B` are any two square matrices of the same size. How do you compute the entry in row 1, column 2 of `(A @ B).T`?",
      "hint": "First find where that entry sits in `A @ B`, before the transpose moved it. Then apply the rows-times-columns rule there.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "Row 2 of `A` against column 1 of `B`",
            "correct": true
          },
          {
            "text": "Row 1 of `A` against column 2 of `B`",
            "why": "That is the entry in row 1, column 2 of `A @ B`. The transpose moves it to row 2, column 1."
          },
          {
            "text": "Row 1 of `B` against column 2 of `A`",
            "why": "That is an entry of `B @ A`. Transposing `A @ B` gives `B.T @ A.T`, so the rows of `B.T` are the columns of `B`."
          },
          {
            "text": "Row 1 of `A.T` against column 2 of `B.T`",
            "why": "That is an entry of `A.T @ B.T`, the classic error. The order of the factors flips."
          }
        ]
      },
      "a": "Row 1, column 2 of the transpose is row 2, column 1 of `A @ B`, which is row 2 of `A` against column 1 of `B`. The same number is row 1 of `B.T` against column 2 of `A.T`, and that is why `(A @ B).T` equals `B.T @ A.T`. For square matrices `A.T @ B.T` is defined too, and it is generally a different matrix.",
      "review": "00-linear-algebra#4-transpose-submatrices-and-the-properties-that-hold"
    },
    {
      "id": "linalg-quiz-symmetric-construction",
      "q": "Which of these are symmetric for every square matrix `M`? Select every one that is.",
      "hint": "Transpose each expression with the rules of this lesson, and see whether you get the same expression back.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "`M + M.T`",
            "correct": true
          },
          {
            "text": "`M.T @ M`",
            "correct": true
          },
          {
            "text": "`M @ M`",
            "why": "Its transpose is `M.T @ M.T`, which is generally different. With `M = [[1, 1], [0, 1]]` the product is `[[1, 2], [0, 1]]`, and the 2 has no matching 2 across the diagonal."
          },
          {
            "text": "`M - M.T`",
            "why": "Its transpose is `M.T - M`, the same numbers with opposite signs."
          },
          {
            "text": "`3 * M`",
            "why": "Scaling moves no entry. If `M` is not symmetric, `3 * M` is not symmetric either."
          }
        ]
      },
      "a": "A matrix is symmetric when it equals its own transpose. `(M + M.T).T` is `M.T + M`, the same sum. `(M.T @ M).T` is `M.T @ M` again, because the order flips and `(M.T).T` is `M`, and `M @ M.T` works for the same reason. Dividing the sum by 2 gives the average `(M + M.T) / 2`, which is symmetric too.",
      "review": "00-linear-algebra#4-transpose-submatrices-and-the-properties-that-hold"
    }
  ]
}
```

---

## Hands-On Exercises

Complete these notebooks in order. Allow 45 to 75 minutes for each: they have six to twelve
short exercises.

1. **`notebooks/01-linear-equations.ipynb`** — What makes an equation linear, solving a
   two-equation system by elimination and by substitution, the one/none/infinite trichotomy,
   and stripping a system down to its grid of coefficients, then substituting a solution
   back with NumPy.

2. **`notebooks/02-matrices-add-subtract.ipynb`** — Shape as the first thing you check.
   Entrywise addition and subtraction, scalar multiplication, the zero matrix, and the
   shape errors NumPy raises when the rule is broken.

3. **`notebooks/03-matrix-multiplication.ipynb`** — The rows-times-columns rule by hand,
   then `@`. Shape compatibility, `@` versus `*`, the identity matrix, non-commutativity,
   and a matrix applied to a column vector read as a transformation.

4. **`notebooks/04-transpose-submatrix-properties.ipynb`** — Transpose and its five
   identities verified numerically, why `(A @ B).T` flips the order, symmetric matrices and
   the two constructions that always produce one, and pulling submatrices out of a larger
   grid by deleting a row and a column or by slicing a block.

---

## Self-Assessment

When you finish, you should be able to answer all five questions in
[Check yourself](#check-yourself) without looking anything up. If you miss two or more,
replay the matching notebook before starting `00-prereqs`.

A short list of what "ready" looks like:

- You reach for `.shape` before you reach for an operator
- You can multiply a 2-by-2 matrix and a 2-by-1 column vector on paper, correctly, first try
- You never type `*` when you mean `@`, and you can say what the wrong one would have computed
- You can state the shape rule for multiplication without hedging
- You write `(A @ B).T` as `B.T @ A.T` automatically, and you can say why the order flips by following one entry, not by counting shapes
- You can build a symmetric matrix from any square matrix in one line

If those feel routine, move on to [00-prereqs](../00-prereqs/GUIDE.md).

---

## References

### Visual and intuition-first

- [3Blue1Brown — Essence of Linear Algebra](https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab) — Fifteen short episodes that make matrices feel like transformations rather than grids. Episodes 1-4 pair with notebooks 01 and 03.
- [Immersive Linear Algebra](https://immersivemath.com/ila/index.html) — A free book whose figures you can drag. Chapters 1-4 cover this module's ground.

### Practice and drill

- [Khan Academy — Systems of Equations](https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:systems-of-equations) — Elimination and substitution, with unlimited generated practice.
- [Khan Academy — Matrices](https://www.khanacademy.org/math/precalculus/x9e81a4f98389efdf:matrices) — Addition, multiplication, and the shape rules, paced for a first pass.

### Reference

- [MIT 18.06 Linear Algebra](https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/) — Gilbert Strang's lectures. Lectures 1-3 go well beyond this module; treat them as the next step, not a prerequisite.
- [NumPy: the absolute basics for beginners](https://numpy.org/doc/stable/user/absolute_beginners.html) — The official tour of arrays, shapes, and broadcasting.
