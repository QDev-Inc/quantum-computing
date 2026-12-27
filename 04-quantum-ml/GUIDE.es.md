# Aprendizaje automático cuántico

El aprendizaje automático cuántico es una idea sencilla disfrazada de algo intimidante: **el modelo es un circuito cuántico.** Introduces datos clásicos, un circuito parametrizado los transforma y una medición devuelve una predicción — y entrenas los parámetros exactamente como en una red neuronal, usando la maquinaria variacional de `03-algorithms`. Este módulo recorre ese bucle de extremo a extremo: introducir los datos, construir el modelo, aprender (de dos maneras) y confrontar el muro contra el que choca todo el campo — las mesetas estériles (*barren plateaus*). Cada idea de abajo se ejecuta en vivo en tu navegador.

> **Al terminar podrás** codificar datos clásicos en estados cuánticos, construir y entrenar un clasificador cuántico variacional, usar kernels cuánticos y diagnosticar mesetas estériles (*barren plateaus*). **Conviene tener primero:** `03-algorithms` (el bucle variacional, gradientes por parameter-shift) y bases de ML clásico (pérdida, descenso por gradiente, SVMs). Todo en esta página es una simulación autocontenida — no se necesita AWS.

---

## Introducir los datos: codificación

Una computadora cuántica solo puede aprender de datos que hayas cargado en un estado cuántico, y **cómo los cargas fija el espacio de características que el modelo llega a ver.** Las estrategias principales:

```qcard
{"id":"qml-encoding-determines-feature-space-1","prompt":"Cada punto de datos tiene dos características, x₁ y x₂. El circuito aplica RY(x₁) al qubit 0, después capas entrenables que entrelazan los qubits 0 y 1, y mide ⟨Z₀⟩. Las dos clases difieren solo en x₂, y tras un entrenamiento largo el modelo sigue fallando la mitad de los puntos. ¿Qué lo arregla?","check":{"type":"choice","options":[{"text":"Añadir un RY(x₂) en el qubit 1, antes de las capas entrenables.","correct":true},{"text":"Añadir más capas entrenables, para que el circuito aprenda x₂.","why":"Las puertas entrenables actúan sobre el estado que creó la codificación. Dos puntos que cargan el mismo estado salen iguales, sean cuales sean las puertas."},{"text":"Entrenar más pasos, para que el optimizador tenga tiempo de separar x₂.","why":"No hay ninguna frontera que encontrar. Ambas clases llegan a la parte entrenable como los mismos estados."},{"text":"Medir también el qubit 1, para que la salida informe x₂.","why":"x₂ nunca entró en el circuito, así que ninguna medición puede informarla."}]},"answer":"La codificación fija el espacio de características, dado por el mapa de características cuántico, antes de que ocurra cualquier entrenamiento. Dos puntos que cargan el mismo estado siguen iguales tras cada puerta posterior y dan las mismas estadísticas de medición, así que un modelo solo puede separar lo que la codificación hace separable. Elegir la codificación es una decisión de modelado."}
```

- **Codificación en base** — mapear un entero a `|x⟩`. Simple, pero un qubit por bit y sin características continuas.
- **Codificación angular** — mapear cada característica a una rotación: `|φ(x)⟩ = ⊗ᵢ RY(xᵢ)|0⟩`. Un qubit por característica, eficiente en hardware; el espacio de características es la superficie de `n` esferas de Bloch.
- **Codificación de amplitud** — empaquetar `N` características en las `N` amplitudes de `⌈log₂N⌉` qubits. Exponencialmente compacta, pero `O(N)` puertas para prepararla. Nota: la rutina de Möttönen del workspace (`lib.ml.feature_maps.amplitude_encoding`) es el caso solo-Ry: necesita características **no negativas** y una longitud que sea **potencia exacta de 2**, y lanza error en caso contrario. El explorador de abajo muestra la construcción general con signo, así que renderiza sin problema entradas que el Python rechaza — para datos con signo en un notebook, usa codificación angular.
- **Codificación IQP / ZZ** — Hadamards, luego rotaciones de un qubit y ZZ impulsadas por *productos* de características. Construye un espacio de características exponencialmente grande y estructurado — la base de los kernels cuánticos con potencial ventaja.
- **Re-uploading** — codificar los datos *otra vez* en capas posteriores, multiplicando la expresividad sin añadir qubits.

Codifica tú mismo un punto de 2 características y observa el estado que produce — cambia entre angular, amplitud e IQP y mira qué tan distinto acomoda cada una los datos:

```qencode
{"x": [0.6, 0.9], "encoding": "angle"}
```

El widget acaba de acomodar ese punto por ti — ahora construye la misma codificación angular tú mismo, en Python real de Braket (calificado ejecutando tu código en el navegador):

```qchallenge
{
  "id": "qml-angle-encode-py-1",
  "prompt": "Codifica angularmente el punto de 2 características x = (0.6, 0.9) en Python real de Braket: aplica RY(0.6) al qubit 0 y RY(0.9) al qubit 1. Asigna tu circuito a `circuit`.",
  "qubits": 2,
  "target": { "program": "RY 0 0.6\nRY 1 0.9" },
  "starter": "from braket.circuits import Circuit\ncircuit = Circuit()",
  "hint": "La codificación angular mapea cada característica a una rotación en Y: un RY por qubit, llevando el valor de la característica en radianes. Introduce las características completas 0.6 y 0.9 — el ry de Braket toma el ángulo directamente, así que no las divides a la mitad en 0.3 y 0.45 tú mismo.",
  "tier": "py"
}
```

La vista de distribución de esa misma codificación vale la pena memorizar — codifica angularmente el punto exactamente como lo hizo el widget y predice qué devuelve con más frecuencia una medición:

```qpredict
{
  "id": "qml-predict-encoded-point-1",
  "prompt": "La codificación angular carga el punto x = (0.6, 0.9) como RY(0.6) en el qubit 0 y RY(0.9) en el qubit 1. ¿Qué estado de la base es el resultado de medición más probable?",
  "program": "RY 0 0.6\nRY 1 0.9",
  "mode": "top-outcome",
  "hint": "RY(x) deja P(1) = sin²(x/2) — el semiángulo es la trampa. sin²(0.3) ≈ 0.09 y sin²(0.45) ≈ 0.19, así que ambos qubits se quedan muy sesgados hacia |0⟩ y 00 domina con cerca del 74%. Características pequeñas apenas se alejan del polo norte — que es exactamente por qué la escala a la que codificas cambia el modelo."
}
```

