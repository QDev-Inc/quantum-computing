# Fundamentos de computación cuántica

En los prerrequisitos aprendiste a **describir** un cúbit: a hacer girar la moneda, anotar hacia
dónde se inclina y leer las probabilidades de cara o cruz. Eso es un sustantivo. Este módulo trata de
los **verbos**: cómo *actuar* sobre un cúbit, *combinar* dos de ellos en algo sin sombra
clásica y *leer* la respuesta de vuelta.

Al final habrás construido, a mano, el estado de dos cúbits más importante de toda la
computación cuántica — y habrás visto, en pantalla, lo que Einstein llamó
«espeluznante». Todo aquí corre en vivo en tu navegador; sin instalación, sin cuenta de AWS, sin costo.

> **Saldrás capacitado para** ubicar cualquier estado de un solo cúbit en la esfera de Bloch, impulsarlo
> con puertas, razonar sobre la medición como muestreo, y preparar y poner a prueba pares entrelazados con
> el SDK de Amazon Braket. **Necesitarás primero:** el módulo de prerrequisitos (notación de Dirac,
> vectores unitarios en $\mathbb{C}^2$, la regla de Born, NumPy básico). Si $\ket{\psi} = \alpha\ket{0} + \beta\ket{1}$
> se lee con claridad, estás listo.

---

## El cúbit, en un aliento

Un bit clásico se queda en 0 o en 1. Un cúbit vive en una superposición de ambos:

$$
\ket{\psi} = \alpha\ket{0} + \beta\ket{1}, \qquad |\alpha|^2 + |\beta|^2 = 1
$$

Los dos números complejos $\alpha$ y $\beta$ son **amplitudes** — la versión precisa de «hacia
dónde se inclina la moneda en giro». Como vector, $\ket{0} = \begin{bmatrix} 1 \\ 0 \end{bmatrix}$ y
$\ket{1} = \begin{bmatrix} 0 \\ 1 \end{bmatrix}$, de modo que un cúbit es simplemente un vector unitario en
$\mathbb{C}^2$.

Aquí la moneda en giro se vuelve literal. El cúbit 0 empieza plano en $\ket{0}$; un Hadamard ($H$) lo pone
a girar en la superposición perfectamente equilibrada $\ket{+}$. Lee las barras de amplitud y
el estado de Dirac abajo — este es todo el sustantivo en una sola puerta:

```qsim
qubits 1
H 0
```

Una sutileza en la que te apoyarás a cada rato: una **fase global** $e^{i\gamma}\ket{\psi}$
no cambia nada que puedas medir. Solo la fase *relativa* entre las partes $\ket{0}$ y $\ket{1}$
es física. Guarda esa idea — es por eso que funciona la esfera de Bloch.

```qcard
{"id":"found-global-phase-1","prompt":"¿Cuál de estos estados no se puede distinguir de `(|0⟩ + |1⟩)/√2` con ninguna medición?","check":{"type":"choice","options":[{"text":"`(−|0⟩ − |1⟩)/√2`","correct":true},{"text":"`(|0⟩ − |1⟩)/√2`","why":"El signo menos está solo en la parte `|1⟩`, así que es una fase relativa. Es otro estado, aunque los dos den 0 la mitad de las veces."},{"text":"`(|0⟩ + i|1⟩)/√2`","why":"La i está solo en la parte `|1⟩`, así que es una fase relativa, y la fase relativa se puede medir."},{"text":"`(i|0⟩ − i|1⟩)/√2`","why":"Saca el factor común i y queda `(|0⟩ − |1⟩)/√2`. Sus dos partes siguen difiriendo en un signo menos, que es una fase relativa."}]},"answer":"Multiplica `(|0⟩ + |1⟩)/√2` por −1 y obtienes `(−|0⟩ − |1⟩)/√2`. El factor está en las dos partes, así que es una fase global y no cambia nada que puedas medir. Un factor en una sola parte cambia la fase relativa entre `|0⟩` y `|1⟩`, y esa sí es física."}
```

## Medición — lo que cuesta «mirar»

Antes de actuar sobre un cúbit, hay que ser honestos sobre lo que ocurre cuando lo *miramos*,
porque mirar es destructivo. La medición en la base computacional es **probabilística e
irreversible**:

- La probabilidad del resultado $\ket{x}$ es $|\braket{x}{\psi}|^2$ — la **regla de Born**.
- El acto de medir **colapsa** el estado al resultado que obtuviste. Mide $\ket{+}$,
  ve «0», y el cúbit es ahora $\ket{0}$ — el resto de la superposición se fue para siempre.

Así que una sola medición casi no te dice nada. Para ver la *distribución* que codifica un estado,
lo preparas, mides y repites — cada ejecución es un **shot**. El histograma empírico se va acercando
a las probabilidades verdaderas de la regla de Born conforme crece el número de shots, y una corrida concreta puede no dar en ellas.
Esa convergencia es toda la razón por la que el hardware cuántico real se cobra por shot.

```qcard
{"id":"found-shots-1","prompt":"Un estado tiene P(0) = 0.5. Ejecutas 100 shots en un simulador perfecto, sin ruido, y cuentas 57 ceros. ¿Qué explica el 57?","check":{"type":"choice","options":[{"text":"Cada shot es un sorteo al azar, así que 100 pueden caer así de lejos de 50.","correct":true},{"text":"La P(0) verdadera debe estar cerca de 0.57, porque el simulador no tiene ruido.","why":"El estado fija P(0) en 0.5. Un simulador sin ruido también sortea cada shot, así que un solo conteo de 100 no revela la probabilidad exacta."},{"text":"El simulador tiene un fallo, porque una ejecución sin ruido da 50 ceros exactos.","why":"Sin ruido significa que las puertas y la lectura no cometen errores. El resultado de cada shot sigue siendo aleatorio, así que los conteos varían de una ejecución a otra."},{"text":"Los primeros shots colapsaron el estado, y los siguientes ya midieron `|0⟩`.","why":"Cada shot parte de un estado recién preparado. El colapso de un shot no pasa al siguiente."}]},"answer":"Medir es un sorteo con las probabilidades de la regla de Born, incluso en una máquina perfecta. Un histograma finito se dispersa alrededor de ellas, y la dispersión de la fracción se reduce al crecer el número de shots. Una ejecución finita puede coincidir exactamente con las probabilidades, pero solo por suerte."}
```

Ejecútalo tú mismo. Esto es $\ket{+}$ de nuevo; dispara 1 shot, luego 10, 100, 1,000, 10,000 y observa
cómo las barras se asientan sobre la línea 50/50 que predice la regla de Born:

```qshots
qubits 1
H 0
```

Esa brecha entre «lo que muestra un shot» y «lo que el estado realmente es» es la textura de todos
los experimentos cuánticos. Tenlo presente: toda afirmación que hagamos sobre un estado es en realidad una afirmación
sobre un histograma.

## Puertas como rotaciones

Ahora los verbos. Una **puerta** cuántica es una matriz unitaria — una transformación que preserva la longitud
(así un vector unitario sigue siendo unitario). En un solo cúbit hay una imagen mucho más amigable
que las matrices: **cada puerta es una rotación de la esfera de Bloch.** El polo norte es $\ket{0}$,
el polo sur es $\ket{1}$, el ecuador es superposición máxima, y una puerta simplemente gira la
flecha.

Desplázate por una rotación y observa cómo ocurre — la flecha deja el polo norte, barre
el ecuador y aterriza en el polo sur:

```qscrolly
{"beats":[{"caption":"Empieza en el polo norte: el estado base, |0>. Toda la amplitud se asienta en |0>.","theta":0},{"caption":"Una rotación inclina la flecha hacia el ecuador — el cúbit es ahora una superposición igual de |0> y |1>.","theta":1.5707963267948966},{"caption":"Empuja la rotación más y la flecha rebasa el ecuador: |1> crece mientras |0> se desvanece.","theta":2.0943951023931953},{"caption":"En el polo sur el medio giro está completo — una sola puerta ha llevado |0> hasta |1>.","theta":3.141592653589793}]}
```

