# Álgebra lineal: la matemática detrás de la computación cuántica

El álgebra lineal es el idioma en el que está escrita la computación cuántica, y este módulo
lo construye desde el álgebra de secundaria en cuatro notebooks de NumPy puro. Todo aquí es
aritmética sobre cuadrículas de números: ecuaciones lineales, suma de matrices,
multiplicación de matrices y la transpuesta, y no exige cálculo, números complejos,
mecánica cuántica ni una cuenta de AWS. Al terminar estarás listo
para [00-prereqs](../00-prereqs/GUIDE.md), donde estos mismos objetos reciben sus nombres
cuánticos.

## Objetivos de aprendizaje

Al completar este módulo, serás capaz de:

- Resolver un sistema de dos ecuaciones lineales por eliminación, y verificar la respuesta en NumPy
- Decir cuál de los tres desenlaces tiene un sistema: una solución, ninguna o infinitas
- Reescribir un sistema de ecuaciones como la única ecuación matricial $Ax = b$
- Sumar, restar y escalar matrices, y enunciar exactamente cuándo está definida cada operación
- Multiplicar matrices con la regla de filas por columnas, y explicar por qué importa el orden
- Aplicar una matriz a un vector columna y leer el resultado como una transformación de ese vector
- Transponer, verificar numéricamente las cuatro identidades de la transpuesta y construir una matriz simétrica
- Extraer una submatriz de una matriz mayor seleccionando las filas y columnas que quieras

## Prerrequisitos

- Álgebra de secundaria: puedes despejar $y$ en $2x + 3y = 8$ y sustituirlo en otro lado
- Comodidad al ejecutar Python (no necesitas ser experto)
- Un navegador web. Para trabajar en tu propia máquina, una laptop que pueda ejecutar
  `pip install numpy jupyterlab`

**NO necesitas:** credenciales de AWS, una cuenta de AWS, cálculo, números complejos ni
formación cuántica alguna. Cada notebook termina con una nota breve sobre dónde aparece su
idea en la computación cuántica; ningún ejercicio depende de ella.

## Quién debería saltarse este módulo

Ve directo a [00-prereqs](../00-prereqs/GUIDE.md) si estas cinco cosas ya te resultan
rutinarias:

- Puedes multiplicar una matriz 2 por 2 por un vector columna 2 por 1 sin consultar la regla
- Sabes por qué `A @ B` y `A * B` son operaciones distintas en NumPy
- Puedes decir al instante si dos matrices de forma `(3, 4)` y `(4, 3)` se pueden sumar, multiplicar o ninguna de las dos
- Sabes que $(AB)^T = B^T A^T$ y que la inversión del orden no es una errata
- Puedes definir una matriz simétrica en una oración

Si dos o más te hicieron dudar, dedica primero los cuatro notebooks de aquí. Todo lo que hay
en `00-prereqs` — productos internos, matrices unitarias, productos tensoriales — está
construido con las operaciones de esta página, y avanza rápido porque las da por sabidas.

## Configuración (nada que instalar)

Nada que instalar: cada cuaderno se abre en tu navegador. Empieza con
[Linear Equations](notebooks/01-linear-equations.ipynb), el primer cuaderno. La lista al
final de esta lección abre los demás, y los ejercicios de práctica y las comprobaciones se
ejecutan en la misma pestaña.

<details>
<summary>¿Prefieres tu propia máquina?</summary>

Clona el curso y prepara un entorno virtual desde su raíz:

```bash
git clone https://github.com/QDev-Inc/quantum-computing.git
cd quantum-computing
python -m venv .venv
source .venv/bin/activate    # on Windows: .venv\Scripts\activate
pip install numpy jupyterlab
pip install -e . --no-deps   # pone el lib/ del curso en la ruta; no instala nada más
jupyter lab 00-linear-algebra/notebooks
```

Una sola dependencia hace la matemática; JupyterLab solo la muestra. La línea
`pip install -e .` hace importable el `lib/` del propio repositorio: ahí viven los
ejercicios de práctica y las comprobaciones, y sin ella cada celda de comprobación se
detiene con `No module named 'lib'`. Sin `make setup`, sin credenciales de AWS, sin roles
de IAM, sin SDK cuántico.

</details>

---

## Conceptos

Este módulo cubre cuatro temas bien delimitados. Cada uno corresponde a un notebook.

### 1. Ecuaciones lineales, y qué significa "resolver"

Una ecuación es **lineal** cuando cada incógnita aparece sola, elevada a la primera
potencia, multiplicada por un número y sumada a las demás. Así que $2x + 3y = 8$ es lineal.
$xy = 8$ no lo es (las incógnitas se multiplican entre sí), y $x^2 = 8$ tampoco (la potencia
es dos). Esa única restricción es lo que vuelve tratable a toda la materia — y, más
adelante, lo que hace computable a la mecánica cuántica.