Una sutileza que el widget hace visible: sobreescalar las características las enrolla alrededor de la esfera de Bloch y aliasa entradas distintas entre sí. La codificación es una decisión de modelado, no una formalidad.

Una segunda sutileza: las rotaciones de características de IQP son todas diagonales (RZ y ZZ), así que dentro de un solo bloque H-luego-diagonal escriben los datos en *fases* mientras cada estado de la base conserva la magnitud que le dieron los Hadamards. (El mapa completo del widget ejecuta ese bloque dos veces — la segunda capa H convierte las fases del primer bloque en las barras desiguales que viste.) Predice qué resultados siguen vivos después de un bloque:

```qpredict
{
  "id": "qml-predict-iqp-phases-1",
  "prompt": "Un mapa de características al estilo IQP codifica x = (0.6, 0.9): H en ambos qubits, luego RZ(0.6) en el qubit 0, RZ(0.9) en el qubit 1, y una interacción ZZ que lleva la característica producto 0.54. ¿Qué estados de la base tienen probabilidad no nula?",
  "program": "H 0\nH 1\nRZ 0 0.6\nRZ 1 0.9\nCNOT 0 1\nRZ 1 0.54\nCNOT 0 1",
  "mode": "nonzero-states",
  "hint": "Tras los Hadamards, toda operación restante es una escritura de fase (el sándwich CNOT–RZ–CNOT es una rotación ZZ): las fases cambian, las magnitudes nunca. Los cuatro estados se quedan en 25% — tras un solo bloque las características son invisibles a una lectura simple en base Z. Los mapas IQP se ganan su lugar por interferencia: capas H extra (el mapa del widget ejecuta dos bloques) o un mapa inverso de kernel convierten esas fases en diferencias medibles."
}
```

## El modelo: un PQC es una red neuronal

Un circuito cuántico parametrizado (PQC) con parámetros $\theta$ define una función
$f(x;\theta)$: codificar $x$, aplicar capas unitarias entrenables $U(\theta)$, medir un observable. La
analogía con una red neuronal es exacta —

- codificación de datos ↔ capa de entrada,
- unitarias parametrizadas ↔ capas ocultas,
- medición (p. ej. $\langle Z_0\rangle$) ↔ salida.

```qcard
{"id":"qml-pqc-is-neural-net-1","prompt":"Un modelo codifica angularmente 4 características en 4 qubits, un RY(x) en cada uno. Después vienen 3 capas entrenables, cada una con un RY(θ) en cada qubit y una cadena de 3 CNOT. Termina midiendo ⟨Z₀⟩. ¿Cuántos parámetros entrenables tiene el modelo?","hint":"El entrenamiento ajusta las capas ocultas de la red. ¿Qué puertas son, y cuáles de ellas tienen un ángulo?","check":{"type":"number","fields":[{"label":"Parámetros","answer":12,"tolerance":0}],"misses":[{"values":[16],"why":"Eso cuenta también las 4 rotaciones de codificación. Sus ángulos son los datos, que el entrenamiento no cambia."},{"values":[21],"why":"Eso cuenta también los 9 CNOT. Un CNOT no tiene ángulo, así que no hay nada que entrenar en él."},{"values":[3],"why":"Ese es el número de capas entrenables. Cada capa tiene un ángulo propio en cada qubit."}]},"answer":"3 capas × 4 rotaciones = 12. En la imagen de la red neuronal, las capas entrenables U(θ) son las capas ocultas. La codificación es la capa de entrada, con ángulos que vienen de los datos, y la medición de ⟨Z₀⟩ es la capa de salida."}
```

Las primeras dos capas de esa red son algo que ya puedes construir a mano — una capa de entrada que codifica una característica, y una sola puerta entrelazadora que la comparte con un segundo qubit:

```qchallenge
{
  "id": "qml-challenge-encoded-point-1",
  "prompt": "Construye las primeras dos capas de la red: codifica la característica x = 2π/3 con RY(2.0944) en el qubit 0, luego entrelázala al qubit 1 con un CNOT (control 0). Objetivo: 0.5|00⟩ + 0.866|11⟩.",
  "qubits": 2,
  "target": { "program": "RY 0 2.0944\nCNOT 0 1" },
  "allowedGates": ["RY", "CNOT"],
  "hint": "RY(θ) pone cos(θ/2) en |0⟩ y sin(θ/2) en |1⟩, así que la característica completa 2.0944 va en la puerta — la trampa es introducir el semiángulo 1.0472 tú mismo, lo que aterriza las amplitudes incorrectas. Luego un CNOT con control 0 copia la excitación: la rama |1⟩ invierte el qubit 1, apilando el peso en |00⟩ y |11⟩."
}
```

Los controles de diseño son del mismo tipo que ya conoces: profundidad (número de capas), el patrón de entrelazamiento (lineal / circular / todos-con-todos), las puertas de rotación y la medición. Y igual que en una red neuronal, obtienes gradientes — exactos, vía la **regla de parameter-shift**: para una puerta
$R(\theta)=e^{-i\theta P/2}$,
$$
\frac{\partial f}{\partial \theta} = \tfrac{1}{2}\big[f(\theta+\tfrac{\pi}{2}) - f(\theta-\tfrac{\pi}{2})\big],
$$
una derivada exacta a partir de dos evaluaciones del circuito — sin diferencias finitas.

