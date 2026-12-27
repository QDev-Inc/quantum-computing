# Prerrequisitos: De cero a listo para quantum

Este es el módulo de entrada. Si **no tienes formación en computación cuántica**, empieza aquí. Al final de este módulo tendrás la matemática, el código y la intuición que necesitas para comenzar [01-foundations](../01-foundations/GUIDE.md) sin perderte en la notación.

Si ya te sientes cómodo con números complejos, vectores, matrices, NumPy, probabilidad básica y la idea de un cúbit como un vector unitario en C^2, puedes saltar a [01-foundations](../01-foundations/GUIDE.md). Compruébalo antes con el [cuestionario de ubicación](#cuestionario-de-ubicación) al final de esta lección. Tiene diez preguntas, y siete aciertos significan que estás listo.

En sentido contrario: este módulo avanza rápido con las matrices y, para el cuaderno 02, da por hecho que ya sabes multiplicar dos a mano y explicar por qué `A @ B` y `B @ A` no coinciden. Si todavía no es así, dedica unas horas a [00-linear-algebra](../00-linear-algebra/GUIDE.md) primero. Empieza resolviendo dos ecuaciones en papel y termina justo donde empieza este módulo.

## Objetivos de aprendizaje

Al completar esta sección, serás capaz de:

- Usar Python y NumPy para manipular vectores, matrices y números complejos con fluidez
- Leer y escribir notación de Dirac (bra-ket) y traducirla a código NumPy de inmediato
- Explicar en lenguaje sencillo qué es un cúbit, qué es la superposición y qué hace la medición
- Calcular productos internos, productos tensoriales y decidir si una matriz es unitaria
- Razonar sobre probabilidades, muestreo y la regla de Born antes de introducir cualquier formalismo cuántico
- Visualizar estados de un solo cúbit en la esfera de Bloch y predecir resultados de medición

## Prerrequisitos de este módulo de prerrequisitos

- Álgebra de secundaria
- Comodidad al ejecutar Python (no necesitas ser experto)
- Un navegador web. Para trabajar en tu propia máquina, una laptop que pueda ejecutar `pip install numpy matplotlib jupyterlab`

**NO necesitas:** credenciales de AWS, una cuenta de AWS, Docker ni ningún SDK cuántico para completar este módulo. Todo corre en NumPy, en tu navegador o en tu propia máquina.

## Cómo se diferencia este módulo del resto del currículo

El resto del repositorio asume que puedes leer `|psi> = alpha|0> + beta|1>` y que sabes qué significa "unitaria". Este módulo asume que no, y enseña ambas cosas. Cada símbolo formal se introduce primero en lenguaje sencillo, luego se traduce a código NumPy y solo después se escribe en notación matemática.

El notebook 1 está organizado exactamente con esta forma. Los demás se organizan por tema, y todos terminan con la misma autoverificación:

1. **Lenguaje sencillo** — la idea, sin matemática
2. **Código primero** — la idea en NumPy
3. **Notación** — los símbolos formales, mapeados uno a uno de vuelta al código
4. **Autoverificación** — tres ejercicios cortos con respuestas en las celdas de solución compañeras

---

## Configuración (nada que instalar)

Nada que instalar: cada cuaderno se abre en tu navegador. Empieza con [Python & NumPy Warm-Up](notebooks/01-python-numpy-warmup.ipynb), el primer cuaderno. La lista al final de esta lección abre los demás, y las comprobaciones de los ejercicios se ejecutan en la misma pestaña.

<details>
<summary>¿Prefieres tu propia máquina?</summary>

Clona el curso y prepara un entorno virtual desde su raíz:

```bash
git clone https://github.com/QDev-Inc/quantum-computing.git
cd quantum-computing
python -m venv .venv
source .venv/bin/activate    # on Windows: .venv\Scripts\activate
pip install numpy matplotlib jupyterlab ipywidgets
pip install -e . --no-deps   # pone el lib/ del curso en la ruta; no instala nada más
jupyter lab 00-prereqs/notebooks
```

La línea `pip install -e .` hace importable el `lib/` del propio repositorio: ahí viven las comprobaciones de los ejercicios, y sin ella cada celda de comprobación se detiene con `No module named 'lib'`. Sin `make setup`, sin credenciales de AWS, sin roles de IAM. Esos llegan más adelante en `02-hardware`.

</details>

---

## Conceptos

Este módulo cubre seis temas bien delimitados. Cada uno corresponde a un notebook.

### 1. Calentamiento de Python y NumPy

Toda la pila cuántica se construye sobre álgebra lineal, y toda la pila de álgebra lineal en este repositorio se construye sobre NumPy. Antes de tocar un solo cúbit necesitas poder:

- Crear vectores y matrices con `np.array`
- Multiplicarlos con `@`
- Calcular productos punto, normas, conjugados y transpuestas
- Construir matrices por bloques y productos tensoriales (Kronecker) con `np.kron`
- Trabajar con números complejos usando el `1j` integrado de Python

Si esos nombres ya te resultan rutinarios, revisa a vuelo de pájaro el primer notebook y sigue adelante.

### 2. Álgebra lineal para quantum

Necesitas memoria de trabajo de cinco cosas:

- **Vectores** — listas ordenadas de números complejos. Un estado de cúbit es un 2-vector. Un estado de n cúbits es un 2^n-vector.
- **Producto interno** `<a|b>` — mide el solapamiento entre dos estados. Cero significa ortogonales.
- **Norma** — la longitud de un vector. Los estados cuánticos siempre tienen norma 1.
- **Matriz unitaria** — una matriz `U` tal que `U† U = I`. Las matrices unitarias preservan la norma, que es por lo que cada puerta cuántica es unitaria.
- **Producto tensorial** `⊗` — cómo construyes estados de varios cúbits a partir de estados de un solo cúbit.

```qcard
{"id":"prereq-unitary-1","prompt":"¿Cuáles de estas matrices son unitarias y, por tanto, podrían ser una puerta de un cúbit? Marca todas las que lo sean.","check":{"type":"multi","options":[{"text":"`[[0, 1], [1, 0]]`","correct":true},{"text":"`[[1, 0], [0, 1j]]`","correct":true},{"text":"`[[1, 1], [1, -1]]`","why":"Aquí `U† U` es `2I`, así que todo vector sale √2 veces más largo. Dividir la matriz entre √2 la haría unitaria."},{"text":"`[[1, 1], [0, 1]]`","why":"Convierte `[0, 1]`, de longitud 1, en `[1, 1]`, de longitud √2. Una matriz unitaria nunca cambia una longitud."},{"text":"`[[2, 0], [0, 0.5]]`","why":"Duplica la primera amplitud y reduce a la mitad la segunda. `[1, 0]` sale con longitud 2."}]},"answer":"Una matriz es unitaria cuando `U† U = I`, su transpuesta conjugada por ella misma. Entonces conserva la norma de todo vector, y toda puerta debe hacerlo porque los estados cuánticos siempre tienen norma 1. Una entrada `1j` es válida, porque la transpuesta conjugada la convierte en `-1j` y `-1j * 1j` es 1."}
```

NO necesitas valores propios, determinantes ni rango para este módulo. Aparecen más adelante en `03-algorithms` y los introduciremos ahí.

### 3. Probabilidad y medición (aún sin quantum)

La medición cuántica es probabilística. Antes de poder entender la regla de Born necesitas fluidez en probabilidad clásica:

- Una distribución de probabilidad asigna números no negativos que suman 1 a través de los resultados
- "Muestrear" significa extraer un resultado aleatorio de acuerdo con esa distribución
- La distribución empírica de N muestras converge a la distribución verdadera a medida que N crece
- Un **valor esperado** es un promedio ponderado sobre una distribución

Simularemos monedas sesgadas en NumPy hasta que esto se sienta obvio. Luego, en el siguiente notebook, reinterpretaremos la medición cuántica como nada más que muestrear de una distribución calculada a partir de un vector de estado.

Aquí va esa reinterpretación en miniatura, una sección antes. El observable `Z` es solo una regla de puntuación: el resultado `0` puntúa `+1`, el resultado `1` puntúa `-1`, y el valor esperado es el promedio ponderado de esas puntuaciones. Un cúbit que nadie ha tocado da el resultado `0` todas las veces — así que este promedio no requiere ningún cálculo. Comprométete con ello:

```qexpect
{
  "id": "prereq-expect-certain-1",
  "prompt": "Un cúbit fresco empieza en |0⟩ y nadie lo toca (el circuito aplica solo la identidad). El observable Z puntúa el resultado 0 como +1 y el resultado 1 como −1. ¿Cuál es el valor esperado ⟨Z⟩?",
  "program": "I 0",
  "observable": "Z 0",
  "hint": "Un valor esperado es un promedio ponderado: (+1)·P(0) + (−1)·P(1). Aquí la distribución es cierta — P(0) = 1, P(1) = 0 — así que el promedio es igual a la única puntuación que se produce. La certeza es el único caso en el que el promedio a largo plazo y una sola muestra coinciden."
}
```

### 4. Qué es un cúbit, en palabras

La mayoría de las introducciones saltan directo a `|psi> = alpha|0> + beta|1>` y pierden a la gente. Nosotros no. La progresión es:

1. Un bit clásico es una moneda que yace plana: cara o cruz.
2. Un cúbit es una moneda que ha sido **girada**: tiene una dirección hacia la que se inclina, pero solo ves cara o cruz cuando la detienes (mides).
3. La "dirección hacia la que se inclina" se captura con dos números complejos `(alpha, beta)`.
4. La probabilidad de ver cara cuando detienes el giro es `|alpha|^2`.

```qcard
{"id":"prereq-born-rule-1","prompt":"Un cúbit tiene amplitudes `(-0.6, 0.8)`. ¿Cuál es la probabilidad de medir cara, el resultado `|0>`?","check":{"type":"number","fields":[{"label":"P(0)","answer":0.36,"tolerance":0.005}],"misses":[{"values":[-0.6],"why":"Esa es la amplitud. Una probabilidad nunca es negativa, y se obtiene del cuadrado de la magnitud de la amplitud."},{"values":[0.6],"why":"Esa es la magnitud de la amplitud. Todavía hay que elevarla al cuadrado."},{"values":[0.64],"why":"Esa es la probabilidad de cruz, que sale de la segunda amplitud."},{"values":[-0.36],"why":"Elevar al cuadrado quita el signo menos, y una probabilidad nunca es negativa."}]},"answer":"La probabilidad de `|0>` es `|alpha|^2`, la magnitud al cuadrado de la primera amplitud. Aquí es 0.6² = 0.36, y el signo menos no cambia nada. El otro resultado tiene probabilidad 0.8² = 0.64, y las dos suman 1."}
```

Eso es todo. El resto del módulo construye la maquinaria matemática para hacer esto preciso. La intuición se mantiene igual hasta el final del currículo.

Un movimiento está disponible antes de cualquier giro, y la intuición clásica ya lo cubre: la puerta `X` voltea la moneda sin girarla. La moneda empieza con la cara hacia arriba, `|0>`. Predice qué lee detenerla:

```qpredict
{
  "id": "prereq-predict-flip-1",
  "prompt": "Un cúbit empieza como la moneda que yace con cara hacia arriba: |0⟩. La puerta X la voltea sin girarla. ¿Qué resultado lee la medición?",
  "program": "X 0",
  "mode": "top-outcome",
  "hint": "X intercambia las dos amplitudes: (1, 0) se convierte en (0, 1). Toda la probabilidad ahora está en el resultado |1⟩ — no hay aleatoriedad, porque una moneda volteada sigue siendo una moneda definida."
}
```

Leer el volteo de alguien más es una cosa; escribirlo es otra. Este es tu primer circuito — una puerta, una línea:

```qchallenge
{
  "id": "prereq-challenge-flip-1",
  "prompt": "Prepara |1⟩ — la moneda que yace con cruz hacia arriba — partiendo de |0⟩.",
  "qubits": 1,
  "target": { "program": "X 0" },
  "allowedGates": ["X"],
  "hints": [
    "Mira las barras de tu circuito: ¿dónde está el peso y dónde debería estar? El único cúbit aquí es el cúbit 0.",
    "Solo tienes el volteo. Una sola X convierte las amplitudes (1, 0) en (0, 1), que es exactamente |1⟩ — una línea basta."
  ]
}
```

Antes de observar un giro, comprométete con una predicción calificada de en qué caras puede aterrizar una moneda girada:

```qpredict
{
  "id": "prereq-predict-spun-coin-1",
  "prompt": "Gira la moneda: aplica H a un cúbit que empieza en |0⟩. ¿Qué resultados de medición tienen probabilidad distinta de cero?",
  "program": "H 0",
  "mode": "nonzero-states",
  "hint": "H convierte las amplitudes (1, 0) en (1/√2, 1/√2). Ambas amplitudes son distintas de cero, así que ambos resultados pueden ocurrir — cada uno con probabilidad |1/√2|² = 1/2. Una moneda girada puede aterrizar de cualquier lado."
}
```

Ahora observa el giro en acción. Abajo, el cúbit 0 empieza como la moneda que yace plana — `|0>`, cara hacia arriba con certeza. Aplica un Hadamard (`H`) y se convierte en el giro perfectamente equilibrado `|+>`. Esta es toda la historia de la sección 4 en una sola puerta — lee las probabilidades tú mismo.

```qsim
qubits 1
H 0
```

### 5. Notación de Dirac, decodificada

La notación de Dirac es solo NumPy compacto. Construiremos una tabla de traducción uno a uno:

| Dirac | NumPy | Lenguaje sencillo |
|---|---|---|
| `|0>` | `np.array([1, 0])` | El estado "cero" |
| `|1>` | `np.array([0, 1])` | El estado "uno" |
| `<psi|` | `psi.conj()` (como fila) | El "bra" — la transpuesta conjugada de un ket |
| `<a|b>` | `a.conj() @ b` | Producto interno (un número complejo) |
| `|a><b|` | `np.outer(a, b.conj())` | Producto externo (una matriz) |
| `|a> ⊗ |b>` | `np.kron(a, b)` | Producto tensorial (un vector más largo) |
| `U|psi>` | `U @ psi` | Aplicar una puerta |

```qcard
{"id":"prereq-inner-product-1","prompt":"`a = np.array([1, 2j])` y `b = np.array([3, 1])`. ¿Cuánto vale el producto interno `<a|b>`? Da la parte real y la parte imaginaria, el número que multiplica a `1j`.","check":{"type":"number","fields":[{"label":"Parte real","answer":3,"tolerance":0},{"label":"Parte imaginaria","answer":-2,"tolerance":0}],"misses":[{"values":[3,2],"why":"El vector del bra se conjuga, así que su `2j` se vuelve `-2j`. Ese vector es `a`, el de la izquierda."}]},"answer":"En NumPy, `<a|b>` es `a.conj() @ b`. El conjugado de `a` es `[1, -2j]`, así que el resultado es `1*3 + (-2j)*1 = 3 - 2j`. Un producto interno siempre es un solo número complejo."}
```

Un sándwich construido a partir de esa tabla merece mención especial: `<psi|Z|psi>` — bra, matriz, ket — es cómo se escribe cada valor esperado en mecánica cuántica, y no es más que `psi.conj() @ Z @ psi`, con `Z = np.array([[1, 0], [0, -1]])`. Evalúalo para la moneda volteada:

```qexpect
{
  "id": "prereq-expect-sandwich-1",
  "prompt": "Evalúa el sándwich ⟨ψ|Z|ψ⟩ para |ψ⟩ = |1⟩, preparado aplicando X a |0⟩. Z puntúa el resultado 0 como +1 y el resultado 1 como −1. ¿Cuál es el valor esperado?",
  "program": "X 0",
  "observable": "Z 0",
  "hint": "En NumPy esto es psi.conj() @ Z @ psi con psi = [0, 1]. Z invierte el signo de la amplitud |1⟩, así que Z|ψ⟩ = −|ψ⟩ y el producto interno da −1 — la imagen espejo de ⟨0|Z|0⟩ = +1. Ambos son certezas, en extremos opuestos de la escala."
}
```

Al final de este notebook leerás `<0|H|+>` y de inmediato irás por `zero.conj() @ H @ plus` sin pensarlo.

Esa expresión merece una predicción propia. Léela de derecha a izquierda: empieza en `|+>`, aplica `H` y pregunta cuánto del resultado es `|0>`. `|+>` es a su vez `H` aplicada a `|0>`, así que la pregunta es qué hacen dos Hadamard seguidos. Ejecuta la secuencia en tu cabeza y luego comprométete:

```qpredict
{
  "id": "prereq-predict-double-h-1",
  "prompt": "Aplica H dos veces seguidas a un cúbit que empieza en |0⟩. ¿Qué único resultado lee la medición?",
  "program": "H 0\nH 0",
  "mode": "top-outcome",
  "hint": "El primer H produce |+⟩ = (|0⟩ + |1⟩)/√2; el segundo envía |+⟩ de regreso a |0⟩ — eso es exactamente lo que dice ⟨0|H|+⟩ = 1. H es su propia inversa, así que se obtiene el resultado 0 con certeza, no un segundo giro 50/50."
}
```

### 6. Patio de juegos de la esfera de Bloch

La esfera de Bloch es el modelo mental estándar para un solo cúbit. La haremos interactiva: arrastra los deslizadores de `theta` y `phi`, observa cómo se actualiza el estado y observa cómo se actualizan las probabilidades de medición predichas.

Este notebook es donde se consolida la intuición. Si te vas creyendo que

- el polo norte es `|0>`
- el polo sur es `|1>`
- el ecuador es "superposición máxima"
- las rotaciones en la esfera son exactamente lo que hacen las puertas

```qcard
{"id":"prereq-bloch-poles-1","prompt":"¿Cuáles de estos estados se sitúan en el ecuador de la esfera de Bloch? Marca todos los que lo hagan.","check":{"type":"multi","options":[{"text":"`(|0> + |1>)/√2`","correct":true},{"text":"`(|0> - 1j|1>)/√2`","correct":true},{"text":"`0.6|0> + 0.8|1>`","why":"Es una superposición, pero el resultado 1 es más probable, 0.64 contra 0.36. La flecha apunta por debajo del ecuador."},{"text":"`|1>`","why":"Este es el polo sur. Su resultado es seguro, así que está lo más lejos posible de las probabilidades iguales."}]},"answer":"En el ecuador están los estados con probabilidades iguales, donde las dos amplitudes tienen magnitud 1/√2. La fase de la segunda amplitud, como un signo menos o un `1j`, solo decide hacia qué punto del ecuador apunta la flecha. El polo norte es `|0>` y el polo sur es `|1>`."}
```

Demuéstrate el segundo de esos polos. En la esfera, la puerta de volteo `X` es un medio giro que lleva el polo norte al polo sur. Lleva el vector hasta allá y verifica tu colocación:

```qblochtarget
{
  "id": "prereq-bloch-south-1",
  "prompt": "Lleva el vector de Bloch al polo sur — |1⟩, el estado que X prepara a partir de |0⟩.",
  "target": { "program": "X 0" },
  "toleranceDeg": 5,
  "hint": "El ángulo polar θ mide cuánto se ha inclinado la flecha lejos de |0⟩ en el polo norte. El polo sur está del todo abajo: θ = π — y φ no importa, porque todos los meridianos se encuentran en un polo."
}
```

Arrastra $\theta$ abajo y observa cómo el vector de Bloch se balancea desde el polo norte ($\ket{0}$) hacia el ecuador — esto es exactamente lo que hace $R_y(\theta)$. Arrastra la esfera misma para rotar tu vista, o presiona play para barrer la rotación:

```qscrub
qubits 1
RY 0 theta
```

Detén ese barrido en $\theta = \pi/2$ y la flecha descansa en el ecuador — el estado exacto que produjo el Hadamard en la sección 4. Aterriza en él con precisión:

```qblochtarget
{
  "id": "prereq-bloch-equator-1",
  "prompt": "Lleva el vector de Bloch a |+⟩ = (|0⟩ + |1⟩)/√2 — el punto del ecuador donde vive la moneda girada de la sección 4.",
  "target": { "program": "H 0" },
  "toleranceDeg": 5,
  "hint": "Superposición máxima significa probabilidades iguales, lo que fija la flecha en el ecuador: θ = π/2. El signo más elige el meridiano: φ = 0, apuntando a lo largo del eje +X."
}
```

Las puertas no tienen que ir hasta un polo o el ecuador — cualquier inclinación de la flecha es un estado válido. Ajusta una rotación parcial:

```qblochtarget
{
  "id": "prereq-bloch-angle-1",
  "prompt": "Coloca el estado que RY(π/3) prepara a partir de |0⟩: un tercio del camino hacia el polo sur, donde P(0) = 3/4.",
  "target": { "program": "RY 0 1.0472" },
  "toleranceDeg": 5,
  "hint": "RY(θ) inclina la flecha θ radianes lejos del polo norte en el plano φ = 0, así que fija θ = π/3 y deja φ = 0. Cuidado con la trampa de la mitad: P(0) = cos²(θ/2) = cos²(π/6) = 3/4, no cos²(π/3)."
}
```

…entonces estás listo para `01-foundations`.

Aquí está el traspaso. Todo en este módulo te enseñó a **describir** un cúbit: a escribir su estado, leer sus probabilidades y encontrarlo en la esfera. `01-foundations` te entrega los **verbos** — cómo *actuar* sobre ese estado con puertas, *combinar* dos cúbits en un todo inseparable y *leer* la respuesta de vuelta como una medición. La misma moneda girada que conociste aquí, ahora puesta en movimiento.

Un cierre capstone antes de irte. El Cuestionario de ubicación de abajo te pide distinguir `|+>` de `|->`; aquí construyes la mitad `|->` de ese par. El starter gira la moneda de la forma sencilla y aterriza en `|+>` — tu trabajo es incorporar el signo menos:

```qchallenge
{
  "id": "prereq-challenge-minus-1",
  "prompt": "Prepara |−⟩ = (|0⟩ − |1⟩)/√2 — la moneda girada cuyo signo menos la medición sola no puede ver. El starter aterriza en |+⟩; arréglalo.",
  "qubits": 1,
  "target": { "program": "X 0\nH 0" },
  "starter": "H 0",
  "allowedGates": ["X", "H"],
  "hints": [
    "Tus barras quizá ya coinciden con el objetivo: |+⟩ y |−⟩ dan las mismas probabilidades. Compara los signos en las dos líneas de estado y pregúntate qué estado inicial produciría un signo menos.",
    "El orden importa: agregar X después de H no te lleva a ninguna parte, porque X deja |+⟩ sin cambio. Voltea primero, luego gira — H aplicada a |1⟩ pone el signo menos en la amplitud |1⟩: (|0⟩ − |1⟩)/√2."
  ]
}
```

---

## Ejercicios prácticos

Completa estos notebooks en orden. Cada uno toma 20-40 minutos.

1. **`notebooks/01-python-numpy-warmup.ipynb`** — Vectores, matrices, números complejos,
   `np.kron`, `@`. Todo en NumPy, aún sin quantum.

2. **`notebooks/02-linear-algebra-for-quantum.ipynb`** — Productos internos, normas,
   transpuesta conjugada, verificación de unitariedad, productos tensoriales. Verifica propiedades numéricamente.

3. **`notebooks/03-probability-and-measurement.ipynb`** — Distribuciones de probabilidad,
   muestreo, valores esperados, ley de los grandes números. La regla de Born se insinúa al final.

   **`notebooks/03b-complex-numbers.ipynb`** — Números complejos a partir de la única regla
   `i² = −1`: aritmética, magnitud y fase, la fórmula de Euler, y por qué una fase es
   invisible para una sola medición pero decide lo que pasa cuando las amplitudes se suman.
   Hazlo entre los notebooks 3 y 4.

4. **`notebooks/04-what-is-a-qubit.ipynb`** — La metáfora de la moneda que gira, luego la
   definición formal. Construye `|0>`, `|1>`, `|+>`, `|->` como arreglos de NumPy. Calcula sus
   probabilidades de medición a mano.

5. **`notebooks/05-dirac-notation-decoded.ipynb`** — La tabla completa de traducción Dirac-a-NumPy,
   con cada línea de notación validada de forma cruzada por código. Incluye una tarjeta de referencia
   "piedra de Rosetta" al final.

6. **`notebooks/06-bloch-sphere-playground.ipynb`** — Esfera de Bloch interactiva. Deslizadores
   para `theta` y `phi`, barras de probabilidad en vivo.

**Scripts:**

- `scripts/check_prereqs.py` — Ejecuta desde la terminal: `python 00-prereqs/scripts/check_prereqs.py`
  para verificar que tu entorno tiene NumPy, Matplotlib, JupyterLab e ipywidgets instalados,
  y que estás en Python 3.10 o más reciente.

---

## Autoevaluación

Cuando termines, haz el **Cuestionario de ubicación** al final de esta GUIDE sin consultar
nada. Siete aciertos de diez significan que estás listo para `01-foundations`. Con menos,
vuelve a los capítulos que enlazan las preguntas que fallaste y repasa primero sus notebooks.

A estas alturas ya puedes hacer esto, y el cuestionario pone a prueba varias de estas cosas:

- Puedes escribir una matriz unitaria 2x2 en NumPy y verificar `U† U = I` en dos líneas
- Puedes calcular de memoria la probabilidad de medir `|0>` a partir de un vector de estado
  (es `|alpha|^2` donde `alpha` es la primera amplitud)
- Puedes traducir `<0|H|+>` a NumPy sin pausar
- Puedes explicar en una oración por qué la medición es probabilística
- Puedes dibujar `|+>` en una esfera de Bloch

Cuando el cuestionario diga que puedes empezar en Fundamentos, avanza a [01-foundations](../01-foundations/GUIDE.md).

---

## Referencias

### Visual e intuición primero

- [Quantum Country](https://quantum.country/qcvc) — El ensayo de repetición espaciada de Andy Matuschak y Michael Nielsen.
  El mejor recurso web de cero a quantum.
- [3Blue1Brown — Essence of Linear Algebra](https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab) — Álgebra lineal visual. Mira los episodios 1-9 antes del notebook 02.
- [Bloch Sphere Visualization](https://www.youtube.com/watch?v=vUVkS1XZVCg) — Looking Glass Universe, 12 min, explicación intuitiva de la esfera de Bloch.

### Fundamentos matemáticos

- [Khan Academy — Linear Algebra](https://www.khanacademy.org/math/linear-algebra) — Gratis, con ritmo propio y problemas de práctica. Las secciones de vectores y matrices bastan.
- [Khan Academy — Probability](https://www.khanacademy.org/math/statistics-probability/probability-library) — Distribuciones, valor esperado, muestreo.

### Ir más lejos (después de este módulo)

- [Qiskit Textbook: Linear Algebra](https://learning.quantum.ibm.com/course/basics-of-quantum-information/single-systems) — Compañero interactivo, cubre el mismo material con marco cuántico.
- [Nielsen & Chuang, Chapter 2](https://www.cambridge.org/highereducation/books/quantum-computation-and-quantum-information/01E10196D0A682A6AEFFEA52D53BE9AE) — La referencia canónica. Léelo después de este módulo, no antes.

---

## Cuestionario de ubicación

Diez preguntas que te dicen por dónde empezar. Siete aciertos significan que estás listo para
`01-foundations`. Elige o escribe cada respuesta sin consultar nada. El sitio la corrige, te
dice por qué, cuenta tus aciertos y te indica adónde ir, y cada pregunta que falles enlaza al
capítulo que la enseña.

Si no sabes una, di "No lo sé". Es una respuesta honesta y cuenta como fallo. Todas las
preguntas vuelven más adelante para que las repases, y las que falles vuelven antes.

```quiz
{
  "questions": [
    {
      "id": "prereq-numpy-matmul-vs-elementwise",
      "q": "`M = np.array([[1, 2], [3, 4]])` y `v = np.array([10, 1])`. ¿Qué línea aplica la matriz `M` al vector `v`, y qué devuelve?",
      "hint": "Un operador empareja entradas por posición y no suma nada. El otro recorre cada fila de `M` a lo largo de `v` y suma los productos. Calcula a mano ese segundo resultado.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`M @ v`, que devuelve `[12, 34]`",
            "correct": true
          },
          {
            "text": "`M * v`, que devuelve `[12, 34]`",
            "why": "Los números son los de `M` aplicada a `v`, pero `*` multiplica entrada por entrada y nunca suma. Devuelve una cuadrícula de 2 por 2."
          },
          {
            "text": "`M @ v`, que devuelve `[13, 24]`",
            "why": "El operador es correcto. Esos números salen de recorrer las columnas de `M` contra `v`, y la regla usa sus filas."
          },
          {
            "text": "`M * v`, que devuelve `[[10, 2], [30, 4]]`",
            "why": "`*` sí devuelve esa cuadrícula, pero los productos nunca se sumaron. Una matriz aplicada a un vector da un vector."
          }
        ]
      },
      "a": "`@` es multiplicación matricial, así que las entradas son `1*10 + 2*1 = 12` y `3*10 + 4*1 = 34`. `*` multiplica elemento a elemento y devuelve la cuadrícula `[[10, 2], [30, 4]]`. No lanza ningún error, así que nada te avisa si escribes el operador equivocado.",
      "review": "00-prereqs#1-calentamiento-de-python-y-numpy"
    },
    {
      "id": "prereq-conj-transpose",
      "q": "`M = [[1, 2+1j], [3j, 4]]`. ¿Cuál es `M†`, su transpuesta conjugada?",
      "hint": "Son dos operaciones, en cualquier orden. Una cambia solo las partes imaginarias y la otra cambia solo las posiciones.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`[[1, -3j], [2-1j, 4]]`",
            "correct": true
          },
          {
            "text": "`[[1, 3j], [2+1j, 4]]`",
            "why": "Esta es `M.T`. Las filas se volvieron columnas, pero las partes imaginarias conservaron su signo."
          },
          {
            "text": "`[[1, 2-1j], [-3j, 4]]`",
            "why": "Esta es `M.conj()`. Los signos cambiaron, pero cada entrada se quedó en su lugar."
          },
          {
            "text": "`[[1, -3j], [-2-1j, 4]]`",
            "why": "El conjugado cambia solo el signo de la parte imaginaria. La parte real 2 sigue siendo positiva."
          }
        ]
      },
      "a": "En NumPy es `M.conj().T`. El conjugado convierte `2+1j` en `2-1j` y `3j` en `-3j`, y la transpuesta intercambia sus dos posiciones. En una matriz compleja, usar solo `.T` es un error común.",
      "review": "00-prereqs#1-calentamiento-de-python-y-numpy"
    },
    {
      "id": "prereq-unitary-property",
      "q": "`c` es un número positivo y `U = c * [[3, 4], [4, -3]]` es unitaria. ¿Cuánto vale `c`?",
      "hint": "Escribe la condición de una matriz unitaria, con su transpuesta conjugada y la identidad. Después mira qué longitud tiene cada columna de `[[3, 4], [4, -3]]`.",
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
            "why": "`U† U` contiene `c` dos veces, una por cada factor. Así que `c²` es 1/25, y falta sacar la raíz cuadrada."
          },
          {
            "values": [
              0.142857
            ],
            "why": "Dividiste entre 3 + 4. La longitud de una columna es la raíz cuadrada de 3² + 4²."
          },
          {
            "values": [
              5
            ],
            "why": "5 es la longitud de cada columna. Tienes que dividir entre ella para que la longitud baje a 1."
          }
        ]
      },
      "a": "Una matriz es unitaria cuando `U† U = I`. Para `[[3, 4], [4, -3]]` ese producto es `25 I`, y el factor `c` entra dos veces, así que `c² * 25 = 1` y `c = 1/5`. Entonces cada columna tiene longitud 1 y la matriz conserva la norma de cualquier estado.",
      "review": "00-prereqs#2-lgebra-lineal-para-quantum"
    },
    {
      "id": "prereq-born-rule-complex-amplitudes",
      "q": "`psi = [(1 + 2j)/3, 2/3]`. ¿Cuánto valen `P(0)` y `P(1)`? Puedes dar una fracción o dos decimales.",
      "hint": "Eleva al cuadrado la magnitud de cada amplitud. La magnitud de `a + bj` es la longitud de la flecha `(a, b)`. Las dos probabilidades deben sumar 1.",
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
            "why": "Sumaste 1 y 2 antes de elevar al cuadrado. La magnitud al cuadrado de `1 + 2j` es 1² + 2² = 5."
          },
          {
            "values": [
              0.1111,
              0.4444
            ],
            "why": "La parte imaginaria también cuenta. La magnitud al cuadrado de `1 + 2j` es 1² + 2² = 5."
          },
          {
            "values": [
              0.7454,
              0.6667
            ],
            "why": "Esas son las magnitudes de las amplitudes. Elévalas al cuadrado y sumarán 1."
          },
          {
            "values": [
              0.4444,
              0.5556
            ],
            "why": "Están intercambiadas. La primera amplitud corresponde al resultado 0."
          }
        ]
      },
      "a": "Una probabilidad es la magnitud al cuadrado de una amplitud. Para `(1 + 2j)/3` es (1² + 2²)/9 = 5/9, y para `2/3` es 4/9. Suman 1, como debe ser.",
      "review": "00-prereqs#4-qu-es-un-cbit-en-palabras"
    },
    {
      "id": "prereq-dirac-to-numpy-inner-product",
      "q": "`a` y `b` son estados de un cúbit con amplitudes complejas, y `U` es una puerta. ¿Qué línea de NumPy calcula `<a|U|b>`?",
      "hint": "Traduce los símbolos uno por uno con la tabla de la sección 5. Decide cuál de los dos vectores es el bra, y qué les hace un bra a sus amplitudes.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`a.conj() @ U @ b`",
            "correct": true
          },
          {
            "text": "`a @ U @ b`",
            "why": "Un bra es el conjugado de su vector. Sin `.conj()` el resultado puede salir mal en cuanto `a` tenga parte imaginaria."
          },
          {
            "text": "`b.conj() @ U @ a`",
            "why": "Esto es `<b|U|a>`. El bra es el vector escrito a la izquierda, que es `a`."
          },
          {
            "text": "`a.conj() * U * b`",
            "why": "`*` multiplica elemento a elemento y devuelve una cuadrícula de 2 por 2. `<a|U|b>` es un solo número."
          }
        ]
      },
      "a": "El bra `<a|` se vuelve `a.conj()`, la puerta se queda en el medio, el ket `|b>` es simplemente `b`, y cada unión es un `@`. El resultado es un número complejo. Del mismo modo, `<0|H|+>` es `zero.conj() @ H @ plus`, que es igual a 1.",
      "review": "00-prereqs#5-notacin-de-dirac-decodificada"
    },
    {
      "id": "prereq-kronecker-two-qubit",
      "q": "El cúbit 0 está en `0.6|0> + 0.8|1>` y el cúbit 1 está en `|1>`, así que el par es `np.kron([0.6, 0.8], [0, 1])`. ¿Cuáles son sus cuatro amplitudes? Las etiquetas se leen `|q0 q1>`.",
      "hint": "Cada entrada del primer vector multiplica una copia completa del segundo, y las copias van una tras otra. El cúbit 1 es seguro, así que pregúntate qué etiquetas son imposibles.",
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
            "why": "Eso es `np.kron([0, 1], [0.6, 0.8])`, con los dos cúbits intercambiados. El orden de los argumentos importa."
          },
          {
            "values": [
              0,
              0.36,
              0,
              0.64
            ],
            "why": "Esas son las probabilidades. El vector de estado contiene las amplitudes, antes de elevar al cuadrado."
          }
        ]
      },
      "a": "El resultado es `[0.6*0, 0.6*1, 0.8*0, 0.8*1]`, que es `[0, 0.6, 0, 0.8]`. El cúbit 1 siempre es 1, así que solo `|01>` y `|11>` tienen peso. Un estado de dos cúbits necesita cuatro amplitudes, en el orden `|00>`, `|01>`, `|10>`, `|11>`.",
      "review": "00-prereqs#2-lgebra-lineal-para-quantum"
    },
    {
      "id": "prereq-bloch-plus-minus",
      "q": "En la esfera de Bloch, `θ` se mide hacia abajo desde el polo norte y `φ` alrededor del ecuador, empezando en `|+>`. ¿Qué ángulos dan `|->`? Responde en grados, con `φ` entre 0 y 360.",
      "hint": "Escribe `|->` como una suma de `|0>` y `|1>`. Las probabilidades de los dos resultados fijan `θ`, y el signo delante de `|1>` fija `φ`.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "θ (grados)",
            "answer": 90,
            "tolerance": 0
          },
          {
            "label": "φ (grados)",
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
            "why": "Eso es `|+>`. El signo menos te lleva al lado opuesto del ecuador."
          },
          {
            "values": [
              180,
              0
            ],
            "why": "`θ = 180` es el polo sur, que es `|1>`. `|->` tiene probabilidades iguales, así que está en el ecuador."
          },
          {
            "values": [
              90,
              90
            ],
            "why": "Eso es `(|0> + 1j|1>)/√2`, solo a mitad de camino. Un signo menos es una fase de 180 grados."
          }
        ]
      },
      "a": "`|->` es `(|0> - |1>)/√2`. Sus dos resultados son igual de probables, así que está en el ecuador, en `θ = 90`. El signo menos es una fase de 180 grados, que lo pone en el lado opuesto a `|+>`. En el eje X, `|+>` está en el extremo positivo y `|->` en el negativo.",
      "review": "00-prereqs#6-patio-de-juegos-de-la-esfera-de-bloch"
    },
    {
      "id": "prereq-bloch-polar-p0",
      "q": "Un cúbit tiene `P(0) = 1/4`. ¿Cuál es su ángulo polar `θ` en la esfera de Bloch? Responde en grados, de 0 a 180.",
      "hint": "`P(0) = cos²(θ/2)`. Trabaja hacia atrás, y recuerda que la fórmula usa la mitad del ángulo.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "θ (grados)",
            "answer": 120,
            "tolerance": 0.5
          }
        ],
        "misses": [
          {
            "values": [
              60
            ],
            "why": "Eso es `θ/2`. Duplícalo para obtener el ángulo en la esfera."
          },
          {
            "values": [
              135
            ],
            "why": "Eso supone que `P(0)` baja en línea recta de un polo al otro. En realidad sigue `cos²(θ/2)`."
          },
          {
            "values": [
              151
            ],
            "why": "Usaste `cos(θ/2) = 1/4`. El coseno va al cuadrado, así que `cos(θ/2)` es 1/2."
          }
        ]
      },
      "a": "`P(0) = cos²(θ/2)`, así que `cos(θ/2)` es 1/2, `θ/2` es 60 grados y `θ` es 120 grados. El estado está por debajo del ecuador, lo que encaja porque el resultado 1 es el más probable.",
      "review": "00-prereqs#6-patio-de-juegos-de-la-esfera-de-bloch"
    },
    {
      "id": "prereq-plus-minus-same-z-stats",
      "q": "Una máquina te entrega muchos cúbits, todos en `|+>` o todos en `|->`. ¿Cómo puedes averiguar en cuál?",
      "hint": "Escribe ambos estados como `(|0> ± |1>)/√2`. Pregúntate qué hace la regla de Born con el signo, y después qué le hace a cada estado cada puerta que conoces.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "Aplica `H` y luego mide. `|+>` siempre da 0 y `|->` siempre da 1.",
            "correct": true
          },
          {
            "text": "Mídelos todos. El signo menos hace que el resultado 1 salga menos con `|->`.",
            "why": "La probabilidad del resultado 1 es la magnitud al cuadrado de su amplitud, y elevar al cuadrado quita el signo. Los dos estados dan 1 la mitad de las veces."
          },
          {
            "text": "Mide cada uno dos veces seguidas. El signo aparece en el segundo resultado.",
            "why": "La primera medición deja el cúbit en el estado que encontró, así que la segunda repite el mismo resultado. El signo ya se perdió."
          },
          {
            "text": "No puedes. Un signo entre amplitudes nunca cambia el resultado de un circuito.",
            "why": "El signo es invisible para una medición directa. Una puerta que combina las dos amplitudes lo convierte en una diferencia que se puede medir."
          }
        ]
      },
      "a": "Medidos directamente, los dos estados dan 0 y 1 la mitad de las veces cada uno, porque la regla de Born solo ve `|alpha|^2` y `|beta|^2` y el signo no sobrevive al cuadrado. `H` es su propia inversa, así que devuelve `|+>` a `|0>` y `|->` a `|1>`. Esos dos dan resultados distintos todas las veces.",
      "review": "00-prereqs#6-patio-de-juegos-de-la-esfera-de-bloch"
    },
    {
      "id": "prereq-born-rule-sentence",
      "q": "Preparas el estado `0.5|0> + beta|1>` 1000 veces y mides cada copia una vez. ¿Cuántas veces esperas el resultado 1?",
      "hint": "No necesitas `beta`. Halla primero la probabilidad del otro resultado, y recuerda cuánto suman las dos probabilidades.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Veces que sale 1",
            "answer": 750,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              500
            ],
            "why": "Una amplitud de 0.5 no es una probabilidad de 0.5. La probabilidad es su magnitud al cuadrado, 0.25."
          },
          {
            "values": [
              250
            ],
            "why": "Esas son las veces que esperas el resultado 0. Las demás copias dan 1."
          },
          {
            "values": [
              866
            ],
            "why": "Eso usa la magnitud de `beta`, unos 0.866. La probabilidad es su cuadrado."
          }
        ]
      },
      "a": "La regla de Born dice que medir `alpha|0> + beta|1>` da 0 con probabilidad `|alpha|^2` y 1 con probabilidad `|beta|^2`. Aquí P(0) = 0.5² = 0.25, y las dos suman 1, así que P(1) = 0.75. Esperas 750 de las 1000, y una ejecución real queda cerca de ese número.",
      "review": "00-prereqs#4-qu-es-un-cbit-en-palabras"
    }
  ],
  "placement": {
    "pass": 7,
    "next": "01-foundations"
  }
}
```