Dos ecuaciones lineales con dos incógnitas dibujan dos rectas en el plano, y *resolver* el
sistema significa encontrar el punto donde se cruzan:

$$
2x + 3y = 8, \qquad x - y = -1
$$

Hay exactamente tres cosas que pueden hacer dos rectas, así que hay exactamente tres
respuestas posibles para un sistema. Se cruzan en un punto (**una solución**), corren
paralelas y nunca se encuentran (**ninguna solución**), o son en secreto la misma recta
(**infinitas soluciones**). Nada más es posible, y ese hecho sobrevive hasta dimensiones
mucho más altas.

```qcard
{"id":"linalg-linear-equation-shape","prompt":"¿Cuáles de estas ecuaciones son lineales en las incógnitas `x` e `y`? Marca todas las que lo sean.","check":{"type":"multi","options":[{"text":"`y = 3x - 4`","correct":true},{"text":"`x/2 + y = 7`","correct":true},{"text":"`x*y + x = 6`","why":"El término `x*y` multiplica una incógnita por la otra. En una ecuación lineal cada incógnita se multiplica solo por un número."},{"text":"`x² + y = 9`","why":"Aquí `x` está al cuadrado. Lineal significa solo la primera potencia."},{"text":"`1/x + y = 3`","why":"Dividir entre `x` es lo mismo que elevarla a la potencia −1. Lineal significa solo la primera potencia."}]},"answer":"Una ecuación es lineal cuando cada incógnita aparece sola, a la primera potencia, multiplicada por un número y sumada a las demás. `y = 3x - 4` es lineal porque se puede reescribir como `-3x + y = -4`. `x/2 + y = 7` es lineal porque dividir `x` entre 2 es multiplicarla por el número 1/2."}
```

```qcard
{"id":"linalg-solution-count-2x2","prompt":"¿Cuántas soluciones tiene el sistema `x + 2y = 4` y `3x + 6y = 15`?","check":{"type":"choice","options":[{"text":"Ninguna: las rectas son paralelas y nunca se encuentran","correct":true},{"text":"Exactamente una: las dos rectas se cruzan en un solo punto","why":"Multiplica la primera ecuación por 3 y su lado izquierdo queda `3x + 6y`, igual que el de la segunda. Dos rectas con la misma dirección no pueden cruzarse en un solo punto."},{"text":"Exactamente dos: un valor para `x` y otro para `y`","why":"Una solución es una pareja, un valor de `x` junto con un valor de `y`. Dos rectas nunca pueden compartir exactamente dos puntos."},{"text":"Infinitas: las dos ecuaciones describen la misma recta","why":"Para eso, 3 veces la primera ecuación tendría que ser la segunda. Tres por 4 es 12, y la segunda ecuación dice 15."}]},"answer":"Tres veces la primera ecuación es `3x + 6y = 12`, y la segunda dice que ese mismo lado izquierdo vale 15. Las dos cosas no pueden ser ciertas, así que las rectas son paralelas y no hay solución. Un sistema de dos ecuaciones lineales tiene una solución, ninguna o infinitas, y nada más es posible."}
```

El método que escala es la **eliminación**: escala una ecuación para que los coeficientes de
una variable coincidan, suma o resta para hacer desaparecer esa variable, despeja lo que
queda y luego sustituye hacia atrás. Hacerlo a mano una vez vale más que leer sobre ello
diez veces, así que el notebook lo recorre paso a paso. Aquí está el mismo sistema entregado
a NumPy, con la respuesta devuelta a las ecuaciones originales como verificación:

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

Mira de cerca lo que hizo ese código. Nunca escribió las ecuaciones como ecuaciones. Guardó
los **coeficientes** en una cuadrícula `A`, los **lados derechos** en una lista `b`, y dejó
que la forma del problema cargara con el significado. Ese reempaquetado — de un párrafo de
ecuaciones a la única afirmación $Ax = b$ — es la primera idea genuinamente nueva del
álgebra lineal, y toda idea posterior es una consecuencia suya.

```qcard
{"id":"linalg-system-as-matrix-equation","prompt":"El sistema `3y - x = 5` y `2x = 8 + y` se escribe como `A @ v = b`, con `v = [x, y]` y `b = [5, 8]`. ¿Cuáles son las cuatro entradas de `A`?","check":{"type":"number","fields":[{"label":"Fila 1, columna 1","answer":-1,"tolerance":0},{"label":"Fila 1, columna 2","answer":3,"tolerance":0},{"label":"Fila 2, columna 1","answer":2,"tolerance":0},{"label":"Fila 2, columna 2","answer":-1,"tolerance":0}],"misses":[{"values":[3,-1,2,-1],"why":"La primera fila conserva el orden en que estaba escrita la ecuación. La columna 1 es la de `x`, así que el coeficiente de `x` va primero."},{"values":[-1,3,2,1],"why":"En la segunda ecuación `y` pasa al lado izquierdo, y al hacerlo cambia de signo."},{"values":[3,-1,2,1],"why":"Hay dos cosas que corregir. La columna 1 es la de `x`, así que su coeficiente va primero, e `y` cambia de signo al pasar al lado izquierdo."}]},"answer":"Con las incógnitas a la izquierda y en el orden `x`, `y`, las ecuaciones quedan `-x + 3y = 5` y `2x - y = 8`. Entonces `A = [[-1, 3], [2, -1]]` contiene los coeficientes, una ecuación por fila, y `b = [5, 8]` contiene los lados derechos."}
```