```qcard
{"id":"qml-parameter-shift-rule-1","prompt":"Quieres ∂f/∂θ para el ángulo de una puerta. Dos evaluaciones del circuito dan f(θ + π/2) = −0.2 y f(θ − π/2) = 0.6. ¿Cuánto vale la derivada?","check":{"type":"number","fields":[{"label":"∂f/∂θ","answer":-0.4,"tolerance":0.005}],"misses":[{"values":[-0.8],"why":"Esa es la diferencia completa. La regla toma la mitad."},{"values":[0.4],"why":"El tamaño es correcto y el signo está invertido. La regla toma el valor en θ + π/2 menos el valor en θ − π/2."},{"values":[0.2],"why":"Ese es el promedio de los dos valores. La regla toma la mitad de su diferencia."},{"values":[-0.2546],"why":"Eso divide la diferencia entre la distancia de los dos ángulos, π, como una diferencia finita. La regla de parameter-shift la multiplica por ½."}]},"answer":"La mitad de la diferencia: ½ × (−0.2 − 0.6) = −0.4. La regla de parameter-shift necesita solo estas dos evaluaciones por ángulo, y la fórmula es exacta, sin error de diferencias finitas."}
```

La capa de salida de esta "red" no es más que un valor esperado — así que lee uno
tú mismo. El modelo de abajo ha codificado una entrada como una rotación concreta. Calcula lo que lee su salida $\langle Z_0\rangle$:

```qexpect
{
  "id": "qml-expect-encoded-readout-1",
  "prompt": "Un modelo de un qubit codifica una entrada como RY(π/3) aplicada a |0⟩. La salida del modelo es la esperanza ⟨Z₀⟩. ¿Cuál es su valor?",
  "program": "RY 0 1.0472",
  "observable": "Z 0",
  "hint": "RY(θ) inclina el vector de Bloch θ lejos de +Z, así que ⟨Z⟩ = cos θ — y cos(π/3) = 1/2. La trampa del 0.75 es P(medir +1) = (1 + ⟨Z⟩)/2, no la esperanza en sí."
}
```

Y la lectura es un control de diseño por derecho propio. Mantén el estado exactamente como está y cambia el observable medido — el modelo reporta una *característica distinta* de la misma codificación:

```qexpect
{
  "id": "qml-expect-x-readout-1",
  "prompt": "El mismo estado codificado — RY(π/3) aplicada a |0⟩ — pero el modelo ahora lee ⟨X₀⟩ en lugar de ⟨Z₀⟩. ¿Cuál es el valor?",
  "program": "RY 0 1.0472",
  "observable": "X 0",
  "hint": "Tras RY(θ) el vector de Bloch es (sin θ, 0, cos θ): la lectura en Z dio cos(π/3) = 0.5, pero X lee la componente horizontal sin(π/3) = √3/2 ≈ 0.87. Mismo estado, distinto observable, distinta salida — la base de medición es una decisión de modelado, no un detalle posterior."
}
```

## Dos formas de aprender

Con los datos codificados y los gradientes en mano, hay dos rutas hacia un modelo entrenado.

**Kernels cuánticos.** No entrenes el circuito en absoluto — úsalo para *medir similitud*. Codifica cada punto con un mapa de características y calcula el kernel de fidelidad
$$
K(x_i, x_j) = |\langle \phi(x_i)|\phi(x_j)\rangle|^2,
$$
luego entrega la matriz kernel a un SVM clásico. La matriz tiene una entrada por cada par de puntos de entrenamiento, así que el número de evaluaciones del circuito crece como el cuadrado del conjunto de datos. Ajustar el SVM es un problema convexo: no tiene mínimos locales malos. El mapa de características cuántico puede tallar un límite en un espacio difícil de alcanzar clásicamente — convirtiendo un conjunto de datos linealmente inseparable en separable. Pruébalo: cambia el mapa de características y mueve el deslizador de escala para ver cómo la sobrecodificación *perjudica*.

```qkernel
{"dataset": "circles", "map": "iqp"}
```

**Entrenamiento variacional.** O entrena el circuito de extremo a extremo, como una red neuronal: codifica $x$, aplica el ansatz $U(\theta)$, mide $\langle Z_0\rangle$, calcula una pérdida y desciende el gradiente (parameter-shift). Presiona **Entrenar** y observa cómo un clasificador minúsculo de 2 qubits talla su frontera de decisión mientras cae la pérdida:

```qvqc
{"dataset": "blobs"}
```

La frontera que acabas de ver la traza un signo: el entrenador etiqueta un punto $+1$ o $-1$ según el signo de $\langle Z_0\rangle$. Empuja una característica codificada más allá del ecuador y la lectura se vuelve negativa — verifica el lado $-1$ a mano:

```qexpect
{
  "id": "qml-expect-negative-class-1",
  "prompt": "Un clasificador variacional etiqueta puntos por el signo de ⟨Z₀⟩. Una entrada se codifica como RY(2π/3) aplicada a |0⟩. ¿Qué lee ⟨Z₀⟩ para este punto?",
  "program": "RY 0 2.0944",
  "observable": "Z 0",
  "hint": "⟨Z⟩ = cos θ, y 2π/3 queda pasado el ecuador: cos(2π/3) = −1/2. Las probabilidades nunca pueden ser negativas pero las esperanzas sí — la trampa del 0.75 es P(medir 1) = (1 − ⟨Z⟩)/2, no la lectura. Una salida con signo es exactamente lo que permite que un solo número actúe como etiqueta de clase."
}
```

Ese entrenador lee su predicción de $\langle Z_0\rangle$ sobre un estado de dos qubits *entrelazado* — y el entrelazamiento hace algo contraintuitivo a una lectura de un solo qubit. Calcula el valor:

```qexpect
{
  "id": "qml-expect-entangled-readout-1",
  "prompt": "Una capa entrelazadora prepara el estado de Bell (H luego CNOT). Tu modelo toma su salida de la esperanza de un solo qubit ⟨Z₀⟩. ¿Cuál es ese valor?",
  "program": "H 0\nCNOT 0 1",
  "observable": "Z 0",
  "hint": "Solo, un qubit entrelazado es un lanzamiento de moneda: la marginal de un solo qubit del estado de Bell está máximamente mezclada, así que ⟨Z₀⟩ = 0. La correlación vive en lecturas conjuntas como ⟨Z₀Z₁⟩ — una lección de diseño de lectura: entrelaza demasiado justo antes de medir un qubit y tu modelo emite ruido."
}
```

La corrección de esa pista vale la pena hacerla, no solo leerla: mueve la lectura al observable conjunto y la señal que perdió el qubit individual regresa —