```qcard
{"id":"found-gate-rotation-1","prompt":"Una puerta de un solo cúbit inclina la flecha de `|0⟩` desde el polo norte hasta un punto del ecuador. ¿A dónde manda esa misma puerta la flecha de `|1⟩`?","check":{"type":"choice","options":[{"text":"Al punto opuesto del ecuador","correct":true},{"text":"Al mismo punto del ecuador que `|0⟩`","why":"Dos flechas distintas se volverían una sola, y ninguna rotación hace eso. Una rotación conserva el ángulo entre dos flechas cualesquiera."},{"text":"Al polo norte, intercambiando su lugar con `|0⟩`","why":"Los polos se intercambian solo cuando la puerta lleva `|0⟩` hasta el polo sur. Aquí se detuvo en el ecuador."},{"text":"A ningún lado, se queda en el polo sur","why":"La puerta gira la esfera entera. Si el polo sur se quedara quieto, el polo norte también se habría quedado quieto."}]},"answer":"Una puerta rota la esfera de Bloch entera, como una bola rígida. `|0⟩` y `|1⟩` empiezan en los extremos opuestos de una línea que pasa por el centro, así que siguen siendo opuestos. Cuando uno cae en el ecuador, el otro cae en el ecuador, del lado contrario."}
```

Construye un estado a mano y siéntelo. Arrastra $\theta$ (qué tan lejos del polo norte) y $\phi$ (qué tan
lejos alrededor) y observa las amplitudes, las probabilidades y la secuencia de puertas que produce
tu estado:

```qbloch
```

La parametrización que acabas de manejar es exactamente

$$
\ket{\psi} = \cos\tfrac{\theta}{2}\ket{0} + e^{i\phi}\sin\tfrac{\theta}{2}\ket{1},
$$

y las puertas de rotación son cómo llegas a cualquier punto de la esfera:

- $R_x(\theta)$, $R_y(\theta)$, $R_z(\theta)$ rotan un ángulo $\theta$ alrededor de los ejes X, Y, Z.

Observa una rotación continua puerta a puerta. $R_y(\theta)$ inclina la flecha fuera del polo norte;
arrastra la esfera para mirar alrededor, o pulsa play para barrer $\theta$ y ver cómo $R_y(\theta)\ket{0}$
traza el meridiano de $\ket{0}$ a $\ket{1}$:

```qscrub
qubits 1
RY 0 theta
```

Has visto rotaciones barrer la flecha; ahora coloca un estado tú mismo. Ajusta $\theta$ y
$\phi$ hasta que tu vector se asiente en el marcador objetivo, luego pulsa Comprobar posición — tu colocación se califica
por cuántos grados de arco te separan de él, y un acierto limpio programa esta habilidad para
repaso espaciado:

```qblochtarget
{
  "id": "found-bloch-plus-1",
  "prompt": "Lleva el vector de Bloch a |+⟩ = (|0⟩ + |1⟩)/√2 — el estado que H prepara a partir de |0⟩.",
  "target": { "program": "H 0" },
  "toleranceDeg": 5,
  "hint": "θ inclina la flecha lejos de |0⟩ en el polo norte; φ la gira alrededor del ecuador. |+⟩ se asienta en el ecuador (θ = π/2) con φ = 0, apuntando a lo largo de +X."
}
```

No toda rotación es un medio giro limpio — detente a medias y *sesgas* la moneda en lugar de
voltearla. $R_y(2.2143)$ gira la flecha unos 127° desde $\ket{0}$, sin llegar a los 180° completos
que alcanzan $\ket{1}$. Comprométete con una predicción antes de que el simulador responda:

```qpredict
{
  "id": "found-ry-bias-1",
  "prompt": "RY(2.2143) gira la flecha unos 127° desde |0⟩. ¿Cuál resultado de medición individual es el más probable para este estado? Compromete tu predicción y luego revela.",
  "program": "RY 0 2.2143",
  "mode": "top-outcome",
  "hint": "P(1) = sin²(θ/2), y aquí θ ≈ 2.2143 > π/2 — la flecha cruzó el ecuador, así que sin²(θ/2) = 0.8 y la mayoría de la amplitud se asienta en |1⟩. La trampa es pensar que cualquier cosa corta de un medio giro completo aún favorece |0⟩; el ecuador es el punto de inflexión, no el polo."
}
```

## Las puertas con nombre, y lo que hace la fase

Con la geometría en la mano, las puertas con nombre son solo rotaciones especiales memorables. Aquí está la
tarjeta de referencia — pero ya sabes qué *hace* cada una antes de leer su matriz:

| Puerta | Efecto | Matriz |
|---|---|---|
| $X$ (NOT) | $\ket{0}\leftrightarrow\ket{1}$ — un medio giro alrededor de X | $\begin{bmatrix} 0 & 1 \\ 1 & 0 \end{bmatrix}$ |
| $Y$ | medio giro alrededor de Y | $\begin{bmatrix} 0 & -i \\ i & 0 \end{bmatrix}$ |
| $Z$ | volteo de fase en $\ket{1}$ — medio giro alrededor de Z | $\begin{bmatrix} 1 & 0 \\ 0 & -1 \end{bmatrix}$ |
| $H$ | intercambia los ejes Z y X; hace $\ket{0}\to\ket{+}$ | $\tfrac{1}{\sqrt{2}}\begin{bmatrix} 1 & 1 \\ 1 & -1 \end{bmatrix}$ |
| $S$ | cuarto de giro alrededor de Z (fase $\pi/2$ en $\ket{1}$) | $\begin{bmatrix} 1 & 0 \\ 0 & i \end{bmatrix}$ |
| $T$ | octavo de giro alrededor de Z (fase $\pi/4$ en $\ket{1}$) | $\begin{bmatrix} 1 & 0 \\ 0 & e^{i\pi/4} \end{bmatrix}$ |

El hecho profundo que se esconde aquí: toda puerta de un solo cúbit se factoriza como
$U = R_z(\alpha)\,R_y(\beta)\,R_z(\gamma)$ salvo fase global. Tres rotaciones llegan a cualquier punto
de la esfera — por eso bastan esas pocas puertas.

Las puertas de fase $S$ y $Z$ de esa tabla parecen inertes — aplica una y ninguna barra de probabilidad
se mueve. En la esfera son todo lo contrario: cada una gira la flecha alrededor del eje vertical.
Demuéstralo dos veces. Primero, alcanza $\ket{i} = (\ket{0} + i\ket{1})/\sqrt{2}$ — el estado que $S$ hace
a partir de $\ket{+}$, un cuarto del camino alrededor del ecuador:

```qblochtarget
{
  "id": "found-bloch-i-1",
  "prompt": "Lleva el vector de Bloch a |i⟩ = (|0⟩ + i|1⟩)/√2 — el estado que S hace a partir de |+⟩.",
  "target": { "program": "H 0\nS 0" },
  "toleranceDeg": 5,
  "hint": "Las probabilidades fijan solo θ: |i⟩ aún se parte 50/50, así que θ = π/2. La i es una fase relativa — gira φ a π/2, un cuarto de vuelta alrededor del ecuador."
}
```

Ahora de memoria — sin marcador que perseguir. $\ket{-} = (\ket{0} - \ket{1})/\sqrt{2}$ es lo que $Z$
hace de $\ket{+}$: la misma división 50/50, la fase relativa opuesta. Colócalo:

```qblochtarget
{
  "id": "found-bloch-minus-1",
  "prompt": "De memoria: coloca |−⟩ = (|0⟩ − |1⟩)/√2 — el estado que Z hace a partir de |+⟩.",
  "target": { "program": "H 0\nZ 0" },
  "toleranceDeg": 5,
  "blind": true,
  "hint": "Un signo menos en |1⟩ es una fase relativa de e^{iπ}: el ecuador de nuevo (θ = π/2), pero a mitad de camino alrededor — φ = π."
}
```