### 2. Matrices: sumar, restar, escalar

Una **matriz** es una cuadrícula rectangular de números, descrita por su **forma**: primero
las filas, después las columnas. `[[1, 2], [3, 4]]` es 2 por 2; `[[1, 2, 3]]` es 1 por 3. En
NumPy la forma está siempre a un atributo de distancia, y la consultarás constantemente,
porque casi todo error de este módulo es un error de forma disfrazado.

La suma y la resta son las operaciones fáciles, y lo son del modo más literal posible:
trabajan entrada por entrada, en su sitio. La entrada de la fila 1, columna 2 de $A + B$ es
la entrada de la fila 1, columna 2 de $A$ más la entrada de la fila 1, columna 2 de $B$.
Escalar por un número hace lo mismo con la multiplicación: cada entrada se multiplica, nada
se mueve.

Esa definición entrada por entrada trae consigo un requisito duro. Si las entradas no se
emparejan una a una, la operación no es meramente incómoda: está indefinida — **dos matrices
solo se pueden sumar cuando sus formas son idénticas**. No compatibles, no parecidas:
idénticas.

```qcard
{"id":"linalg-addition-shape-rule","prompt":"`A = [[7, 0, 1], [2, 5, 8]]`. ¿Cuál de estas matrices se puede sumar a `A`?","check":{"type":"choice","options":[{"text":"`[[1, 2, 3], [4, 5, 6]]`","correct":true},{"text":"`[[1, 2], [3, 4], [5, 6]]`","why":"Esta es 3 por 2 y `A` es 2 por 3. Los mismos dos números en el otro orden son otra forma."},{"text":"`[[1, 2, 3, 4, 5, 6]]`","why":"Tiene seis entradas, igual que `A`, pero todas en una fila. Cada entrada necesita una pareja en la misma fila y la misma columna."},{"text":"`[[1, 2], [3, 4]]`","why":"Tiene dos filas, igual que `A`, pero solo dos columnas. La tercera columna de `A` se quedaría sin pareja."}]},"answer":"La suma trabaja entrada por entrada, así que cada entrada necesita una pareja en la misma posición y las formas deben ser idénticas. `A` tiene forma `(2, 3)`, dos filas y tres columnas, y solo se le puede sumar otra matriz `(2, 3)`."}
```

```qcard
{"id":"linalg-scalar-multiplication","prompt":"`A = [[1, 4], [3, 2]]` y `B = [[5, 1], [2, 6]]`. ¿Cuáles son las entradas de `2 * A - B`?","check":{"type":"number","fields":[{"label":"Fila 1, columna 1","answer":-3,"tolerance":0},{"label":"Fila 1, columna 2","answer":7,"tolerance":0},{"label":"Fila 2, columna 1","answer":4,"tolerance":0},{"label":"Fila 2, columna 2","answer":-2,"tolerance":0}],"misses":[{"values":[-8,6,2,-8],"why":"Eso es `2 * (A - B)`. El 2 multiplica solo a `A`, antes de la resta."},{"values":[-4,3,1,-4],"why":"Eso es `A - B`. Primero multiplica por 2 cada entrada de `A`."},{"values":[3,-7,-4,2],"why":"Eso es `B - 2 * A`. El orden de la resta decide los signos."}]},"answer":"Escalar multiplica cada entrada y no mueve ninguna, así que `2 * A` es `[[2, 8], [6, 4]]`, con la misma forma que `A`. Restar `B` posición por posición da `[[-3, 7], [4, -2]]`."}
```

Ejecuta las operaciones, y luego ejecuta el fallo. El `try`/`except` del final no es
programación defensiva por sí misma — ver la excepción exacta que lanza NumPy es como la
regla de las formas deja de ser una frase que leíste y se convierte en algo que esperas:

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

La suma de matrices se comporta exactamente como la suma de números corrientes: el orden no
importa, la agrupación no importa, y la matriz de ceros de la misma forma deja sin cambio
todo aquello a lo que se suma. Quédate con esa palabra *exactamente*, porque en la siguiente
sección deja de ser cierta.

### 3. Multiplicación de matrices

La multiplicación es donde las matrices se ganan el sueldo, y es la única regla de este
módulo que vale la pena memorizar de plano. La entrada de la **fila $i$, columna $j$** del
producto $AB$ es la fila $i$ de $A$ recorrida contra la columna $j$ de $B$: multiplica los
pares y suma los resultados.