```qexpect
{
  "id": "qml-expect-zz-correlation-1",
  "prompt": "El mismo modelo de estado de Bell (H luego CNOT), pero la lectura es ahora la característica de correlación ⟨Z₀Z₁⟩. ¿Cuál es su valor?",
  "program": "H 0\nCNOT 0 1",
  "observable": "Z 0 Z 1",
  "hint": "Cada qubit solo es un lanzamiento de moneda (⟨Z₀⟩ = ⟨Z₁⟩ = 0), pero el par siempre coincide: los únicos resultados son 00 y 11, y ambos son autoestados +1 de Z₀Z₁, así que la esperanza es exactamente +1. El entrelazamiento mueve la señal de las marginales a las correlaciones — un observable conjunto es cómo un modelo la lee de vuelta."
}
```

## Arquitecturas de QNN

El ansatz $U(\theta)$ es donde vive el arte. Familias comunes:

- **Eficiente en hardware** — alternar rotaciones de un qubit con CNOTs de vecinos cercanos. Superficial y amigable con el dispositivo, pero propensa a las mesetas estériles (*barren plateaus*) de abajo.
- **Fuertemente entrelazante** — un anillo de puertas de entrelazamiento cuyo alcance cambia de una capa a otra. Más expresiva, más profunda.
- **QNN convolucional** — puertas locales en un patrón invariante por traslación, al estilo de las CNN; buena para datos con estructura espacial.

Cablear estos patrones de entrelazamiento es donde los circuitos reales fallan en silencio. La capa de abajo debía ejecutar una cadena lineal de CNOT, pero tal como está cableada ninguna puerta de dos qubits toca el qubit de lectura — se queda en un estado producto, y nada de lo que haga una capa posterior puede enrutar las otras características hacia $\langle Z_0\rangle$:

```qdebug
{
  "id": "qml-debug-decoupled-readout-1",
  "prompt": "Esta capa eficiente en hardware debería entrelazar el registro como una cadena lineal — CNOT(0,1) luego CNOT(1,2) — de modo que el qubit de lectura 0 quede entrelazado con el resto y las capas posteriores puedan dirigir cada característica hacia ⟨Z₀⟩. Tal como está cableada, los entrelazadores solo tocan los qubits 1 y 2, dejando el qubit 0 desacoplado. Recablea la capa de entrelazamiento.",
  "qubits": 3,
  "broken": { "program": "RY 0 0.7854\nRY 1 0.7854\nRY 2 0.7854\nCNOT 1 2\nCNOT 2 1" },
  "target": { "program": "RY 0 0.7854\nRY 1 0.7854\nRY 2 0.7854\nCNOT 0 1\nCNOT 1 2" },
  "allowedGates": ["RY", "CNOT"],
  "hint": "Rastrea qué qubits toca cada CNOT: ninguno involucra el qubit 0, así que el qubit de lectura se queda en un estado producto y ninguna capa posterior puede llevar las otras características hasta ⟨Z₀⟩. Mantén las tres rotaciones RY y reconstruye la cadena desde el qubit de lectura hacia abajo: CNOT(0,1), luego CNOT(1,2). El propio ⟨Z₀⟩ vale lo mismo justo después del arreglo; el entrelazamiento rinde cuando le sigue otra capa de rotaciones."
}
```

Más expresivo no es automáticamente mejor — lo que la siguiente sección deja dolorosamente claro.

## El problema: mesetas estériles (*barren plateaus*)

Aquí está el muro. Para PQCs suficientemente aleatorios y expresivos, el gradiente de la función de costo
**se anula exponencialmente con el número de qubits**: $\mathrm{Var}(\partial C/\partial\theta) \sim 2^{-n}$.
El optimizador ve un paisaje plano, sin rasgos, y no progresa — y ninguna cantidad de pasos de entrenamiento ayuda, porque no hay pendiente que seguir.

Míralo ocurrir. La gráfica de abajo muestrea circuitos aleatorios y rastrea la varianza del gradiente frente al número de qubits. El costo **global** (medir todos los qubits) colapsa exponencialmente; el costo **local** (medir un qubit) se mantiene en una banda a profundidad baja — la mitigación más importante de todas.
Luego sube el deslizador de profundidad y observa cómo la banda local también empieza a inclinarse — la localidad compra entrenabilidad, no inmunidad, y Cerezo et al. muestran que el costo local también colapsa una vez que la profundidad crece bastante más allá del rango que ofrece este deslizador:

```qcard
{"id":"qml-barren-plateau-1","prompt":"Para un circuito aleatorio y expresivo con un costo global, la varianza del gradiente es 0.064 con 4 qubits y cae como 2^(−n) con el número de qubits n. ¿Cuánto vale con 10 qubits?","hint":"¿Cuántas veces se divide a la mitad al pasar de 4 qubits a 10?","check":{"type":"number","fields":[{"label":"Varianza","answer":0.001,"tolerance":5e-05}],"misses":[{"values":[0.0256],"why":"Eso la escala por 4/10, como si cayera en proporción a 1/n. Se divide a la mitad con cada qubit que añades."},{"values":[6.25e-05],"why":"Eso divide entre 2¹⁰. El valor 0.064 ya corresponde a 4 qubits, así que solo cuentan los 6 añadidos."},{"values":[0.032],"why":"Eso la divide a la mitad una vez. Se divide a la mitad una vez por cada uno de los 6 qubits añadidos."}]},"answer":"Seis qubits más la dividen a la mitad seis veces: 0.064 / 2⁶ = 0.001. Esto es una meseta estéril (barren plateau). El paisaje se aplana exponencialmente al añadir qubits, y el optimizador no tiene pendiente que seguir. La mitigación más importante es un costo local, hecho de términos que miden cada uno un qubit o unos pocos, con el mismo mínimo que la meta real."}
```

```qbarren
{"depth": 2, "samples": 400}
```