Hay una forma más afilada de decir «la base importa» que con dibujos: números. Puntúa cada shot $+1$
por el resultado 0 y $-1$ por el resultado 1, y el promedio a largo plazo de ese puntaje es el
**valor esperado** $\langle Z_0 \rangle$ — para $\ket{+}$, la división 50/50 promedia
exactamente 0. Pero un valor esperado es siempre *de algún observable*, y nada te obliga a preguntar
sobre Z. Medir a lo largo de X funciona igual con otro par de resultados: puntúa $+1$
cuando el cúbit se encuentra en $\ket{+}$ (apuntando hacia $+X$) y $-1$ cuando se encuentra en
$\ket{-}$. Pregúntale a $\ket{+}$ sobre el eje X:

```qexpect
{
  "id": "found-expect-basis-1",
  "prompt": "Para |+⟩ = H|0⟩, el histograma en la base Z se parte 50/50, así que ⟨Z₀⟩ = 0. ¿Cuál es el valor esperado ⟨X₀⟩ para el mismo estado?",
  "program": "H 0",
  "observable": "X 0",
  "hint": "|+⟩ apunta a lo largo del eje +X de la esfera de Bloch — es exactamente el estado que una medición de X puntúa con +1, así que una medición de X devuelve +1 en cada shot y el promedio a largo plazo es exactamente +1. La trampa: un estado que se ve máximamente aleatorio en la base Z puede ser perfectamente cierto en otra base. El observable por el que preguntas importa tanto como el estado."
}
```

## El modelo de circuitos

Encadenadas, las puertas forman un **circuito**, y las reglas del juego se enuncian con
tres líneas:

1. Empieza cada cúbit en $\ket{0}$.
2. Aplica una secuencia de puertas.
3. Mide algunos o todos los cúbits.

Los circuitos se leen de izquierda a derecha en el tiempo. Las puertas que actúan sobre cúbits distintos en el mismo paso corren en
paralelo, lo que da dos tamaños independientes: **profundidad** (cuántos pasos, es decir, tiempo) y
**ancho** (cuántos cúbits). Todo el oficio de la programación cuántica es hacer más con menos de
ambos.

En código, esto es el SDK de Amazon Braket, y se lee casi exactamente como las tres reglas:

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

Ejecuta ese circuito exacto en tu navegador — sin instalación. El vector impreso son las cuatro
amplitudes de $\ket{00}, \ket{01}, \ket{10}, \ket{11}$; deberías ver peso solo en
$\ket{00}$ y $\ket{11}$:

```runnable
from braket.circuits import Circuit

# Entangle two qubits: a Hadamard on q0, then a CNOT controlled by q0.
circuit = Circuit().h(0).cnot(0, 1)

# Inspect the resulting state vector (amplitudes of |00>, |01>, |10>, |11>).
print(circuit.state_vector())
```

Un aviso antes de pegar eso en un notebook local: que `circuit.state_vector()`
devuelva las amplitudes directamente es una comodidad del kernel del navegador. Contra
el SDK real de Braket la misma llamada en su lugar *registra un tipo de resultado* en el circuito
— en local, usa el helper portable que usan los notebooks del curso:
`from lib.utils.statevector import statevector`, luego `print(statevector(circuit))`.