La regla de las formas sale directamente de esa descripción. Para recorrer una fila de $A$
contra una columna de $B$ ambas tienen que tener la misma longitud, así que **el número de
columnas de $A$ debe ser igual al número de filas de $B$**. Alinea las formas y el par
compatible se cancela en el medio, dejando la forma de la respuesta en los extremos:

$$
(m \times n) \cdot (n \times p) \longrightarrow (m \times p)
$$

```qcard
{"id":"linalg-multiplication-shape-rule","prompt":"`A` tiene forma `(5, 2)` y `C` tiene forma `(4, 3)`. ¿Qué forma debe tener `B` para que `A @ B @ C` esté definido?","check":{"type":"number","fields":[{"label":"Filas de B","answer":2,"tolerance":0},{"label":"Columnas de B","answer":4,"tolerance":0}],"misses":[{"values":[4,2],"why":"Son los números correctos en el orden equivocado. Las filas de `B` deben coincidir con las columnas de `A`."},{"values":[5,3],"why":"Esa es la forma del producto terminado. `B` tiene que encajar entre `A` y `C`."}]},"answer":"En un producto, las columnas de la matriz izquierda deben ser iguales a las filas de la derecha. `A` tiene 2 columnas, así que `B` necesita 2 filas, y `C` tiene 4 filas, así que `B` necesita 4 columnas. Quedan los números exteriores, así que el producto completo tiene forma `(5, 3)`."}
```

NumPy hará por ti tanto un producto matricial como un producto entrada por entrada, y usa
dos operadores distintos para mantenerlos separados. `@` es el producto de filas por
columnas que acabas de aprender. `*` es el producto entrada por entrada, que empareja
posiciones igual que la suma y no tiene nada que ver con el álgebra lineal. Confundirlos es
el error de NumPy más común de todo este currículo, y es silencioso: para matrices
cuadradas ambos operadores devuelven una respuesta y, salvo en unos pocos casos especiales
como la identidad, no es la misma.

```qcard
{"id":"linalg-at-versus-star","prompt":"`A = [[1, 2], [3, 4]]` y `B = [[2, 0], [1, 3]]` son arreglos de NumPy. ¿Cuál es la entrada superior izquierda de cada resultado?","check":{"type":"number","fields":[{"label":"A @ B","answer":4,"tolerance":0},{"label":"A * B","answer":2,"tolerance":0}],"misses":[{"values":[2,4],"why":"Están intercambiados. `@` recorre una fila contra una columna y suma, y `*` multiplica las dos entradas de la misma posición."},{"values":[2,2],"why":"Eso es correcto para `*`. Para `@`, recorre toda la primera fila de `A` contra toda la primera columna de `B` y suma los productos."}]},"answer":"`@` recorre la fila 1 de `A` contra la columna 1 de `B` y suma, `1*2 + 2*1 = 4`. `*` multiplica las dos entradas de la misma posición, `1*2 = 2`. Con matrices cuadradas del mismo tamaño ambos corren sin error, y por eso es tan fácil no notar la confusión."}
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

Ese último par de líneas es el remate de la sección. La multiplicación entrada por entrada
conmuta, porque la multiplicación de números corrientes conmuta. La multiplicación de
matrices **no**: $AB$ y $BA$ suelen ser matrices distintas, y para formas no cuadradas puede
que una de las dos ni siquiera exista. Ahora el orden es información. Cada secuencia de
puertas que escribas en `01-foundations` depende de esto, y por eso "aplica $H$ y luego $X$"
y "aplica $X$ y luego $H$" son dos circuitos distintos.

```qcard
{"id":"linalg-multiplication-not-commutative","prompt":"`A = [[1, 1], [0, 1]]` y `B = [[2, 0], [0, 3]]`. ¿Cuál es la entrada superior derecha de cada producto?","check":{"type":"number","fields":[{"label":"A @ B","answer":3,"tolerance":0},{"label":"B @ A","answer":2,"tolerance":0}],"misses":[{"values":[2,3],"why":"Están intercambiados. En `A @ B` las filas salen de `A` y las columnas de `B`."},{"values":[3,3],"why":"`A @ B` es correcto. Calcula `B @ A` aparte, con las filas de `B` y las columnas de `A`, porque el orden cambia el resultado."},{"values":[0,0],"why":"Eso es lo que da `A * B`, entrada por entrada. Aquí cada entrada es una fila recorrida contra una columna."}]},"answer":"En `A @ B` esa entrada es `1*0 + 1*3 = 3`, y en `B @ A` es `2*1 + 0*1 = 2`. La multiplicación de matrices no es conmutativa, así que el orden de los factores tiene significado. Con formas no cuadradas puede que uno de los dos órdenes ni siquiera esté definido."}
```

El caso particular más útil de la regla es una matriz por un **vector columna**, es decir
una matriz $n$ por 1. Las formas encajan como $(m \times n) \cdot (n \times 1) \to (m \times 1)$,
así que una matriz recibe un vector columna y devuelve un vector columna. Esa es la imagen
completa: una matriz es una máquina que transforma vectores, y multiplicar por ella es poner
la máquina a funcionar.

```qcard
{"id":"linalg-matrix-times-vector","prompt":"`M = [[2, 1], [0, 3]]` recibe el vector columna `v = [[4], [5]]`. ¿Qué devuelve `M @ v`?","check":{"type":"number","fields":[{"label":"Entrada de arriba","answer":13,"tolerance":0},{"label":"Entrada de abajo","answer":15,"tolerance":0}],"misses":[{"values":[8,19],"why":"Recorriste las columnas de `M` contra `v`. Usa sus filas."},{"values":[8,15],"why":"Falta el 1 de la fila de arriba de `M`. Multiplica al 5 y se suma a la entrada de arriba."}]},"answer":"Cada fila de `M` se recorre contra `v`, así que la entrada de arriba es `2*4 + 1*5 = 13` y la de abajo es `0*4 + 3*5 = 15`. Una matriz `(2, 2)` por un vector columna `(2, 1)` da otro vector columna `(2, 1)`. La matriz recibe un vector y devuelve un vector transformado."}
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