Usar un costo local solo ayuda si el nuevo costo sigue buscando la misma respuesta. Supón que la meta es un circuito que deje todos los qubits en $\ket{0}$. El costo global es la probabilidad de que la cadena completa no sea toda ceros. Medir solo el qubit 0 entrena bien y resuelve otro problema: queda satisfecho aunque los demás qubits tengan cualquier valor. Usa el promedio, sobre todos los qubits, de la probabilidad de que cada uno lea 1. Cada término mira un solo qubit, así que el gradiente sobrevive a profundidad baja, y el promedio llega a cero justo para el estado que buscabas.

Las demás mitigaciones siguen la misma lógica: mantén las funciones de costo locales, mantén los ansätze estructurados (inspirados en el problema, no aleatorios), inicializa cerca de la identidad y entrena capa por capa. Las mesetas estériles (*barren plateaus*) son *la* razón por la que "simplemente hazlo más grande" falla en QML.

## El tooling: PennyLane + Braket

PennyLane es el framework que hace todo esto diferenciable en Braket — maneja gradientes por parameter-shift en dispositivos de Braket y en hardware, backprop en el simulador propio de PennyLane, una biblioteca de optimizadores y cambio de dispositivo en una línea:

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

PennyLane maneja diferenciación automática (parameter-shift en dispositivos de Braket y QPU, backprop en `default.qubit` de PennyLane), una biblioteca de optimizadores (descenso por gradiente, Adam, QNG), cambio de dispositivo en una línea (local → SV1 → QPU) e integración con PyTorch, TensorFlow y JAX.

En el simulador local esos gradientes son gratis; un simulador gestionado (SV1) los mide por minuto, con al menos 3 segundos por tarea. En una QPU, cada evaluación de parameter-shift que se envía por separado es una tarea facturada — y un bucle de entrenamiento multiplica ese medidor rápido. (Algunas QPU aceptan muchos circuitos en una sola tarea; la lección de Hybrid Jobs explica estos program sets.) Cotiza un solo paso de gradiente antes de creer que entrenar en hardware es casual:

```qcostestimate
{
  "id": "qml-cost-param-shift-step-1",
  "prompt": "Un paso de gradiente por parameter-shift para un modelo de 6 parámetros ejecuta 2 evaluaciones por parámetro — 12 tareas — a 100 shots cada una en IonQ. ¿Cuánto cuesta el paso individual?",
  "provider": "IonQ",
  "shots": 100,
  "tasks": 12,
  "hint": "Cada una de las 12 evaluaciones es su propia tarea: un cargo fijo {perTask} más {shots} × {perShot} en shots. La trampa es cotizar una tarea y olvidar que parameter-shift paga el medidor 2 × P veces por paso — y un entrenamiento repite esto en cada iteración."
}
```

## ¿Ayuda de verdad? — y un chequeo

La respuesta honesta: **a veces, y solo para los datos correctos.** Un modelo cuántico ayuda cuando los datos tienen estructura que un mapa de características cuántico captura y los modelos clásicos no pueden de forma eficiente — y los resultados de "power of data" (Huang et al.) muestran que para muchos problemas, el ML clásico con suficientes datos lo iguala o lo supera. QML es una herramienta afilada para estructura específica, no una aceleración universal. Compruébate:

```quiz
{
  "questions": [
    {
      "id": "qml-encoding-matters",
      "q": "Codificas angularmente una característica como RY(s·x) aplicada a |0⟩, donde s es una escala que eliges tú. ¿Cuál es el menor s mayor que 0 con el que los puntos x = 1 y x = 3 cargan el mismo estado, de modo que ningún entrenamiento puede separarlos? Dalo con dos decimales.",
      "hint": "RY(θ) gira el vector de Bloch un ángulo θ. ¿Qué tan separados deben estar dos ángulos para que el vector apunte al mismo lugar?",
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
            "why": "Ese también funciona, pero hay uno menor. Los puntos están a distancia 2, así que sus ángulos difieren en 2s, y una diferencia de 2π ya deja el vector de Bloch apuntando al mismo lugar."
          },
          {
            "values": [
              1.5708
            ],
            "why": "Con esta escala los dos ángulos difieren en π, así que los puntos cargan estados opuestos. Ese es el caso más fácil de separar."
          },
          {
            "values": [
              2.0944
            ],
            "why": "Eso hace que x = 3 dé la vuelta completa hasta |0⟩, el estado de x = 0. Aquí importa la distancia de x = 1 a x = 3, que es 2."
          }
        ]
      },
      "a": "Los dos ángulos difieren en 2s, y los estados coinciden cuando esa diferencia es una vuelta completa, 2π, así que s = π ≈ 3.14. Esto es el aliasing: las características con una escala excesiva dan la vuelta a la esfera de Bloch y caen unas sobre otras. La codificación fija la geometría en la que trabaja el modelo, y un modelo solo puede separar lo que la codificación hace separable.",
      "review": "04-quantum-ml#introducir-los-datos-codificacin"
    },
    {
      "id": "qml-kernel-vs-vqc-tradeoff",
      "q": "Puedes construir un clasificador con un kernel cuántico y un SVM clásico, o con entrenamiento variacional. ¿Cuáles de estas afirmaciones son verdaderas? Selecciona todas.",
      "hint": "Una ruta deja fijo el circuito y compara pares de puntos. La otra cambia el circuito.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Con 400 puntos de entrenamiento hacen falta unas cuatro veces las evaluaciones del kernel que exigen 200.",
            "correct": true
          },
          {
            "text": "Ajustar el SVM a una matriz kernel es un problema convexo, sin mínimos locales malos en los que atascarse.",
            "correct": true
          },
          {
            "text": "El entrenamiento variacional cambia el circuito mismo, así que puede chocar con una meseta estéril (barren plateau).",
            "correct": true
          },
          {
            "text": "La ruta del kernel no ejecuta circuitos cuánticos, porque el SVM es un algoritmo clásico.",
            "why": "El SVM es clásico, pero cada entrada de su matriz es el solapamiento de dos estados codificados, y lo mide un circuito."
          },
          {
            "text": "La matriz kernel tiene una fila por cada ángulo entrenable del circuito, así que los circuitos más profundos la agrandan.",
            "why": "Tiene una fila y una columna por cada punto de entrenamiento. El mapa de características es fijo y no tiene ángulos que entrenar."
          }
        ]
      },
      "a": "Un kernel cuántico deja fijo el mapa de características, mide la similitud de cada par de puntos y entrega la matriz a un SVM convexo. El precio es un número de evaluaciones que crece como el cuadrado del dataset. El entrenamiento variacional ajusta el circuito de extremo a extremo. Es flexible y compacto, pero su paisaje no es convexo y puede volverse plano.",
      "review": "04-quantum-ml#dos-formas-de-aprender"
    },
    {
      "id": "qml-barren-plateau",
      "q": "Tu meta es un circuito que deje los 10 qubits en |0⟩. Minimizas la probabilidad de que la cadena completa no sea toda ceros, con un circuito poco profundo, y el gradiente es casi plano. ¿Qué costo entrena mejor y sigue pidiendo el mismo estado?",
      "hint": "Revisa dos cosas en cada costo: cuántos qubits mira cada término y qué estados lo llevan a su mínimo.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "El promedio, sobre los 10 qubits, de la probabilidad de que cada uno lea 1.",
            "correct": true
          },
          {
            "text": "La probabilidad de que el qubit 0 lea 1, estimada con un solo qubit en cada shot.",
            "why": "Tiene un buen gradiente, pero llega a su mínimo aunque los otros nueve qubits tengan cualquier valor."
          },
          {
            "text": "El promedio, sobre los 10 qubits, de la probabilidad de que cada uno lea 0.",
            "why": "Cada término es local, pero minimizarlo lleva todos los qubits a |1⟩."
          },
          {
            "text": "La misma probabilidad de ahora, estimada con cien veces más shots en cada paso.",
            "why": "Más shots miden el gradiente con más precisión. No lo hacen más grande, y es el costo global lo que lo hace pequeño."
          }
        ]
      },
      "a": "Con un costo global, la varianza del gradiente cae exponencialmente con el número de qubits. Cada término del promedio mira un solo qubit, así que su gradiente sobrevive a profundidad baja, y el promedio es cero solo cuando todos los qubits están en |0⟩. Otras mitigaciones son un ansatz estructurado, parámetros que empiezan cerca de la identidad y el entrenamiento capa por capa.",
      "review": "04-quantum-ml#el-problema-mesetas-estriles-barren-plateaus"
    },
    {
      "id": "qml-parameter-shift",
      "q": "La salida de un modelo es f(θ) = cos θ. La regla de parameter-shift da su derivada como ½[f(θ + π/2) − f(θ − π/2)]. Un colega cambia π/2 por un desplazamiento pequeño de 0.01 y conserva el ½. En θ = π/2, ¿qué devuelve cada versión? Los ángulos están en radianes.",
      "hint": "Pon los números: la primera versión necesita cos π y cos 0. Para la segunda, usa la misma fórmula y calcula cuánto se mueve cos θ con un paso tan pequeño a cada lado de π/2.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Desplazamiento de π/2",
            "answer": -1,
            "tolerance": 0.005
          },
          {
            "label": "Desplazamiento de 0.01",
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
            "why": "La primera es correcta. El ½ corresponde solo al desplazamiento de π/2. Con un desplazamiento pequeño tendrías que dividir entre 2 × 0.01 para acercarte a −1."
          },
          {
            "values": [
              1,
              0.01
            ],
            "why": "Los tamaños son correctos y los signos están invertidos. Cerca de π/2 el coseno va bajando, así que el valor en el ángulo mayor es el menor."
          },
          {
            "values": [
              -2,
              -0.02
            ],
            "why": "Esas son las diferencias antes del ½."
          }
        ]
      },
      "a": "La derivada verdadera es −sin(π/2) = −1. La regla la encuentra exactamente con dos ejecuciones del circuito: ½(cos π − cos 0) = −1. Con un desplazamiento de 0.01 la misma fórmula da cerca de −0.01. Parameter-shift es una fórmula exacta ligada a un desplazamiento grande y fijo. Los pasos pequeños son de las diferencias finitas, que dividen entre el paso y siguen siendo aproximadas.",
      "review": "04-quantum-ml#el-modelo-un-pqc-es-una-red-neuronal"
    }
  ]
}
```

---

## Práctica mixta

Hasta ahora cada ejercicio estaba bajo el título que nombraba su herramienta. Estos cuatro no. Cada uno necesita una idea de esta sección y otra de una sección anterior, y el primer trabajo es decidir cuáles. Elige o escribe tu respuesta. El sitio la corrige, te dice por qué y trae la pregunta de vuelta al repaso, antes si fallaste.