Cuando la herramienta de otra persona necesita tu circuito, envía un archivo y no tu Python. El
formato común es OpenQASM 3. El [playground](https://learn.quantumdev.io/playground) lo escribe para
circuitos de hasta cuatro cúbits: escribe las puertas una por línea, `H 0` y luego `CNOT 0 1`, y pulsa
**Descargar .qasm**. Una cadena de tres cúbits sale así

```text
OPENQASM 3.0;
qubit[3] q;
h q[0];
cnot q[0], q[1];
cnot q[1], q[2];
bit[3] c;
c = measure q;
```

y se lee de arriba abajo: la versión, el registro de cúbits, las puertas en orden y la medición de
todos los cúbits en bits clásicos. Abre el archivo antes de enviarlo y comprueba esas cuatro partes.
Los nombres de las puertas son los que usa Braket. Muchos otros lectores de OpenQASM 3 piden la línea
`include "stdgates.inc";` cerca del principio y llaman `cx` a esa puerta, así que pregunta qué
herramienta lo va a leer.

Ese circuito de dos líneas es el clímax de todo este módulo. Vamos a merecerlo.

## Dos cúbits, y las puertas que los unen

Dos cúbits viven en un espacio de cuatro dimensiones con base $\ket{00}, \ket{01}, \ket{10},
\ket{11}$. Las puertas de un solo cúbit siguen actuando en un cable a la vez — pero las puertas interesantes
**condicionan un cúbit a otro.**

La bestia de carga es **CNOT** (controlled-NOT): voltea el cúbit objetivo si y solo si el
control es $\ket{1}$.

$$
\begin{aligned}
\text{CNOT}\ket{00} &= \ket{00} \\
\text{CNOT}\ket{01} &= \ket{01} \\
\text{CNOT}\ket{10} &= \ket{11} \\
\text{CNOT}\ket{11} &= \ket{10}
\end{aligned}
$$

CNOT junto con las puertas de un solo cúbit es **universal** — ese par puede aproximar cualquier
computación cuántica. Unos primos redondean el kit:

- **CZ** aplica una $Z$ al objetivo cuando el control es $\ket{1}$; es simétrica, así que cualquiera de los
  cúbits puede llamarse el control.
- **SWAP** intercambia dos cúbits, y se descompone en tres CNOT.
- **Toffoli (CCNOT)** voltea su objetivo solo cuando *ambos* controles son $\ket{1}$ — suficiente para hacer
  cualquier lógica clásica de forma reversible.

Observa a CNOT hacer algo que un cable clásico no puede. Por sí sola, CNOT solo copia un bit definido —
pero aliméntala con un control que ya está en superposición y los dos cúbits se fusionan. Aquí está el
control después de un Hadamard, el momento antes del CNOT:

```qsim
qubits 2
H 0
```

El control es mitad $\ket{0}$ y mitad $\ket{1}$ a la vez. Así que cuando CNOT «voltea el objetivo si el
control es 1», hace ambas cosas a la vez — y de ahí nace el entrelazamiento.

## Entrelazamiento

Aplica ese CNOT. El resultado es el **estado de Bell**:

$$
\ket{\Phi^+} = \tfrac{1}{\sqrt{2}}\big(\ket{00} + \ket{11}\big).
$$

Recorre la construcción una puerta a la vez — $H$ en el cúbit 0, luego CNOT(0,1) — y observa
cómo las amplitudes de dos cúbits pasan de un solo pico a dos:

```qscrub
qubits 2
H 0
CNOT 0 1
```

Mira con atención $\ket{\Phi^+}$: **no hay forma** de escribirlo como (algo para el cúbit 0) $\otimes$
(algo para el cúbit 1). Los cúbits ya no tienen estados individuales — solo el par. Esa
es la definición de **entrelazamiento**: una correlación sin análogo clásico.

```qcard
{"id":"found-entanglement-1","prompt":"¿Cuáles de estos estados de dos cúbits están entrelazados? Marca todos los que no se pueden escribir como (un estado del cúbit 0) ⊗ (un estado del cúbit 1).","check":{"type":"multi","options":[{"text":"`(|01⟩ + |10⟩)/√2`","correct":true},{"text":"`(|00⟩ + |01⟩)/√2`","why":"El cúbit 0 es `|0⟩` en los dos términos, así que se factoriza como `|0⟩ ⊗ (|0⟩ + |1⟩)/√2`."},{"text":"`(|00⟩ − |11⟩)/√2`","correct":true},{"text":"`(|00⟩ + |01⟩ + |10⟩ + |11⟩)/2`","why":"Es `(|0⟩ + |1⟩)/√2` en cada cúbit, ya multiplicado. Tener muchos términos no significa entrelazamiento."}]},"answer":"Un estado producto se factoriza en un estado para cada cúbit. En `(|01⟩ + |10⟩)/√2` y `(|00⟩ − |11⟩)/√2`, conocer el cúbit 0 fija el cúbit 1, y ningún par de estados separados da al multiplicarse solo esos dos términos. Solo el par tiene un estado, y eso es el entrelazamiento."}
```

Aquí está la parte que parece espeluznante. Mide el cúbit 0 de un par de Bell y al instante sabes
el cúbit 1, cada vez, sin importar lo lejos que estén. Mide los dos paneles de abajo muchas veces:
el circuito entrelazado solo produce `00` y `11` (correlación perfecta), mientras que un simple producto de
dos superposiciones — las mismas puertas, sin CNOT — se dispersa en los cuatro resultados (total
independencia):

```qcorr
{
  "prompt": "Mide ambos cúbits muchas veces. ¿En cuál circuito el resultado del cúbit 1 sigue al del cúbit 0, y en cuál es independiente?",
  "entangled": "H 0\nCNOT 0 1",
  "product": "H 0\nH 1"
}
```

Que los resultados coincidan no basta para probar el entrelazamiento. Lanza una moneda, escribe el
resultado en dos papeles, y cada papel por separado también es aleatorio y los dos siempre son iguales.
La diferencia aparece en una segunda base: pon una Hadamard en ambos cúbits antes de medir y el par de
Bell sigue coincidiendo siempre, mientras que la moneda copiada coincide solo cerca de la mitad de las
veces. El notebook 1 ejecuta los dos casos. Si confías en que son dos cúbits y en que cada medición
hace lo que dice, pasar las dos pruebas sí demuestra el entrelazamiento: ningún par sin entrelazar
puede coincidir más del 75% de las veces, en promedio entre las dos. Sin esa confianza, unas respuestas
preparadas de antemano aún podrían pasarlas; para descartarlas hace falta una prueba CHSH.

Esa moneda copiada es un caso de una regla más amplia: **un cúbit que nadie mide puede cambiar el
resultado.** Pasa un cúbit por dos puertas `H` seguidas y siempre da 0. Hay dos caminos hacia el
resultado 1, llevan signos opuestos y se cancelan. Ahora copia el cúbit en otro entre las dos `H` y no
mires nunca la copia:

```runnable
from braket.circuits import Circuit

# Two H gates in a row, then the same with a copy made in between.
print(Circuit().h(0).h(0).state_vector().round(3))
print(Circuit().h(0).cnot(0, 1).h(0).state_vector().round(3))
```

La primera línea tiene todo su peso en 0. La segunda lo reparte por igual entre `00`, `01`, `10` y
`11`, así que el primer cúbit da ahora 1 la mitad de las veces. Los dos caminos ya no acaban en el
mismo sitio: el segundo cúbit registra cuál se tomó, y resultados distintos no pueden cancelarse. Aquí
es donde un cúbit deja de parecerse a una variable. Copiar una variable deja el original como estaba.
Un `CNOT` sobre un cúbit nuevo ata los dos.

Predice antes de ejecutar. Has visto la receta y la correlación — ahora comprométete con una respuesta *antes* de que el simulador la revele: ¿qué resultados de medición puede producir realmente el circuito entrelazador?

```qpredict
{
  "id": "found-bell-reachable-1",
  "prompt": "¿Qué estados de la base puede producir el circuito de Bell (H 0; CNOT 0 1) al medir? Compromete tu predicción y luego revela la simulación.",
  "program": "H 0\nCNOT 0 1",
  "mode": "nonzero-states",
  "hint": "El Hadamard superpone el cúbit 0; el CNOT ata el cúbit 1 a él — los dos cúbits siempre coinciden, así que los resultados de paridad impar nunca aparecen."
}
```

Los cuatro estados de dos cúbits máximamente entrelazados — la **base de Bell** — son
$\ket{\Phi^\pm} = \tfrac{1}{\sqrt{2}}(\ket{00}\pm\ket{11})$ y
$\ket{\Psi^\pm} = \tfrac{1}{\sqrt{2}}(\ket{01}\pm\ket{10})$. Son el combustible crudo de la
teleportación cuántica y la codificación superdensa. El patrón escala: el **estado GHZ** de $n$ cúbits
$\tfrac{1}{\sqrt{2}}(\ket{0\dots0} + \ket{1\dots1})$ está entrelazado de forma tan total que medir cualquier
cúbit colapsa a todos.

## Construye y depura estados entrelazados

Ahora lo construyes tú. Escribe el circuito, pulsa Comprobar, y tu estado se califica en el navegador
contra $\ket{\Phi^+}$ (salvo fase global). Ya viste la receta — superponer, luego
controlar un volteo:

```qchallenge
{
  "id": "c6omjbc",
  "prompt": "Prepara el estado de Bell |Φ+⟩ = (|00⟩ + |11⟩)/√2 en dos cúbits.",
  "qubits": 2,
  "target": { "program": "H 0\nCNOT 0 1" },
  "starter": "H 0",
  "allowedGates": ["H", "X", "CNOT"],
  "hints": [
    "Compara las barras. El objetivo solo tiene peso en |00⟩ y |11⟩, así que los dos cúbits siempre coinciden. ¿Qué resultados permite tu circuito que el objetivo no, y qué cúbit debe seguir al otro?",
    "Pon el cúbit 0 en superposición con H, luego déjalo controlar un volteo del cúbit 1 con CNOT."
  ]
}
```

Construir un circuito desde cero es una habilidad; leer el de otro y detectar por qué
se comporta mal es otra — y es la que más usarás en código real. El circuito de abajo
*debía* preparar ese mismo estado de Bell, pero sus dos cúbits salen completamente
sin entrelazar. Encuentra el error y arréglalo:

```qdebug
{
  "id": "found-debug-bell-1",
  "prompt": "Este circuito debía preparar el estado de Bell |Φ+⟩ = (|00⟩ + |11⟩)/√2, pero al medirlo el cúbit 1 se queda en 0 mientras el cúbit 0 voltea libremente — los cúbits nunca se entrelazan. Corrige el circuito.",
  "qubits": 2,
  "broken": { "program": "H 0\nCNOT 1 0" },
  "target": { "program": "H 0\nCNOT 0 1" },
  "allowedGates": ["H", "X", "CNOT"],
  "hints": [
    "Síguelo puerta por puerta. Tras la primera puerta, ¿qué cúbit está en superposición? Luego revisa qué cúbit lee la segunda puerta y cuál cambia.",
    "El CNOT usa el cúbit 1 como control, y el cúbit 1 siempre es |0⟩, así que nunca se dispara. Intercambia sus dos cúbits para que el cúbit 0 sea el control y el cúbit 1 el objetivo."
  ]
}
```

La base de Bell tiene cuatro miembros, y hasta ahora has construido exactamente uno. $\ket{\Psi^+} =
\tfrac{1}{\sqrt{2}}(\ket{01} + \ket{10})$ es el primo de paridad impar — la misma correlación
perfecta, excepto que los cúbits siempre *discrepan*. Está a una puerta de la receta que
conoces: rompe la simetría primero, luego entrelaza:

```qchallenge
{
  "id": "found-bell-psi-plus-1",
  "prompt": "Prepara el estado de Bell |Ψ+⟩ = (|01⟩ + |10⟩)/√2 — un par entrelazado cuyos resultados de medición siempre discrepan.",
  "qubits": 2,
  "target": { "program": "X 1\nH 0\nCNOT 0 1" },
  "starter": "H 0",
  "allowedGates": ["H", "X", "CNOT"],
  "hints": [
    "El peso del objetivo está en |01⟩ y |10⟩: los cúbits siempre discrepan. Parte del par de Bell que ya conoces, donde siempre coinciden, y pregúntate qué único cambio convierte la coincidencia en discrepancia.",
    "Voltea el cúbit 1 con X para que el par empiece en |01⟩, luego corre la receta de Bell: H en el cúbit 0, CNOT(0,1). El CNOT ahora ata el cúbit 0 a un objetivo que empezó opuesto, así que el peso cae en |01⟩ y |10⟩. Añadir la X después del CNOT funciona igual de bien."
  ]
}
```

Escalar el patrón al estado GHZ introduce un modo de fallo que el caso de dos cúbits nunca
muestra: la receta es una *cadena*, y una cadena tiene un orden. Cada CNOT pasa el entrelazamiento
un cúbit más abajo de la línea — así que un eslabón que se dispara antes de que su control esté vivo no pasa
nada. Diagnostica este por su síntoma:

```qdebug
{
  "id": "found-debug-ghz-order-1",
  "prompt": "Este circuito debía preparar el estado GHZ (|000⟩ + |111⟩)/√2, pero al medirlo solo produce 000 y 110 — el cúbit 2 nunca deja el 0. Corrige el circuito.",
  "qubits": 3,
  "broken": { "program": "H 0\nCNOT 1 2\nCNOT 0 1" },
  "target": { "program": "H 0\nCNOT 0 1\nCNOT 1 2" },
  "allowedGates": ["H", "CNOT"],
  "hints": [
    "Lee las puertas en orden temporal y anota el estado de cada cúbit justo antes de cada puerta. Encuentra la puerta cuyo control todavía es |0⟩ cuando se dispara.",
    "Lee las puertas en orden temporal: cuando corre CNOT(1,2), el cúbit 1 sigue en |0⟩ — un control que siempre es 0 nunca se dispara, así que nada llega al cúbit 2. Entrelaza primero el cúbit 1, luego deja que pase el volteo; la cadena debe bajar la línea en orden."
  ]
}
```

Diagnosticaste el error de orden — ahora construye la cadena correcta tú mismo, en Python real de Braket. Este
se califica *ejecutando tu código en el navegador*, en el mismo qcsim que trae el lab: escribe el
circuito como lo harías en un notebook y asígnalo a `circuit`.

```qchallenge
{
  "id": "found-ghz-py-1",
  "prompt": "Prepara el estado GHZ |GHZ⟩ = (|000⟩ + |111⟩)/√2 en tres cúbits, en Python real de Braket. Asigna tu circuito a `circuit`.",
  "qubits": 3,
  "target": { "program": "H 0\nCNOT 0 1\nCNOT 1 2" },
  "starter": "from braket.circuits import Circuit\ncircuit = Circuit()",
  "hints": [
    "En el objetivo solo |000⟩ y |111⟩ tienen peso, así que los tres cúbits deben coincidir. Comprueba que cada cúbit esté atado al anterior y que el primero empiece en superposición.",
    "Abre con un Hadamard en el cúbit 0 para la superposición, luego encadena el entrelazamiento línea abajo: un CNOT del cúbit 0 al 1, luego uno del cúbit 1 al 2. El orden importa — cada control debe estar vivo antes de dispararse."
  ],
  "tier": "py"
}
```

## Compruébate

Cinco preguntas que unen el módulo. Elige o escribe una respuesta. El sitio la califica, te dice por qué y
trae la pregunta de vuelta para repaso, antes si la fallaste.

```quiz
{
  "questions": [
    {
      "id": "found-plus-shot-stats",
      "q": "Preparas `|+⟩` y tomas 400 shots. ¿Cuántos resultados `0` esperas? El conteo cambia de una ejecución a otra, con una dispersión típica de √(N × p × (1 − p)) para N shots y P(0) = p. ¿Cuánto vale aquí esa dispersión?",
      "hint": "La regla de Born te da p para `|+⟩`. Pon N y p en la fórmula y saca la raíz cuadrada al final.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Ceros esperados",
            "answer": 200,
            "tolerance": 0
          },
          {
            "label": "Dispersión típica",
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
            "why": "Eso es √400. El factor p × (1 − p) también va dentro de la raíz."
          },
          {
            "values": [
              200,
              100
            ],
            "why": "Eso es 400 × 0.5 × 0.5. Saca su raíz cuadrada para obtener la dispersión."
          }
        ]
      },
      "a": "`|+⟩` tiene P(0) = 0.5, así que esperas 400 × 0.5 = 200 ceros, con una dispersión de √(400 × 0.5 × 0.5) = 10. Conteos como 193 o 208 son normales, y exactamente 200 sale solo en cerca del 4% de las ejecuciones. Cuatro veces más shots solo duplican la dispersión, así que la fracción de ceros se acerca a 0.5.",
      "review": "01-foundations#medicin-lo-que-cuesta-mirar"
    },
    {
      "id": "found-ry-axis-and-state",
      "q": "Una flecha en la esfera de Bloch empieza en `|0⟩`. ¿Qué rotación la lleva a `|+⟩ = (|0⟩ + |1⟩)/√2`?",
      "hint": "`|+⟩` está en el ecuador y apunta hacia +X. ¿Qué tan lejos queda del polo norte, y alrededor de qué eje gira la flecha para llegar?",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`RY(π/2)`",
            "correct": true
          },
          {
            "text": "`RY(π)`",
            "why": "Eso es un medio giro. La flecha pasa el ecuador y termina en el polo sur, `|1⟩`."
          },
          {
            "text": "`RX(π/2)`",
            "why": "También baja la flecha al ecuador, pero gira alrededor del eje X, así que la flecha cae en el eje Y. El reparto 50/50 es correcto y la fase relativa no."
          },
          {
            "text": "`RZ(π/2)`",
            "why": "`RZ` gira alrededor del eje vertical. La flecha de `|0⟩` está sobre ese eje, así que no se mueve."
          }
        ]
      },
      "a": "`|+⟩` está a un cuarto de giro del polo norte, hacia +X. `RY` gira alrededor del eje Y, y `RY(π/2)` es ese cuarto de giro. Con el doble de ángulo, `RY(π)` lleva `|0⟩` a `|1⟩`.",
      "review": "01-foundations#puertas-como-rotaciones"
    },
    {
      "id": "found-global-phase-stats",
      "q": "Alguien te da el estado `e^(iπ/4)|+⟩`. ¿Cuál es la probabilidad de leer 0 en la base Z? ¿Y cuál es la probabilidad de encontrar el cúbit en `|+⟩` cuando mides a lo largo de X?",
      "hint": "¿El factor `e^(iπ/4)` multiplica las dos partes del estado o solo la parte `|1⟩`?",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "P(0) en Z",
            "answer": 0.5,
            "tolerance": 0.005
          },
          {
            "label": "P(+) en X",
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
            "why": "La base Z se reparte 50/50, pero a lo largo de X el estado es el propio `|+⟩`, salvo fase global, así que el resultado es seguro."
          },
          {
            "values": [
              0.5,
              0.8536
            ],
            "why": "0.85 es lo que sale cuando la fase está solo en `|1⟩`, como después de una puerta `T`. Aquí el factor multiplica el estado entero."
          }
        ]
      },
      "a": "El factor multiplica el estado entero y `|e^(iπ/4)|² = 1`, así que cada probabilidad es la que da `|+⟩`: 0.5 de leer 0 en Z y 1 de encontrar `|+⟩` en X. Una fase global nunca aparece en una medición. La misma fase solo en la parte `|1⟩` sería una fase relativa, y bajaría el segundo número a cerca de 0.85.",
      "review": "01-foundations#el-cbit-en-un-aliento"
    },
    {
      "id": "found-bell-from-h-cnot",
      "q": "Partes de `|10⟩`, es decir, el cúbit 0 vale 1 y el cúbit 1 vale 0. Aplicas `H` al cúbit 0 y luego `CNOT(0,1)`. ¿Qué estado resulta, y está entrelazado?",
      "hint": "Lee `H` sobre `|1⟩` en la segunda columna de su matriz. Luego aplica el `CNOT` a cada término e intenta factorizar lo que queda.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`(|00⟩ − |11⟩)/√2`, entrelazado",
            "correct": true
          },
          {
            "text": "`(|00⟩ + |11⟩)/√2`, entrelazado",
            "why": "Ese es el resultado desde `|00⟩`. Aquí el cúbit 0 empieza en `|1⟩`, y `H|1⟩ = (|0⟩ − |1⟩)/√2` trae un signo menos."
          },
          {
            "text": "`(|00⟩ − |10⟩)/√2`, sin entrelazar",
            "why": "Ese es el estado después de la `H` sola. Falta que el `CNOT` voltee el cúbit 1 en el término donde el cúbit 0 vale 1."
          },
          {
            "text": "`(|01⟩ + |10⟩)/√2`, entrelazado",
            "why": "Los cúbits discreparían, y eso ocurre cuando el cúbit 1 empieza en 1. Aquí empieza en 0, así que el `CNOT` lo hace coincidir con el cúbit 0."
          }
        ]
      },
      "a": "`H` convierte el cúbit 0 en `(|0⟩ − |1⟩)/√2`, y queda `(|00⟩ − |10⟩)/√2`. El `CNOT` voltea el cúbit 1 solo en el segundo término, y queda `(|00⟩ − |11⟩)/√2`. Es el estado de Bell `|Φ−⟩`. Está entrelazado porque ningún estado del cúbit 0 por un estado del cúbit 1 lo produce.",
      "review": "01-foundations#entrelazamiento"
    },
    {
      "id": "found-bell-measurement-no-signaling",
      "q": "Tú y un amigo lejano tienen cada uno un cúbit de un par en `|Φ+⟩ = (|00⟩ + |11⟩)/√2`. Mides el tuyo y obtienes `1`. ¿Cuál es la probabilidad de que tu amigo también obtenga `1`? Después los dos miden 1,000 pares nuevos. ¿Cuántos resultados de tu amigo esperas que sean `1`?",
      "hint": "Después de tu `1`, ¿cuál de los dos términos sigue siendo posible? Para el segundo número, piensa con qué frecuencia obtienes tú un `1`.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "P(tu amigo obtiene 1)",
            "answer": 1,
            "tolerance": 0.005
          },
          {
            "label": "Resultados 1 de tu amigo",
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
            "why": "Tu `1` decidió solo ese par. Cada par nuevo da `00` o `11` al azar, así que tu amigo obtiene un `1` cerca de la mitad de las veces."
          },
          {
            "values": [
              0.5,
              500
            ],
            "why": "0.5 es correcto antes de mirar. Una vez que tienes un `1`, solo queda el término `|11⟩`, así que el resultado de tu amigo es seguro."
          }
        ]
      },
      "a": "El par tiene peso solo en `00` y `11`, así que tu `1` significa que tu amigo obtiene `1` con certeza. En muchos pares tus resultados son aleatorios, y los de tu amigo también, con unos 500 de cada uno. La lista de tu amigo parece una serie de monedas al aire hasta que los dos comparan notas, así que el par no lleva ningún mensaje más rápido que la luz.",
      "review": "01-foundations#entrelazamiento"
    }
  ]
}
```

---

## Ejercicios prácticos

Completa estos notebooks en orden:

1. **`notebooks/01-first-circuit.ipynb`** — Construye tu primer circuito cuántico, ejecútalo en el simulador local e interpreta la salida. Cubre: creación de Circuit, LocalSimulator, measurement_counts, graficado básico.

2. **`notebooks/02-single-qubit-gates.ipynb`** — Aplica X, Z, H, S, T y Ry y observa sus efectos en |0> y |1>. Visualiza transformaciones de estado en la esfera de Bloch.

3. **`notebooks/03-multi-qubit-gates.ipynb`** — Crea estados de Bell con CNOT. Comprueba las correlaciones que deben mostrar y por qué esos conteos por sí solos no prueban el entrelazamiento. Explora las puertas SWAP y Toffoli.

4. **`notebooks/04-measurement-statistics.ipynb`** — Ejecuta circuitos con distintos números de shots. Observa cómo la precisión estadística mejora con más shots. Calcula valores esperados a partir de los conteos.

5. **`notebooks/05-circuit-composition.ipynb`** — Construye circuitos más grandes a partir de subcircuitos reutilizables. Usa el módulo `lib/circuits/common.py`. Crea circuitos paramétricos personalizados.

**Scripts para explorar:**
- `scripts/gate_library.py` — Referencia que muestra todas las matrices de puertas y sus efectos
- `scripts/state_visualization.py` — Utilidades independientes para graficar resultados de circuitos (los notebooks usan `lib/utils/visualization.py`)

## Ponlo en práctica

Hasta ahora los ejercicios te daban un circuito y pedían una sola cosa. El trabajo llega de otra
manera: alguien llega con una afirmación, algo de código y una fecha límite. Este es un encargo de
ese tipo. Léelo, haz el trabajo en el cuaderno y responde a las preguntas que siguen al encargo. El
sitio califica cada una. Reserva casi una hora.

> **De:** Aisha, relaciones con desarrolladores\
> **Asunto:** ¿Este par está entrelazado?
>
> Heredé una demo que prepara un par entrelazado en los cúbits 0 y 1. El circuito es
> `Circuit().h(0).cnot(0, 1).cnot(1, 2)`, y la última puerta lleva el comentario "copy to q2 for
> logging, harmless" (copia a q2 para el registro, inofensiva). El README dice: "Verificado: solo
> vemos 00 y 11, así que los cúbits están entrelazados."
>
> En el repositorio hay también una segunda prueba, que pone una `H` en ambos cúbits justo antes de
> medir. Nadie recuerda por qué. Ejecuté las dos en el simulador sin ruido, con 1,000 shots cada una,
> y me quedé solo con los cúbits 0 y 1:
>
> | Prueba | 00 | 01 | 10 | 11 |
> | --- | ---: | ---: | ---: | ---: |
> | Medición directa | 501 | 0 | 0 | 499 |
> | `H` en ambos primero | 253 | 231 | 274 | 242 |
>
> ¿Tiene razón el README? ¿Qué está pasando y qué cambio? El cliente trabaja en Braket y solo acepta
> circuitos como archivos OpenQASM 3, así que también necesito el par correcto en un archivo.

**Qué espera recibir**

- un diagnóstico que Aisha pueda seguir, con los conteos de ambas pruebas antes y después de tu cambio
- una frase que sustituya a la del README y no afirme más de lo que muestran las pruebas
- el circuito corregido como archivo OpenQASM 3

**Dónde hacerlo.** El ejercicio 3 de `notebooks/05-circuit-composition.ipynb` (en inglés) te pide
reparar el circuito y escribir la prueba que habría detectado el fallo, y luego ejecuta tu prueba con
circuitos que no has visto. El [playground](https://learn.quantumdev.io/playground) escribe el archivo.

El cuaderno comprueba tu reparación y tu prueba. Las preguntas cubren el diagnóstico, la frase del README
y el archivo. No hace falta que redactes la respuesta.

```quiz
{
  "task": {
    "minutes": 50,
    "example": "### Qué decirle a Aisha\nLa evidencia del README no respalda su afirmación. Lanza una moneda, escribe el resultado en dos papeles, y los papeles también dan solo `00` y `11`.\n\nLa segunda prueba es la que puede distinguir los dos casos. Con una `H` en ambos cúbits antes de medir, un par de Bell sigue coincidiendo en cada shot. El tuyo coincidió en 253 + 242 = 495 de 1,000, que es lo que harían dos monedas sin relación. Por sí solos, los cúbits 0 y 1 son una moneda copiada y no un par entrelazado.\n\n### Por qué\nTras `h(0).cnot(0, 1)` el estado es (|00⟩ + |11⟩)/√2, un par de Bell. La puerta del registro lo convierte en (|000⟩ + |111⟩)/√2. Ahora los tres cúbits están entrelazados juntos, y dos cualesquiera de ellos por sí solos no lo están.\n\nSigue la segunda prueba a mano. `H` en ambos cúbits convierte |00⟩ en (|00⟩ + |01⟩ + |10⟩ + |11⟩)/2 y |11⟩ en (|00⟩ − |01⟩ − |10⟩ + |11⟩)/2. Súmalos y `01` y `10` se cancelan, así que el par siempre coincide. Con el tercer cúbit presente, el primer grupo lleva un 0 en el cúbit 2 y el segundo un 1. Ya no son los mismos resultados, así que nada se cancela, y cada uno de los cuatro conserva una probabilidad de 1/4. Para que ocurra, nadie tiene que leer el cúbit 2.\n\nEl simulador no tiene ruido, así que el ruido no lo explica. Con más shots, cada resultado solo se acercaría más a un cuarto.\n\nEl comentario, por tanto, es falso. Copiar una variable deja la variable como estaba. Un `cnot` sobre un cúbit nuevo no hace una copia aparte; incorpora el cúbit nuevo al estado.\n\n### Qué cambiar\nBorra `cnot(1, 2)`. Conteos con 1,000 shots, solo los cúbits 0 y 1:\n\n| Circuito | Directa: 00, 01, 10, 11 | `H` en ambos: 00, 01, 10, 11 |\n| --- | --- | --- |\n| Tal como se entregó | 501, 0, 0, 499 | 253, 231, 274, 242 |\n| Sin la última puerta | 512, 0, 0, 488 | 497, 0, 0, 503 |\n| Con la última puerta dos veces | 478, 0, 0, 522 | 544, 0, 0, 456 |\n\nLa tercera fila es otra reparación válida: un segundo `cnot(1, 2)` deshace el primero antes de medir. Pasa las dos pruebas (tu reparto entre `00` y `11` será distinto; lo que cuenta es que `01` y `10` sigan en 0), pero entonces el cúbit 2 siempre da 0 y no registra nada, así que es más sencillo borrar la puerta. Si la demo necesita un registro, guarda los bits medidos. Son datos corrientes y se pueden copiar sin límite.\n\n### La frase del README\n\"En un simulador sin ruido, los cúbits 0 y 1 coincidieron en 1,000 de 1,000 shots con medición directa, y en 1,000 de 1,000 con una H en ambos antes de medir. Un par sin entrelazar no puede superar el 75% de promedio entre esas dos pruebas.\"\n\nNombra las pruebas, los shots y la máquina. Se apoya en que las puertas y las mediciones hacen lo que dicen, algo razonable en un simulador. No es una prueba de Bell (CHSH) y no pretende serlo.\n\n### El archivo\nEscribe `H 0` y `CNOT 0 1` en el playground y descarga:\n\n```\nOPENQASM 3.0;\nqubit[2] q;\nh q[0];\ncnot q[0], q[1];\nbit[2] c;\nc = measure q;\n```\n\nEl simulador local de Braket acepta este archivo y devolvió 480 `00` y 520 `11`. El cliente trabaja en Braket, así que `cnot` es el nombre correcto. Si fuera una herramienta ajena a Braket, avísalo: puede pedir la línea `stdgates.inc` y el nombre `cx`.\n\n### Dónde fallan las respuestas\nEl descuido habitual es borrar la puerta e informar solo de la primera prueba. Esa prueba ya pasaba antes del cambio, así que no demuestra nada sobre él."
  },
  "questions": [
    {
      "id": "apply-found-direct-evidence",
      "q": "Un README dice: \"En 1,000 shots solo vimos `00` y `11`, así que los dos cúbits están entrelazados.\" ¿Qué muestran esos conteos por sí solos?",
      "hint": "¿Podrían dar estos conteos dos cúbits que no están entrelazados?",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "Los cúbits están entrelazados, porque `01` y `10` no aparecen nunca",
            "why": "Una moneda anotada en dos papeles tampoco da nunca `01` ni `10`, y ahí no hay nada entrelazado."
          },
          {
            "text": "Los cúbits siempre coinciden, igual que una moneda copiada",
            "correct": true
          },
          {
            "text": "Los cúbits son independientes, porque `00` y `11` son igual de probables",
            "why": "Dos cúbits independientes darían `01` y `10` más o menos tantas veces como `00` y `11`."
          },
          {
            "text": "Todavía nada, porque 1,000 shots son muy pocos para saberlo",
            "why": "1,000 shots sin ningún desacuerdo dejan claro que los cúbits coinciden. Más shots de la misma prueba no dirían por qué coinciden."
          }
        ]
      },
      "a": "Coincidir en un solo tipo de medición es algo que tienen en común los pares entrelazados y las monedas copiadas. Hace falta una segunda prueba para distinguirlos.",
      "review": "01-foundations#entrelazamiento"
    },
    {
      "id": "apply-found-second-test",
      "q": "Con una `H` en ambos cúbits justo antes de medir, 1,000 shots dieron `00` 253 veces, `01` 231, `10` 274 y `11` 242. ¿En qué fracción de los shots coincidieron los dos cúbits, y qué habría dado un par de Bell?",
      "hint": "Coincidir significa que los dos bits son iguales, sea cual sea su valor.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Fracción que coincidió",
            "answer": 0.495,
            "tolerance": 0.0051
          },
          {
            "label": "Fracción de un par de Bell",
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
            "why": "Eso cuenta solo `00`. En `11` también coinciden."
          },
          {
            "values": [
              0.495,
              0.5
            ],
            "why": "La mitad es lo que dan dos monedas sin relación. Tras una `H` en ambos cúbits, un par de Bell sigue coincidiendo en cada shot."
          }
        ]
      },
      "a": "253 + 242 = 495 de 1,000, que es lo que harían dos monedas sin relación. Una `H` en ambos cúbits deja igual el estado (|00⟩ + |11⟩)/√2, así que un par de Bell habría coincidido siempre.",
      "review": "01-foundations#entrelazamiento"
    },
    {
      "id": "apply-found-which-gate",
      "q": "En un simulador sin ruido, `h(0)`, `cnot(0, 1)`, `cnot(1, 2)` deja los cúbits 0 y 1 coincidiendo en cada shot con medición directa, pero solo en la mitad con una `H` en ambos antes. Nadie lee nunca el cúbit 2. ¿Por qué falla la segunda prueba?",
      "hint": "Escribe el estado después de cada puerta y pregúntate qué contiene el cúbit 2 al final.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "La última puerta cambia el valor del cúbit 1, así que el par deja de coincidir",
            "why": "El cúbit 1 es el control de esa puerta, así que su valor no cambia. Con medición directa, el par sigue coincidiendo en cada shot."
          },
          {
            "text": "La puerta adicional añade ruido, y la prueba directa no es tan fina como para verlo",
            "why": "El simulador no tiene ruido, y el resultado es el mismo con puertas perfectas."
          },
          {
            "text": "El cúbit 2 guarda un registro del valor del par, así que `01` y `10` ya no se cancelan",
            "correct": true
          },
          {
            "text": "No leer el cúbit 2 descarta la mitad de los shots",
            "why": "Cada shot sigue dando un resultado para los cúbits 0 y 1. Los conteos suman 1,000."
          }
        ]
      },
      "a": "Tras la última puerta el estado es (|000⟩ + |111⟩)/√2. Las dos ramas ahora difieren en el cúbit 2, así que ya no interfieren, lo lea alguien o no. Copiar un bit es inofensivo; un `cnot` sobre un cúbit nuevo incorpora ese cúbit al estado.",
      "review": "01-foundations#entrelazamiento"
    },
    {
      "id": "apply-found-repairs",
      "q": "¿Cuáles de estos circuitos dejan los cúbits 0 y 1 coincidiendo en cada shot en las dos pruebas, con medición directa y con una `H` en ambos antes de medir?",
      "hint": "Un par pasa cuando, al final, ningún otro cúbit está atado a él. Una puerta aplicada solo a ese otro cúbit no lo desata.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "`h(0)`, `cnot(0, 1)`",
            "correct": true
          },
          {
            "text": "`h(0)`, `cnot(0, 1)`, `cnot(1, 2)`, `h(2)`",
            "why": "La `h(2)` actúa solo sobre el cúbit 2, y nada que se haga solo en el cúbit 2 cambia lo que muestran los cúbits 0 y 1. Siguen fallando la segunda prueba."
          },
          {
            "text": "`h(0)`, `cnot(0, 1)`, `cnot(1, 2)`, `cnot(1, 2)`",
            "correct": true
          },
          {
            "text": "`h(0)`, `cnot(0, 1)`, `cnot(0, 2)`",
            "why": "La copia se toma del cúbit 0 en vez del cúbit 1, y estropea la segunda prueba de la misma manera."
          },
          {
            "text": "`h(1)`, `cnot(1, 0)`",
            "correct": true
          },
          {
            "text": "`h(0)`, `h(1)`",
            "why": "Estos dos son independientes. Con medición directa coinciden solo cerca de la mitad de las veces."
          }
        ]
      },
      "a": "`cnot(1, 2)` ata el cúbit 2 al par. Si la quitas, el par queda intacto, y si la aplicas dos veces también, porque la segunda deshace la primera. A un par de Bell le da igual cuál de los dos cúbits sea el control.",
      "review": "01-foundations#entrelazamiento"
    },
    {
      "id": "apply-found-readme",
      "q": "Un par de cúbits coincidía en cada shot con medición directa, pero solo en la mitad con una `H` en ambos antes. Reparaste el circuito. En un simulador sin ruido, el par ahora coincide en 1,000 de 1,000 shots en las dos pruebas. ¿Qué frase va en el README?",
      "hint": "Busca las pruebas, el número de shots y la máquina, y una afirmación que no vaya más allá de lo que eso respalda.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "\"Simulado sin ruido, el par coincidió en 1,000 de 1,000 shots, con medición directa y con una `H` en ambos antes. Un par sin entrelazar promedia como mucho el 75% entre las dos.\"",
            "correct": true
          },
          {
            "text": "\"Tras la reparación, el par coincidió en 1,000 de 1,000 shots con medición directa en un simulador sin ruido, lo que confirma que la reparación funciona y que los cúbits están entrelazados.\"",
            "why": "El par ya pasaba la prueba directa antes de la reparación, así que esa prueba no dice nada sobre ella."
          },
          {
            "text": "\"El par pasó una prueba de Bell en un simulador sin ruido en 1,000 de 1,000 shots, lo que descarta cualquier explicación clásica de la forma en que coinciden los dos cúbits.\"",
            "why": "Una prueba de Bell (CHSH) usa otros ángulos de medición. Ninguna de estas dos pruebas lo es."
          },
          {
            "text": "\"El par coincidió en 1,000 de 1,000 shots en las dos pruebas en un simulador sin ruido, así que el hardware del cliente preparará el mismo par entrelazado.\"",
            "why": "Un simulador sin ruido dice qué hace el circuito cuando cada puerta es perfecta. No dice nada de una máquina concreta."
          }
        ]
      },
      "a": "La frase nombra las dos pruebas, los shots y la máquina, y da el límite que le da sentido al resultado: un par sin entrelazar no puede superar el 75% de promedio entre las dos.",
      "review": "01-foundations#entrelazamiento"
    },
    {
      "id": "apply-found-file",
      "q": "Un cliente necesita el par de Bell (|00⟩ + |11⟩)/√2, con su medición, en un archivo OpenQASM 3. El archivo empieza con `OPENQASM 3.0;` y `qubit[2] q;`. ¿Qué líneas van después?",
      "hint": "Las puertas se ejecutan de arriba abajo, y el control se escribe primero.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "`cnot q[0], q[1]; h q[0]; bit[2] c; c = measure q;`",
            "why": "El `cnot` se ejecuta cuando los dos cúbits aún valen 0, así que no hace nada. El cúbit 1 siempre da 0."
          },
          {
            "text": "`h q[0]; h q[1]; bit[2] c; c = measure q;`",
            "why": "Nada une los dos cúbits, así que aparecen los cuatro resultados."
          },
          {
            "text": "`h q[0]; cnot q[0], q[1]; cnot q[1], q[2]; bit[2] c; c = measure q;`",
            "why": "Esto añade una puerta sobre `q[2]`, y el archivo declara solo dos cúbits."
          },
          {
            "text": "`h q[0]; cnot q[0], q[1]; bit[2] c; c = measure q;`",
            "correct": true
          }
        ]
      },
      "a": "Braket acepta el nombre `cnot`. Una herramienta ajena a Braket puede pedir la línea `include \"stdgates.inc\";` y el nombre `cx`.",
      "review": "01-foundations#el-modelo-de-circuitos"
    }
  ]
}
```

## A dónde va esto después

Ya puedes describir un cúbit, impulsarlo con puertas, medirlo con honestidad y entrelazar un par —
el vocabulario completo del modelo de circuitos. Hasta ahora cada circuito ha corrido en un simulador perfecto.
El siguiente módulo, **`02-hardware`**, deja el mundo ideal: QPU reales en Amazon Braket, el
ruido que las corrompe, los simuladores gestionados que las sustituyen, y el costo de cada
shot. El par de Bell que acabas de construir es exactamente el circuito que los ingenieros de hardware corren primero para preguntarle a una
máquina real: *¿estás entrelazando en absoluto?*

---

## Referencias

### Documentación de AWS
- [What is Amazon Braket?](https://docs.aws.amazon.com/braket/latest/developerguide/what-is-braket.html) — Descripción general del servicio, capacidades y modelo de precios
- [Building quantum tasks](https://docs.aws.amazon.com/braket/latest/developerguide/braket-build.html) — Cómo construir y enviar circuitos vía el SDK
- [Getting started with Amazon Braket](https://docs.aws.amazon.com/braket/latest/developerguide/braket-get-started.html) — Guía de configuración y creación del primer notebook
- [Amazon Braket SDK GitHub](https://github.com/aws/amazon-braket-sdk-python) — Código fuente, ejemplos y referencia de API
- [Amazon Braket examples repository](https://github.com/amazon-braket/amazon-braket-examples) — Notebooks de ejemplo oficiales

### Recursos en video
- [Quantum Computing Fundamentals — AWS re:Invent 2023 (CMP301)](https://www.youtube.com/watch?v=8fmiOg2wTRs) — Dr. Simone Severini, 60 min, cubre cúbits hasta algoritmos variacionales con demos de Braket
- [Introduction to Quantum Computing — MIT OpenCourseWare](https://www.youtube.com/watch?v=lZ3bPUKo5zc) — Prof. Peter Shor, 80 min, fundamentos matemáticos rigurosos
- [Quantum Computing for Computer Scientists](https://www.youtube.com/watch?v=F_Riqjdh2oM) — Charla de Microsoft Research por Andrew Helwer, 65 min, excelente puente de CS a lo cuántico
- [Essence of Linear Algebra — 3Blue1Brown](https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab) — Fundamentos visuales de álgebra lineal (repaso de prerrequisitos)
- [Amazon Braket Getting Started Tutorial](https://www.youtube.com/watch?v=LxCMPcE_bXU) — Canal AWS Developer, 15 min, recorrido práctico del SDK
- [Bloch Sphere Visualization Explained](https://www.youtube.com/watch?v=vUVkS1XZVCg) — Looking Glass Universe, 12 min, explicación intuitiva de la esfera de Bloch

### Artículos y lectura adicional
- [Nielsen & Chuang "Quantum Computation and Quantum Information"](https://www.cambridge.org/highereducation/books/quantum-computation-and-quantum-information/01E10196D0A682A6AEFFEA52D53BE9AE) — El libro de texto definitivo; los capítulos 1-4 cubren el material de esta sección
- [Qiskit Textbook: Single Systems](https://learning.quantum.ibm.com/course/basics-of-quantum-information/single-systems) — Compañero interactivo que cubre los mismos conceptos con notación distinta
- [Amazon Braket Digital Learning Plan](https://skillbuilder.aws/learning-plan/EH35DWGU3R/amazon-braket--knowledge-badge-readiness-path-includes-labs) — Cursos de AWS Skill Builder con labs y una insignia digital