### 4. Transpuesta, submatrices y las propiedades que se cumplen

La **transpuesta** de una matriz, escrita $A^T$, la voltea sobre su diagonal principal: la
fila 1 se vuelve la columna 1, la fila 2 se vuelve la columna 2, y la forma se invierte de
$(m \times n)$ a $(n \times m)$. En NumPy cuesta tres caracteres, `A.T`, y es el signo de
puntuación más común del código cuántico — el bra de `00-prereqs` es una transpuesta con una
conjugación encima.

Cinco hechos cubren toda la transposición. Tres son los aburridos que habrías adivinado, y
la resta sigue la regla de la suma por el mismo motivo:

$$
\begin{aligned}
(A^T)^T &= A \\
(cA)^T &= cA^T \\
(A + B)^T &= A^T + B^T
\end{aligned}
$$

La regla del producto es la que atrapa a la gente, siempre:

$$
(AB)^T = B^T A^T
$$

El orden **se invierte**. No es una errata ni una convención que alguien eligió. Sigue una
sola entrada: la entrada $(i, j)$ de $(AB)^T$ es la entrada $(j, i)$ de $AB$, que es la fila
$j$ de $A$ contra la columna $i$ de $B$. La columna $i$ de $B$ es la fila $i$ de $B^T$, y la
fila $j$ de $A$ es la columna $j$ de $A^T$, así que ese mismo número es la fila $i$ de $B^T$
contra la columna $j$ de $A^T$: la entrada $(i, j)$ de $B^T A^T$.

Las formas sirven de comprobación rápida, y nada más. $(m \times n)(n \times p)$ se
transpone a $(p \times m)$, que es la forma de $B^T A^T$, mientras que $A^T B^T$ es
$(n \times m)(p \times n)$ y ni siquiera está definido a menos que $m = p$. Para matrices
cuadradas de un mismo tamaño los dos órdenes están definidos y tienen la misma forma;
$A^T B^T$ es entonces, sencillamente, otra matriz, como muestra el código de abajo.