```quiz
{
  "questions": [
    {
      "id": "mix-qml-amplitude-encoding-depth",
      "q": "Cargas 256 características con codificación de amplitud. Su número de puertas crece como O(N), así que tómalo como 256 puertas de dos qubits, cada una con un 99% de probabilidad de ejecutarse sin error, independiente de las demás. ¿Cuántos qubits usa y cuál es la probabilidad de que todo el circuito se ejecute sin error?",
      "hint": "Cada qubit añadido duplica el número de amplitudes. Para puertas independientes, las probabilidades se multiplican.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Qubits",
            "answer": 8,
            "tolerance": 0
          },
          {
            "label": "P(sin error)",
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
            "why": "La probabilidad es correcta. Un qubit por característica es lo que usa la codificación angular. La de amplitud guarda las características en 2ⁿ amplitudes."
          },
          {
            "values": [
              8,
              0.923
            ],
            "why": "Los qubits son correctos. Esa probabilidad cuenta una puerta por qubit, 0.99⁸. Las puertas crecen con las 256 características."
          },
          {
            "values": [
              8,
              0.99
            ],
            "why": "Los qubits son correctos. Esa es la probabilidad de una sola puerta, y tienen que funcionar las 256."
          }
        ]
      },
      "a": "log₂ 256 = 8 qubits, y 0.99²⁵⁶ ≈ 0.076. La codificación de amplitud ahorra qubits, pero el circuito que prepara amplitudes arbitrarias crece con el número de características, y el ruido se acumula a lo largo de él. La codificación angular gastaría 256 qubits en una sola capa de rotaciones de un qubit.",
      "review": "04-quantum-ml#introducir-los-datos-codificacin"
    },
    {
      "id": "mix-qml-same-loop-as-qaoa",
      "q": "QAOA para MaxCut y un clasificador variacional ejecutan el mismo tipo de bucle. ¿Cuáles de estas afirmaciones son verdaderas para los dos? Selecciona todas.",
      "hint": "Ambos tienen un circuito con ángulos ajustables y un programa clásico que los ajusta. Fíjate en de dónde sale cada circuito y qué número intenta mejorar.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Un optimizador clásico elige el siguiente conjunto de ángulos para el circuito.",
            "correct": true
          },
          {
            "text": "En una QPU, el costo sale de valores esperados estimados con muchos shots.",
            "correct": true
          },
          {
            "text": "Las puertas entrelazadoras del circuito siguen las aristas del grafo que se resuelve.",
            "why": "Solo en QAOA, cuya unitaria de costo sale del problema. El clasificador tiene una capa de codificación y después capas entrenables."
          },
          {
            "text": "El costo compara la salida del circuito con las etiquetas de un conjunto de entrenamiento.",
            "why": "Solo el clasificador tiene datos y etiquetas. El costo de QAOA es el corte esperado de un grafo."
          },
          {
            "text": "Cada nuevo conjunto de ángulos obliga a ejecutar otra vez el circuito para obtener su costo.",
            "correct": true
          }
        ]
      },
      "a": "El bucle es común: ejecutar un circuito parametrizado, estimar valores esperados a partir de shots, dejar que un optimizador clásico actualice los ángulos y repetir. Cambian el objetivo y el circuito. QAOA mejora el corte esperado de un problema, con capas construidas a partir de ese problema. El clasificador reduce una pérdida sobre datos etiquetados, con una capa de codificación seguida de capas entrenables.",
      "review": "03-algorithms#algoritmos-variacionales-y-qaoa"
    },
    {
      "id": "mix-qml-gradient-shot-budget",
      "q": "Un modelo tiene 40 ángulos entrenables. Quieres el gradiente completo de su salida para un punto de datos, con la regla de parameter-shift y 1,000 shots para cada valor esperado. El dispositivo cobra $0.30 por tarea y $0.00145 por shot, y cada ejecución de circuito es su propia tarea. ¿Qué requiere el gradiente?",
      "hint": "La regla necesita un número fijo de evaluaciones por ángulo. La factura tiene dos partes: una cuenta tareas y la otra cuenta cada shot.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Ejecuciones de circuito",
            "answer": 80,
            "tolerance": 0
          },
          {
            "label": "Shots en total",
            "answer": 80000,
            "tolerance": 0
          },
          {
            "label": "Costo en dólares",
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
            "why": "Eso ejecuta el circuito una vez por ángulo. La regla necesita dos evaluaciones por cada ángulo, una a cada lado."
          },
          {
            "values": [
              80,
              80000,
              116.3
            ],
            "why": "Las ejecuciones y los shots son correctos. La cuenta incluye la tarifa por tarea una sola vez. Cada una de las 80 ejecuciones es su propia tarea."
          },
          {
            "values": [
              80,
              1000,
              25.45
            ],
            "why": "Las ejecuciones son correctas. Los 1,000 shots son para cada valor esperado, y cada ejecución mide uno."
          }
        ]
      },
      "a": "Dos evaluaciones por ángulo hacen 80 ejecuciones de circuito y 80,000 shots. La cuenta es 80 × 0.30 + 80,000 × 0.00145 = 24 + 116 = 140 dólares, por un gradiente de un punto de datos. El entrenamiento repite eso en cada paso, así que desarrolla y entrena primero en un simulador.",
      "review": "04-quantum-ml#el-tooling-pennylane-braket"
    },
    {
      "id": "mix-qml-stalled-training-cause",
      "q": "El entrenamiento en una QPU se estancó. Cada gradiente, estimado con 100 shots por ejecución, cae en cualquier punto entre −0.1 y 0.1 y cambia de signo cuando lo repites. En un simulador sin ruido con valores esperados exactos, los mismos gradientes son de unos 0.04. ¿Cuál es la causa más probable?",
      "hint": "Un tipo de causa pertenece al circuito y aparecería también en una máquina perfecta. Otro viene de cómo se miden los números.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "El ruido de muestreo y el error del dispositivo ocultan una pendiente real.",
            "correct": true
          },
          {
            "text": "El circuito está en una meseta estéril (barren plateau), así que su gradiente se anuló.",
            "why": "Una meseta pertenece al circuito, así que el gradiente exacto en el simulador también estaría cerca de cero. Es 0.04."
          },
          {
            "text": "El desplazamiento de π/2 es demasiado grande, así que la derivada es solo aproximada.",
            "why": "La regla de parameter-shift es exacta con ese desplazamiento. Los dos valores discrepan porque uno de ellos se mide con pocos shots."
          },
          {
            "text": "El optimizador llegó a un mínimo, donde todos los gradientes son cero.",
            "why": "En un mínimo los gradientes exactos serían cero. El simulador todavía encuentra una pendiente de 0.04."
          }
        ]
      },
      "a": "La prueba es calcular el mismo gradiente en un simulador sin ruido con valores esperados exactos. Si ahí también es diminuto, el circuito tiene una meseta estéril (barren plateau) y necesita otro ansatz o un costo local. Si ahí es claramente distinto de cero, lo ocultan el ruido o muy pocos shots. Con 100 shots por ejecución, el ruido de muestreo por sí solo puede desdibujar un gradiente en unos 0.07, y con 10,000 shots en unos 0.007.",
      "review": "04-quantum-ml#el-problema-mesetas-estriles-barren-plateaus"
    }
  ]
}
```

---

## Ejercicios prácticos

1. **`notebooks/01-data-encoding.ipynb`** — Implementa codificaciones angular, de amplitud e IQP sobre un pequeño dataset escrito a mano y lee el estado exacto que prepara cada una. Visualiza los estados cuánticos que produce cada codificación. Compara requisitos de qubits y profundidad del circuito.

2. **`notebooks/02-quantum-kernels.ipynb`** — Construye un kernel cuántico usando codificación IQP y léelo de forma exacta del vector de estado. Comprueba que es una similitud válida y que la estimación muestreada coincide dentro del ruido de disparos. Clasifica un problema 2D con una regla de media de clase más cercana. Compara con un kernel de codificación angular.