El último hecho es una definición, no una identidad. Una matriz cuadrada que es igual a su
propia transpuesta, $A^T = A$, se llama **simétrica**. Verifica las cuatro identidades de una
vez en lugar de creerle a nadie:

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
{"id":"linalg-transpose-shape","prompt":"`A` tiene forma `(2, 5)`, y el número 7 está en su fila 2, columna 4 (contando desde 1). ¿Qué forma tiene `A.T`, y dónde queda el 7?","check":{"type":"number","fields":[{"label":"Filas de A.T","answer":5,"tolerance":0},{"label":"Columnas de A.T","answer":2,"tolerance":0},{"label":"Fila del 7","answer":4,"tolerance":0},{"label":"Columna del 7","answer":2,"tolerance":0}],"misses":[{"values":[5,2,2,4],"why":"La forma es correcta. El 7 también se mueve, porque la fila 2 de `A` se vuelve la columna 2 de `A.T`."},{"values":[2,5,2,4],"why":"Esa es la propia `A`. La transpuesta convierte filas en columnas."}]},"answer":"La transpuesta voltea la matriz sobre su diagonal principal, así que las filas se vuelven columnas. La forma se invierte de `(2, 5)` a `(5, 2)`, y la entrada de la fila 2, columna 4 pasa a la fila 4, columna 2."}
```

```qcard
{"id":"linalg-transpose-of-product","prompt":"El producto `A @ B @ C` está definido. ¿Qué expresión es siempre igual a `(A @ B @ C).T`?","check":{"type":"choice","options":[{"text":"`C.T @ B.T @ A.T`","correct":true},{"text":"`A.T @ B.T @ C.T`","why":"Aquí los factores conservan su orden. Transponer un producto invierte el orden."},{"text":"`B.T @ A.T @ C.T`","why":"`A` y `B` están invertidas, pero `C` se quedó al final. Trata `A @ B` como una sola matriz, y la regla lleva `C.T` al principio."},{"text":"`C.T @ A.T @ B.T`","why":"`C.T` está en su lugar. `A @ B` también es un producto, así que su orden también se invierte."}]},"answer":"Usa la regla del producto dos veces. `((A @ B) @ C).T` es `C.T @ (A @ B).T`, y `(A @ B).T` es `B.T @ A.T`. El orden se invierte porque la entrada `(i, j)` de `(A @ B).T` es la fila `j` de `A` contra la columna `i` de `B`, y eso es la fila `i` de `B.T` contra la columna `j` de `A.T`."}
```

Una matriz que es su propia transpuesta, $A = A^T$, se llama **simétrica**. Las matrices
simétricas son las bien portadas, y aparecen por todas partes más adelante: matrices de
covarianza en aprendizaje automático, hamiltonianos en química, y las primas de valor real
de las matrices hermíticas que introduce `00-prereqs`. No tienes que salir a cazar una:
cualquier matriz cuadrada contiene una matriz simétrica, extraíble en una sola línea.

```qcard
{"id":"linalg-symmetric-definition","prompt":"`S = [[1, 4, p], [q, 2, 6], [5, r, 3]]` es simétrica. ¿Cuánto valen `p`, `q` y `r`?","check":{"type":"number","fields":[{"label":"p","answer":5,"tolerance":0},{"label":"q","answer":4,"tolerance":0},{"label":"r","answer":6,"tolerance":0}],"misses":[{"values":[-5,-4,-6],"why":"Las entradas reflejadas son iguales, con el mismo signo. Con signos opuestos, fuera de la diagonal tendrías `S.T == -S`."}]},"answer":"Una matriz es simétrica cuando es igual a su propia transpuesta, así que la entrada de la fila i, columna j coincide con la de la fila j, columna i. `p`, en la fila 1, columna 3, coincide con el 5 de la fila 3, columna 1. Del mismo modo, `q` coincide con el 4 y `r` con el 6."}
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

Las tres últimas líneas introducen la **submatriz**: elige un conjunto de filas y un conjunto
de columnas, quédate con las entradas donde se cruzan y descarta el resto. Es una operación
humilde con un gran futuro. Seleccionar un bloque de una matriz es la forma en que miras dos cúbits
dentro de un registro de cuatro, como un hamiltoniano se parte en piezas lo bastante
pequeñas para ejecutarse, y como cualquier problema grande se corta en problemas que caben.

Eso es todo el módulo. Sabes resolver un sistema, sumar y escalar una cuadrícula de números,
multiplicar dos matrices en el orden correcto, voltear una y extraerle un pedazo.
[00-prereqs](../00-prereqs/GUIDE.md) toma exactamente estas cinco operaciones y les da
nombres cuánticos: un vector columna se vuelve un estado, una matriz cuadrada se vuelve una
puerta, la transpuesta gana una conjugación y se vuelve la daga, y el producto $Ax$ se
vuelve "aplicar la puerta". No hay que aprender nada nuevo sobre la aritmética. Solo cambia
el vocabulario.

---

## Compruébate

Cinco preguntas que amarran el módulo. Elige o escribe una respuesta, y el sitio la corrige y
te dice por qué. Después cada pregunta vuelve para que la repases, y una que falles vuelve
antes. Si te atascas, abre la pista.

```quiz
{
  "questions": [
    {
      "id": "linalg-quiz-solution-count",
      "q": "El sistema `2x + y = 3` y `6x + 3y = k` tiene infinitas soluciones. ¿Cuánto vale `k`?",
      "hint": "Cada ecuación es una recta, y una solución es un punto que está en las dos. Pregúntate qué tienen que hacer las dos rectas para compartir infinitos puntos.",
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
            "why": "Con `k = 3` las rectas son paralelas y no hay solución. Multiplicar la primera ecuación por 3 también escala su lado derecho."
          },
          {
            "values": [
              1
            ],
            "why": "El lado izquierdo se multiplicó por 3. El lado derecho también se multiplica por 3, y tú lo dividiste."
          }
        ]
      },
      "a": "Infinitas soluciones significa que las dos ecuaciones describen la misma recta. La segunda tiene que ser entonces la primera multiplicada por 3 en ambos lados, así que `k = 9`. Con cualquier otro `k` las rectas son paralelas y no hay solución.",
      "review": "00-linear-algebra#1-ecuaciones-lineales-y-qu-significa-resolver"
    },
    {
      "id": "linalg-quiz-shape-rules",
      "q": "`A` tiene forma `(2, 3)` y `B` tiene forma `(3, 2)`. ¿Cuáles de estas operaciones están definidas? Marca todas las que lo estén.",
      "hint": "Las dos operaciones tienen reglas distintas. La suma empareja entradas por posición. La multiplicación recorre filas contra columnas. Escribe las dos formas una junto a la otra en cada caso.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "`A + B`",
            "why": "La suma exige formas idénticas, y `(2, 3)` es una forma distinta de `(3, 2)`."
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
            "why": "Los números interiores de `(2, 3)` y `(2, 3)` son 3 y 2, y tienen que coincidir. Solo una matriz cuadrada se puede multiplicar por sí misma."
          },
          {
            "text": "`A + B.T`",
            "correct": true
          }
        ]
      },
      "a": "La suma exige formas idénticas, y `B.T` tiene forma `(2, 3)`, la misma que `A`. La multiplicación exige que los números interiores coincidan. `A @ B` es `(2, 3)` por `(3, 2)` y da forma `(2, 2)`, mientras que `B @ A` es `(3, 2)` por `(2, 3)` y da forma `(3, 3)`.",
      "review": "00-linear-algebra#3-multiplicacin-de-matrices"
    },
    {
      "id": "linalg-quiz-matmul-vs-star",
      "q": "Quieres el producto matricial `A @ B` pero escribes `A * B`. ¿Con qué formas devuelve NumPy una respuesta sin error, de modo que la equivocación pasa inadvertida?",
      "hint": "Olvida cuál querías. `*` empareja entradas por posición, igual que la suma. Pregúntate con qué par de formas puede hacerlo.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`A` es `(2, 2)` y `B` es `(2, 2)`",
            "correct": true
          },
          {
            "text": "`A` es `(2, 3)` y `B` es `(3, 2)`",
            "why": "Aquí `A @ B` está definido, pero `*` no puede emparejar las posiciones de una `(2, 3)` con las de una `(3, 2)`. NumPy lanza un error, así que te enteras al momento."
          },
          {
            "text": "`A` es `(2, 3)` y `B` es `(3, 4)`",
            "why": "El producto matricial está definido y tiene forma `(2, 4)`. `*` necesita posiciones que coincidan, así que NumPy lanza un error."
          },
          {
            "text": "`A` es `(3, 3)` y `B` es `(3, 2)`",
            "why": "Las filas coinciden pero las columnas no, 3 contra 2. `*` no puede emparejar las entradas, así que NumPy lanza un error."
          }
        ]
      },
      "a": "`@` recorre la fila `i` de `A` contra la columna `j` de `B` y suma, mientras que `*` empareja entradas por posición. Cuando las dos matrices son cuadradas y del mismo tamaño, ambos operadores funcionan y por lo general devuelven números distintos. La respuesta equivocada llega sin aviso.",
      "review": "00-linear-algebra#3-multiplicacin-de-matrices"
    },
    {
      "id": "linalg-quiz-transpose-of-product",
      "q": "`A` y `B` son dos matrices cuadradas cualesquiera del mismo tamaño. ¿Cómo se calcula la entrada de la fila 1, columna 2 de `(A @ B).T`?",
      "hint": "Primero busca dónde está esa entrada en `A @ B`, antes de que la transpuesta la moviera. Después aplica ahí la regla de filas por columnas.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "Fila 2 de `A` contra columna 1 de `B`",
            "correct": true
          },
          {
            "text": "Fila 1 de `A` contra columna 2 de `B`",
            "why": "Esa es la entrada de la fila 1, columna 2 de `A @ B`. La transpuesta la lleva a la fila 2, columna 1."
          },
          {
            "text": "Fila 1 de `B` contra columna 2 de `A`",
            "why": "Esa es una entrada de `B @ A`. Transponer `A @ B` da `B.T @ A.T`, así que las filas de `B.T` son las columnas de `B`."
          },
          {
            "text": "Fila 1 de `A.T` contra columna 2 de `B.T`",
            "why": "Esa es una entrada de `A.T @ B.T`, el error clásico. El orden de los factores se invierte."
          }
        ]
      },
      "a": "La fila 1, columna 2 de la transpuesta es la fila 2, columna 1 de `A @ B`, que es la fila 2 de `A` contra la columna 1 de `B`. Ese mismo número es la fila 1 de `B.T` contra la columna 2 de `A.T`, y por eso `(A @ B).T` es igual a `B.T @ A.T`. Con matrices cuadradas `A.T @ B.T` también está definido, y por lo general es otra matriz.",
      "review": "00-linear-algebra#4-transpuesta-submatrices-y-las-propiedades-que-se-cumplen"
    },
    {
      "id": "linalg-quiz-symmetric-construction",
      "q": "¿Cuáles de estas son simétricas para toda matriz cuadrada `M`? Marca todas las que lo sean.",
      "hint": "Transpón cada expresión con las reglas de esta lección y mira si vuelves a obtener la misma expresión.",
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
            "why": "Su transpuesta es `M.T @ M.T`, que por lo general es distinta. Con `M = [[1, 1], [0, 1]]` el producto es `[[1, 2], [0, 1]]`, y el 2 no tiene otro 2 al otro lado de la diagonal."
          },
          {
            "text": "`M - M.T`",
            "why": "Su transpuesta es `M.T - M`, los mismos números con el signo contrario."
          },
          {
            "text": "`3 * M`",
            "why": "Escalar no mueve ninguna entrada. Si `M` no es simétrica, `3 * M` tampoco lo es."
          }
        ]
      },
      "a": "Una matriz es simétrica cuando es igual a su propia transpuesta. `(M + M.T).T` es `M.T + M`, la misma suma. `(M.T @ M).T` vuelve a ser `M.T @ M`, porque el orden se invierte y `(M.T).T` es `M`, y `M @ M.T` funciona por la misma razón. Dividir la suma entre 2 da el promedio `(M + M.T) / 2`, que también es simétrico.",
      "review": "00-linear-algebra#4-transpuesta-submatrices-y-las-propiedades-que-se-cumplen"
    }
  ]
}
```