3. **`notebooks/03-variational-classifier.ipynb`** — Construye un VQC para clasificación binaria en un dataset de juguete (dos nubes de puntos). Calcula gradientes por parameter-shift y verifícalos contra una diferencia finita. Entrena con descenso de gradiente y grafica la frontera de decisión aprendida.

4. **`notebooks/04-pennylane-braket.ipynb`** — Configura PennyLane con backends de Braket. Define QNodes con diferenciación automática y confirma el gradiente a mano contra la regla de parameter-shift. Entrena un clasificador con un optimizador de PennyLane (Adam, descenso de gradiente). Cambia de `default.qubit` a `braket.local.qubit` con una sola cadena; la versión para SV1 y QPU aparece comentada y nunca se ejecuta.

5. **`notebooks/05-qnn-architecture.ipynb`** — Compara arquitecturas de rotaciones producto, eficientes en hardware y fuertemente entrelazantes. Implementa la medida de entrelazamiento de Meyer-Wallach y compara el entrelazamiento promedio que produce cada ansatz con parámetros aleatorios.

6. **`notebooks/06-barren-plateaus.ipynb`** — Demuestra mesetas estériles (*barren plateaus*): grafica la varianza del gradiente vs. número de qubits para circuitos aleatorios. Luego contrasta un costo global con uno local y observa cómo el costo local conserva su gradiente por más tiempo. Las demás mitigaciones (ansatz estructurado, inicialización en la identidad, entrenamiento capa por capa) se describen, no se ejecutan.

7. **`notebooks/07-hybrid-ml-job.ipynb`** — Empaqueta un bucle de entrenamiento QML como un Hybrid Job de Braket. Rastrea la pérdida de entrenamiento vía métricas de CloudWatch. Usa checkpointing para entrenamientos largos. Demuestra un flujo de trabajo QML de producción.

**Scripts:**
- `scripts/feature_maps.py` — Circuitos reutilizables de codificación de datos (angular, amplitud, IQP). El re-uploading no se entrega como encoder — lo construyes tú mismo en `04-pennylane-braket.ipynb` Ejercicio 1.
- `scripts/classifiers.py` — Implementaciones de clasificadores VQC y de kernel cuántico
- `scripts/training.py` — `train_vqc`: descenso por gradiente analítico de PennyLane que devuelve los parámetros óptimos más el historial de pérdida y precisión por época, con una línea de progreso cada diez épocas

## A dónde va esto después

Ya puedes codificar datos, construir y entrenar modelos cuánticos, y reconocer el muro de las mesetas estériles (*barren plateaus*). El siguiente módulo, **`05-quantum-chemistry`**, apunta la misma maquinaria variacional a moléculas: el Variational Quantum Eigensolver (VQE) encuentra energías del estado fundamental de Hamiltonianos moleculares — posiblemente la aplicación a corto plazo más prometedora de todo lo que has construido hasta ahora.

---

## Referencias

### Documentación de AWS
- [Quantum Machine Learning on Amazon Braket](https://github.com/amazon-braket/amazon-braket-examples/tree/main/examples/quantum_machine_learning) — Ejemplos oficiales de QML
- [PennyLane-Braket plugin](https://amazon-braket-pennylane-plugin-python.readthedocs.io/) — Documentación del plugin para usar PennyLane con dispositivos Braket
- [Hybrid Jobs for QML](https://github.com/amazon-braket/amazon-braket-examples/blob/main/examples/hybrid_jobs/1_Quantum_machine_learning_in_Amazon_Braket_Hybrid_Jobs/Quantum_machine_learning_in_Amazon_Braket_Hybrid_Jobs.ipynb) — Ejemplo oficial de hybrid job QML

### Recursos en video
- [Quantum Machine Learning — PennyLane Tutorial Series](https://www.youtube.com/playlist?list=PL-8F_hCufPN2r7dJkSUUbVQQ9CC7AV6rO) — Equipo Xanadu, curso completo de QML (10+ horas), cubre codificación hasta métodos de kernel
- [Variational Quantum Classifiers — Qiskit Summer School](https://www.youtube.com/watch?v=3kcoaanYyZw) — Amira Abbas, 90 min, teoría e implementación de VQC
- [Barren Plateaus in Quantum ML — Cerezo et al.](https://www.youtube.com/watch?v=gNUC2EhC2Xs) — Marco Cerezo, 45 min, explicación rigurosa del problema de mesetas estériles (*barren plateaus*)
- [Quantum Kernels for ML — AWS Quantum Computing Blog](https://www.youtube.com/watch?v=tMv-sA8pIYM) — 30 min, métodos de kernel cuántico en Braket
- [PennyLane + Amazon Braket Integration](https://www.youtube.com/watch?v=1eJmVTlxzB8) — Tutorial de AWS, 20 min, configuración y primer circuito QML
- [Data Encoding in Quantum Computing — Maria Schuld](https://www.youtube.com/watch?v=r-L9DjOMqWA) — Maria Schuld (Xanadu), 50 min, inmersión profunda en estrategias de codificación y sus implicaciones

### Papers y lectura adicional
- [Supervised learning with quantum-enhanced feature spaces (Havlicek et al., 2019)](https://arxiv.org/abs/1804.11326) — Paper fundacional sobre kernels cuánticos
- [Power of data in quantum machine learning (Huang et al., 2021)](https://arxiv.org/abs/2011.01938) — ¿Cuándo ayuda de verdad el ML cuántico? Análisis riguroso
- [Barren plateaus in quantum neural network training landscapes (McClean et al., 2018)](https://arxiv.org/abs/1803.11173) — El paper original de mesetas estériles (*barren plateaus*)
- [Expressibility and Entangling Capability of PQCs (Sim et al., 2019)](https://arxiv.org/abs/1905.10876) — Cuantificación de la expresividad de circuitos
- [Machine learning with quantum computers (Schuld & Petruccione)](https://link.springer.com/book/10.1007/978-3-030-83098-4) — Mejor libro de texto de QML, cubre todos los temas de esta sección