---

## Ejercicios prácticos

Completa estos notebooks en orden. Reserva de 45 a 75 minutos para cada uno: tienen entre
seis y doce ejercicios cortos.

1. **`notebooks/01-linear-equations.ipynb`** — Qué hace lineal a una ecuación, resolver un
   sistema de dos ecuaciones por eliminación y por sustitución, la tricotomía
   una/ninguna/infinitas, y reducir un sistema a su cuadrícula de coeficientes para luego
   sustituir una solución de vuelta con NumPy.

2. **`notebooks/02-matrices-add-subtract.ipynb`** — La forma como lo primero que revisas.
   Suma y resta entrada por entrada, multiplicación por un escalar, la matriz de ceros, y
   los errores de forma que NumPy lanza cuando se rompe la regla.

3. **`notebooks/03-matrix-multiplication.ipynb`** — La regla de filas por columnas a mano, y
   después `@`. Compatibilidad de formas, `@` frente a `*`, la matriz identidad, la no
   conmutatividad, y una matriz aplicada a un vector columna leída como transformación.

4. **`notebooks/04-transpose-submatrix-properties.ipynb`** — La transpuesta y sus cinco
   identidades verificadas numéricamente, por qué `(A @ B).T` invierte el orden, las matrices
   simétricas y las dos construcciones que siempre producen una, y cómo sacar submatrices de
   una cuadrícula mayor borrando una fila y una columna o rebanando un bloque.

---

## Autoevaluación

Cuando termines, deberías poder responder las cinco preguntas de
[Compruébate](#compruébate) sin consultar nada. Si fallas dos o más, repasa el notebook
correspondiente antes de empezar `00-prereqs`.

Una lista corta de cómo se ve "estar listo":

- Vas por `.shape` antes de ir por un operador
- Puedes multiplicar en papel una matriz 2 por 2 y un vector columna 2 por 1, bien, al primer intento
- Nunca escribes `*` cuando quieres decir `@`, y sabes decir qué habría calculado el operador equivocado
- Puedes enunciar la regla de formas de la multiplicación sin titubear
- Escribes `(A @ B).T` como `B.T @ A.T` de forma automática, y puedes explicar por qué se invierte el orden siguiendo una entrada, no contando formas
- Puedes construir una matriz simétrica a partir de cualquier matriz cuadrada en una línea

Si eso se siente rutinario, avanza a [00-prereqs](../00-prereqs/GUIDE.md).

---

## Referencias

### Visual e intuición primero

- [3Blue1Brown — Essence of Linear Algebra](https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab) — Quince episodios cortos que hacen sentir a las matrices como transformaciones en vez de cuadrículas. Los episodios 1-4 acompañan a los notebooks 01 y 03.
- [Immersive Linear Algebra](https://immersivemath.com/ila/index.html) — Un libro gratuito cuyas figuras puedes arrastrar. Los capítulos 1-4 cubren el terreno de este módulo.

### Práctica y ejercitación

- [Khan Academy — Systems of Equations](https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:systems-of-equations) — Eliminación y sustitución, con práctica generada sin límite.
- [Khan Academy — Matrices](https://www.khanacademy.org/math/precalculus/x9e81a4f98389efdf:matrices) — Suma, multiplicación y las reglas de formas, al ritmo de una primera pasada.

### Referencia

- [MIT 18.06 Linear Algebra](https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/) — Las clases de Gilbert Strang. Las lecciones 1-3 van bastante más allá de este módulo; trátalas como el siguiente paso, no como un prerrequisito.
- [NumPy: the absolute basics for beginners](https://numpy.org/doc/stable/user/absolute_beginners.html) — El recorrido oficial por arreglos, formas y broadcasting.
