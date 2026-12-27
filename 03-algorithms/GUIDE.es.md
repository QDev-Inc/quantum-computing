# Algoritmos cuánticos

Tres módulos después, ya sabes armar circuitos, sabes cuánto cuesta el hardware real y puedes leer una
medición. Ahora viene la recompensa: **¿dónde la cuántica realmente supera a lo clásico, y por qué?** La
respuesta, siempre, es la **interferencia**. Un algoritmo cuántico es interferencia coreografiada: tú
arreglas las amplitudes para que las respuestas incorrectas se cancelen y las correctas se sumen, y luego mides lo que
queda. Este módulo recorre esa idea desde su demostración más simple hasta la más práctica, ejecutando
cada algoritmo en vivo en tu navegador.

> **Al terminar podrás** explicar la aceleración cuántica de los algoritmos con oráculo (Deutsch–Jozsa,
> Grover), construir y leer la transformada cuántica de Fourier, entender la estimación de fase y ejecutar
> QAOA para optimización. **Primero necesitas:** `01-foundations` (puertas, entrelazamiento,
> medición) y un poco de álgebra lineal (valores propios, unitarias, productos tensoriales). Todo
> aquí es una simulación autocontenida: no se necesita AWS para la página.

---

## El truco compartido: oráculos y retroceso de fase

```qcard
{"id":"algo-interference-core","prompt":"Dos caminos llevan a una respuesta incorrecta, con amplitudes +1/2 y −1/2. Dos caminos llevan a la respuesta correcta, con amplitudes +1/2 y +1/2. ¿Cuál es la probabilidad de medir cada respuesta?","hint":"¿Qué va primero: elevar al cuadrado las amplitudes o combinar los caminos que terminan en la misma respuesta?","check":{"type":"number","fields":[{"label":"P(respuesta incorrecta)","answer":0,"tolerance":0},{"label":"P(respuesta correcta)","answer":1,"tolerance":0}],"misses":[{"values":[0.5,0.5],"why":"Eso eleva al cuadrado cada camino por separado y suma los resultados, como se combinan las probabilidades clásicas. Las amplitudes que terminan en la misma respuesta se suman primero, con sus signos. Lo que elevas al cuadrado es la suma."},{"values":[0,0.5],"why":"La respuesta incorrecta sí se cancela. Para la correcta, suma 1/2 y 1/2 antes de elevar al cuadrado: la amplitud es 1, así que la probabilidad es 1."}]},"answer":"Las amplitudes de la respuesta incorrecta se cancelan, 1/2 − 1/2 = 0, y las de la correcta se suman, 1/2 + 1/2 = 1, así que cada medición da la respuesta correcta. Esto es la interferencia, y de ella sale cada aceleración de esta lección: arreglas las amplitudes para que las respuestas incorrectas se cancelen y las correctas se sumen, y luego mides lo que queda."}
```

La mayoría de los algoritmos cuánticos consultan una caja negra — un **oráculo** — que codifica el problema como una
puerta reversible $U_f$. El truco que los hace rápidos: prepara una superposición sobre *todas* las entradas
con Hadamards, consulta el oráculo *una sola vez* sobre esa superposición y deja que la respuesta regrese como una
**fase**. Un oráculo de fase invierte el signo de las amplitudes donde $f(x)=1$:

$$
\ket{x} \;\longmapsto\; (-1)^{f(x)}\ket{x}.
$$

Los signos son invisibles para una sola medición — hasta que vuelves a aplicar los Hadamards y los signos
**interfieren**, concentrando la probabilidad en la respuesta. Ese patrón superponer → consultar → interferir
es todo el juego. Empiézalo tú mismo: pon ambos cúbits en la superposición equitativa con la que
abre todo algoritmo con oráculo.

```qcard
{"id":"algo-phase-kickback-pattern","prompt":"Dos cúbits empiezan en la superposición equitativa, así que cada uno de los cuatro estados de la base tiene amplitud 1/2. Consultas una vez un oráculo de fase, para una función con `f(x) = 1` solo en la cadena de bits x = 10. Justo después de la consulta, ¿cuáles son la amplitud de |10⟩ y la probabilidad de medir 10?","check":{"type":"number","fields":[{"label":"Amplitud de |10⟩","answer":-0.5,"tolerance":0.005},{"label":"P(10)","answer":0.25,"tolerance":0.005}],"misses":[{"values":[0.5,0.25],"why":"La probabilidad es correcta. La amplitud sí cambió: el oráculo la multiplica por (−1)^f(x), y f(10) = 1."},{"values":[-0.5,-0.25],"why":"La amplitud es correcta. Una probabilidad es la amplitud al cuadrado, y un cuadrado nunca es negativo."},{"values":[-0.5,0.5],"why":"La amplitud es correcta. La probabilidad es su cuadrado: (−1/2)² = 1/4."},{"values":[-1,1],"why":"El oráculo multiplica por −1 la amplitud que ya estaba ahí. No junta las otras tres en |10⟩."}]},"answer":"Un oráculo de fase mapea |x⟩ a (−1)^f(x)|x⟩, así que |10⟩ pasa de 1/2 a −1/2 y los otros tres estados conservan 1/2. La probabilidad sigue siendo 1/4, porque el cuadrado borra el signo. Por eso los algoritmos con oráculo tienen un tercer paso: superponer sobre todas las entradas, consultar una vez y volver a aplicar los Hadamards para que los signos interfieran."}
```

```qchallenge
{
  "id": "c1hegrk5",
  "prompt": "Pon dos cúbits en una superposición equitativa sobre los cuatro estados de la base (el paso H-en-todos-los-cúbits con el que abre Deutsch–Jozsa).",
  "qubits": 2,
  "target": { "program": "H 0\nH 1" },
  "starter": "H 0",
  "allowedGates": ["H"],
  "hint": "Un Hadamard en cada cúbit crea una superposición equitativa de |00⟩, |01⟩, |10⟩ y |11⟩."
}
```

La misma apertura, escrita por alguien con prisa — y en silencio no hace *nada*. El error
gira en torno al hecho mismo que Deutsch–Jozsa explota más abajo: $H$ es su propia inversa, así que el segundo
$H^{\otimes n}$ deshace el primero a menos que el oráculo intervenga. Encuéntralo y corrígelo:

```qdebug
{
  "id": "algo-debug-hh-1",
  "prompt": "Este circuito debía repartir dos cúbits sobre los cuatro estados de la base, pero cada medición devuelve 00 — como si no se hubiera aplicado ninguna puerta. Corrige el circuito.",
  "qubits": 2,
  "broken": { "program": "H 0\nH 0" },
  "target": { "program": "H 0\nH 1" },
  "allowedGates": ["H"],
  "hint": "Cuenta a qué cúbit toca cada H. Dos Hadamards en el MISMO cúbit se cancelan (H² = I): el segundo deshace el primero, exactamente el truco de interferencia que DJ usa a propósito."
}
```

Corregido. Ahora construye la otra mitad de la historia del oráculo: un estado que realmente *porte* una marca. El
oráculo de fase más pequeño actúa sobre un cúbit e invierte el signo de la rama $\ket{1}$ (eso es $f(x)=x$
escrito como fase pura): estadísticas idénticas 50/50, signo opuesto — y ese signo es todo lo que
los algoritmos de abajo negocian.

```qchallenge
{
  "id": "algo-phase-mark-1",
  "prompt": "Prepara la superposición marcada en fase |−⟩ = (|0⟩ − |1⟩)/√2: pon el cúbit en superposición equitativa y luego invierte el signo de su rama |1⟩.",
  "qubits": 1,
  "target": { "program": "H 0\nZ 0" },
  "starter": "H 0",
  "allowedGates": ["H", "Z"],
  "hint": "H solo da |+⟩ = (|0⟩ + |1⟩)/√2 — aún no hay marca. Z deja |0⟩ intacto y multiplica |1⟩ por −1, así que H y luego Z aterrizan en (|0⟩ − |1⟩)/√2. Las probabilidades de medición no se mueven; solo cambia el signo relativo — que es exactamente por qué los oráculos escriben sus respuestas ahí."
}
```

En hardware el oráculo suele llegar como un oráculo de *bit*, que escribe su respuesta en un cúbit
auxiliar, una **ancilla**: $\ket{x}\ket{y} \mapsto \ket{x}\ket{y \oplus f(x)}$. Pon antes esa ancilla en |−⟩
y el oráculo de bit actúa como el oráculo de fase de arriba: la ancilla vuelve sin cambios y el signo
$(-1)^{f(x)}$ cae sobre $\ket{x}$. Eso es el **retroceso de fase**.

Ahora arma toda la apertura como lo harías en hardware — en Python real de Braket, calificado al
ejecutar tu código en el navegador: el cúbit de consulta en superposición y una ancilla de retroceso de fase
sentada en |−⟩ para que el signo del oráculo tenga dónde aterrizar.

```qchallenge
{
  "id": "algo-oracle-input-py-1",
  "prompt": "Arma el registro de entrada del oráculo en Python real de Braket: pon el cúbit de consulta 0 en superposición equitativa y prepara la ancilla de retroceso de fase, cúbit 1, en |−⟩ = (|0⟩ − |1⟩)/√2. Asigna tu circuito a `circuit`.",
  "qubits": 2,
  "target": { "program": "H 0\nX 1\nH 1" },
  "starter": "from braket.circuits import Circuit\ncircuit = Circuit()",
  "hint": "El cúbit 0 necesita un solo Hadamard. Para la ancilla, lleva |0⟩ a |1⟩ con una X primero; luego un Hadamard convierte |1⟩ en |−⟩ — el signo menos sobre el que el oráculo empuja su respuesta. Si omites la X, la ancilla queda en |+⟩, que no porta ninguna marca.",
  "tier": "py"
}
```

## Deutsch–Jozsa: una consulta basta

La prueba más limpia de que la interferencia compra aceleración. Te entregan $f:\{0,1\}^n\to\{0,1\}$ con la promesa
de que es **constante** (misma salida en todas partes) o **balanceada** (0 en la mitad de las entradas, 1 en
la otra mitad). Clásicamente, podrías necesitar $2^{n-1}+1$ consultas para estar seguro. Cuánticamente:
**exactamente una.**

El motor abre como todo algoritmo con oráculo: Hadamards a lo largo de todo el registro de entrada.
Coloca la apertura de tres cúbits que usará la demo de abajo:

```qchallenge
{
  "id": "algo-dj-register-1",
  "prompt": "Prepara el registro de entrada de Deutsch–Jozsa en tres cúbits: una superposición equitativa sobre los ocho estados de la base, lista para consultar el oráculo una vez.",
  "qubits": 3,
  "target": { "program": "H 0\nH 1\nH 2" },
  "starter": "H 0\nH 1",
  "allowedGates": ["H"],
  "hint": "Un Hadamard por línea: H⊗H⊗H reparte |000⟩ de forma uniforme sobre los ocho estados de la base. El starter se detiene en dos líneas, así que el cúbit 2 nunca sale de |0⟩ y la mitad del espacio de entrada nunca se consulta."
}
```

Aplica $H^{\otimes n}$, el oráculo de fase y luego $H^{\otimes n}$ otra vez. La amplitud que regresa
a $\ket{0\dots0}$ es $\frac{1}{N}\sum_x (-1)^{f(x)}$ — que es $\pm 1$ para una función constante
(todos los términos coinciden) y exactamente $0$ para una balanceada (los términos $+$ y $-$ se cancelan). Así: medir
todo ceros ⇒ constante; medir cualquier otra cosa ⇒ balanceada. Elige un oráculo y observa cómo la interferencia
decide:

```qdj
{"qubits": 3}
```

Antes de confiar en el widget, corre la instancia más pequeña en tu cabeza. En dos cúbits el oráculo
constante $f(x)=0$ es una capa *vacía*, así que todo el algoritmo se reduce a Hadamards seguidos
inmediatamente de Hadamards — y ya sabes qué hace $H$ dos veces:

```qpredict
{
  "id": "algo-dj-constant-1",
  "prompt": "Deutsch–Jozsa en dos cúbits con el oráculo constante f(x) = 0: la capa del oráculo está vacía, dejando H 0, H 1, H 0, H 1. ¿Cuál es el resultado de medición más probable?",
  "program": "H 0\nH 1\nH 0\nH 1",
  "mode": "top-outcome",
  "hint": "H es su propia inversa, así que sin nada entre ellos el segundo par de Hadamards deshace por completo el primero. Toda amplitud interfiere de regreso en |00⟩ — la lectura de todo ceros es el algoritmo anunciando 'constante'."
}
```

(Bernstein–Vazirani es el mismo truco apuntado a una cadena de bits oculta $s$ donde $f(x)=s\cdot x$: una
consulta recupera los $n$ bits de $s$ que un atacante clásico necesitaría $n$ consultas para encontrar.)

En nuestro conjunto de puertas ese oráculo no es nada exótico: $(-1)^{s\cdot x}$ es solo una $Z$ en cada línea donde
$s_i = 1$. El circuito de abajo esconde una cadena de tres bits en sus $Z$ — una consulta, léela:

```qpredict
{
  "id": "algo-bv-readout-1",
  "prompt": "Una instancia de Bernstein–Vazirani: Hadamards en los tres cúbits, un oráculo de fase construido con puertas Z y luego Hadamards otra vez. ¿Cuál es el resultado de medición más probable? (Deletrea la cadena oculta s.)",
  "program": "H 0\nH 1\nH 2\nZ 0\nZ 2\nH 0\nH 1\nH 2",
  "mode": "top-outcome",
  "hint": "Trabaja línea por línea. Un cúbit con una Z entre sus Hadamards siente HZH = X y se voltea a |1⟩; un cúbit sin ella siente HH = I y regresa a |0⟩. Las Z están en los cúbits 0 y 2, así que el registro lee directamente la cadena oculta — los n bits de una sola consulta."
}
```

## Búsqueda de Grover: amplificación de amplitud

Deutsch–Jozsa termina de un solo golpe. La búsqueda de Grover muestra qué pasa cuando hay que *repetir*
la interferencia. Dado un oráculo que marca un elemento de $N=2^n$, la búsqueda clásica necesita
$O(N)$ comprobaciones; Grover necesita $O(\sqrt N)$ — una aceleración cuadrática que subyace a incontables otros
algoritmos.

Cada **iteración de Grover** son dos reflexiones: el oráculo invierte el signo del estado marcado y luego
el operador de **difusión** refleja cada amplitud respecto de su media. Geométricamente es una pequeña
rotación de todo el estado hacia el elemento marcado — así la amplitud marcada sube, paso a paso.
Recórrelo: la barra marcada crece, la probabilidad de éxito alcanza un máximo cerca de $\frac{\pi}{4}\sqrt N$
iteraciones y — crucialmente — si sigues, **sobre-rota** y cae de nuevo. Saber cuándo
detenerse es parte del algoritmo.

```qcard
{"id":"algo-grover-rotation","prompt":"Una búsqueda de Grover entre 64 elementos, con uno marcado, alcanza su máximo tras 6 iteraciones. En un simulador perfecto ejecutas 12. ¿Qué pasa con la probabilidad de medir el elemento marcado?","check":{"type":"choice","options":[{"text":"Cae casi a 0, porque el estado ha rotado más allá del elemento marcado.","correct":true},{"text":"Se queda cerca de 1, porque el estado ya llegó al elemento marcado y ahí se detiene.","why":"Nada detiene la rotación. Cada iteración gira el estado el mismo ángulo, haya llegado o no."},{"text":"Se acerca aún más a 1, porque cada iteración añade amplitud al elemento marcado.","why":"Eso vale solo hasta el máximo. Después, la misma rotación le quita amplitud al elemento marcado."},{"text":"Cae a cerca de 1/2, porque las iteraciones de más deshacen la mitad del trabajo.","why":"El estado sí rota más allá del máximo, pero 6 iteraciones de más son cerca de un cuarto de vuelta. Eso baja la probabilidad casi por completo."}]},"answer":"Una iteración son dos reflexiones, y juntas rotan el estado un ángulo fijo hacia el elemento marcado. Aquí 6 iteraciones hacen cerca de un cuarto de vuelta, que cae casi exactamente sobre él. Las 6 siguientes hacen otro cuarto de vuelta, y la probabilidad baja de 0.001. El máximo llega cerca de (π/4)√N iteraciones, así que saber cuándo detenerse es parte del algoritmo."}
```

Un matiz antes de manejarlo: el instante después de que el oráculo dispara, una medición en la base
computacional no muestra *nada* — cada probabilidad es exactamente la de antes; solo se movió un signo. La
marca es físicamente real de todos modos. Convéncete en la versión de un cúbit, donde el
volteo del oráculo convierte $\ket{+}$ en $\ket{-}$:

```qexpect
{
  "id": "algo-expect-mark-x-1",
  "prompt": "El circuito H 0, Z 0 prepara el estado marcado en fase |−⟩ = (|0⟩ − |1⟩)/√2, que una medición en la base computacional no puede distinguir de |+⟩. ¿Cuál es el valor esperado ⟨X⟩ para este estado?",
  "program": "H 0\nZ 0",
  "observable": "X 0",
  "hint": "En la base Z, |+⟩ y |−⟩ leen ambos 50/50 — la marca es invisible ahí. Pero |−⟩ es un estado propio de X con valor propio −1 (X|−⟩ = −|−⟩), así que ⟨X⟩ = −1 exactamente. Una marca de fase solo se vuelve visible con una medición de tipo interferencia (base X) — que es precisamente el trabajo del paso de difusión."
}
```

```qgrover
{"qubits": 3, "marked": 5}
```

El oráculo dentro de ese widget tiene un solo trabajo: invertir el signo de un único estado de la base y no tocar nada
más. En dos cúbits eso es una $Z$ controlada — y sin un CZ nativo construyes uno envolviendo
el target de un CNOT entre Hadamards. El intento de abajo perdió la mitad del sándwich: el CNOT reordena
estados de la base, la superposición uniforme se encoge de hombros y la marca nunca aterriza. Repáralo:

```qdebug
{
  "id": "algo-debug-oracle-cz-1",
  "prompt": "Este circuito debía preparar el estado que el oráculo de Grover entrega al paso de difusión: la superposición uniforme de dos cúbits con el signo de |11⟩ invertido, (|00⟩ + |01⟩ + |10⟩ − |11⟩)/2. En cambio produce la superposición uniforme simple — sin marca en ninguna parte. Corrige el circuito.",
  "qubits": 2,
  "broken": { "program": "H 0\nH 1\nCNOT 0 1" },
  "target": { "program": "H 0\nCNOT 0 1\nH 1" },
  "allowedGates": ["H", "CNOT"],
  "hint": "Un CNOT desnudo solo permuta estados de la base, y la superposición uniforme no cambia con ninguna permutación — por eso la marca nunca aterriza. Envuelve el target del CNOT entre Hadamards para convertir su volteo de bit en un volteo de signo (eso construye una Z controlada). Luego simplifica: el primer H del sándwich cancela el H de preparación en esa línea (H·H = I), dejando H 0, CNOT 0 1, H 1."
}
```

Ahora encadena toda la iteración: preparación, el oráculo (reparado) y luego la difusión — el mismo truco del
sándwich envuelto en $X$s y $H$s para que invierta el signo de $\ket{00}$ en su lugar. Con $N=4$, una iteración de
Grover no es aproximadamente correcta: es *exacta*. Anuncia el resultado antes de ejecutarlo:

```qpredict
{
  "id": "algo-grover-one-iter-1",
  "prompt": "Una iteración completa de Grover en dos cúbits con |11⟩ marcado: preparación (H en ambos), el oráculo de fase (CZ como sándwich H–CNOT–H) y luego el operador de difusión. ¿Cuál es el resultado de medición más probable?",
  "program": "H 0\nH 1\nH 1\nCNOT 0 1\nH 1\nH 0\nH 1\nX 0\nX 1\nH 1\nCNOT 0 1\nH 1\nX 0\nX 1\nH 0\nH 1",
  "mode": "top-outcome",
  "hint": "Sigue las amplitudes: después del oráculo, |11⟩ queda en −1/2 y los otros tres en +1/2, así que la media es +1/4. La difusión refleja cada amplitud respecto de esa media, enviando los tres estados no marcados a 0 y el marcado a magnitud 1. Con N = 4, una sola iteración alcanza el estado marcado con probabilidad 1 — el único caso en el que Grover es exacto, no solo amplificado."
}
```

## La transformada cuántica de Fourier: la interferencia lee periodicidad

La QFT es la transformada discreta de Fourier cuántica, y es cómo las computadoras cuánticas *ven estructura*
en un estado. Mapea un estado de la base a un reparto uniforme de fases,

$$
\text{QFT}\ket{j} = \frac{1}{\sqrt{N}} \sum_{k=0}^{N-1} e^{2\pi i jk/N}\ket{k},
$$

construida con Hadamards y rotaciones de fase controladas en solo $O(n^2)$ puertas — exponencialmente menos
que el FFT clásico de $O(n\,2^n)$ sobre el vector de amplitudes. Su superpoder es leer
**periodicidad**: aliméntala con un estado que se repite con periodo $r$ y la interferencia constructiva
produce picos agudos en múltiplos de $N/r$. El periodo sale solo. Observa un peine periódico
convertirse en un peine de frecuencias:

```qft
{"qubits": 4, "input": "period:2"}
```

## Estimación de fase cuántica: leer una fase propia

QPE es la QFT apuntada a otra pregunta: dada una unitaria $U$ con vector propio $\ket{u}$ y
$U\ket{u}=e^{2\pi i\phi}\ket{u}$, estima la fase $\phi$. Pones $n$ cúbits ancilla en
superposición, aplicas $U^{2^k}$ controladas para que cada ancilla recoja una potencia distinta de la fase
y luego ejecutas la **QFT inversa** para interferir esas fases en una lectura binaria de $\phi$.

La comprobación clásica: estima la fase de una puerta $T$ (que añade una fase de $e^{i\pi/4}$, es decir
$\phi=1/8$) y las ancillas leen $0.001_2 = 1/8$. QPE es el motor del algoritmo de factorización de Shor
(encontrar el periodo de la exponenciación modular) y de la química cuántica (medir valores propios de
energía molecular) — exactamente hacia donde se dirige `05-quantum-chemistry`.

## Algoritmos variacionales y QAOA

Todo lo anterior asume circuitos profundos y exactos. En el hardware ruidoso de hoy (recuerda `02-hardware`),
el caballo de batalla práctico es **variacional**: un circuito parametrizado superficial cuyos botones un
optimizador *clásico* ajusta para minimizar un costo. Lo cuántico propone; lo clásico dispone; se repite.

**QAOA** (Quantum Approximate Optimization Algorithm) es el enfoque variacional a la optimización
combinatoria como **MaxCut** (partir los vértices de un grafo en dos conjuntos para cortar el mayor número de aristas). Una
capa alterna una unitaria de **costo** $e^{-i\gamma C}$ — que imprime el problema como fases — con un
**mezclador** $e^{-i\beta\sum_q X_q}$ — que reparte amplitud para que las buenas asignaciones puedan crecer. Los dos
ángulos $(\gamma,\beta)$ son lo que el optimizador clásico busca. Muévelos tú mismo sobre un
triángulo y observa cómo el corte esperado se desplaza por el paisaje hacia el óptimo:

```qcard
{"id":"algo-qaoa-angles","prompt":"Una capa de QAOA para MaxCut en un triángulo (3 vértices, 3 aristas) empieza en la superposición equitativa sobre las 8 asignaciones. Los ángulos son γ = 0.8 y β = 0, así que el mezclador no hace nada. ¿Cuál es el corte esperado, en aristas?","hint":"¿Qué puede cambiar por sí sola la unitaria de costo: las probabilidades o solo las fases?","check":{"type":"number","fields":[{"label":"Corte esperado","answer":1.5,"tolerance":0.005}],"misses":[{"values":[2],"why":"Ese es el mejor corte de un triángulo. Sin mezclador, las dos asignaciones que no cortan nada son tan probables como las otras seis."},{"values":[3],"why":"Ese es el número de aristas. Ninguna asignación de un triángulo corta las tres, porque dos de los tres vértices siempre quedan del mismo lado."},{"values":[0],"why":"Con β = 0 el estado sigue repartido sobre las 8 asignaciones, y seis de ellas cortan algo."}]},"answer":"La unitaria de costo e^(−iγC) escribe el problema en las fases y deja las 8 asignaciones igual de probables. Seis de ellas cortan 2 aristas y dos no cortan ninguna, así que el corte esperado es 12/8 = 1.5, lo mismo que adivinar. El mezclador e^(−iβΣX) es lo que convierte esas fases en probabilidades más altas para los buenos cortes, y un optimizador clásico busca los ángulos (γ, β) que mejor lo logran."}
```

```qoptim
{"edges": [[0, 1], [1, 2], [2, 0]]}
```

Todo lo que ese bucle exterior "ve" viene de mediciones del observable de costo. Para una arista
$(i,j)$ el término es $\langle Z_i Z_j\rangle$: $+1$ cuando los extremos coinciden (arista no cortada), $-1$
cuando discrepan (arista cortada). Toma un estado que anticorrelaciona dos vértices a la perfección y lee
su término de arista:

```qexpect
{
  "id": "algo-expect-cut-zz-1",
  "prompt": "El circuito H 0, CNOT 0 1, X 1 prepara (|01⟩ + |10⟩)/√2 — dos vértices forzados a particiones opuestas en cada disparo. ¿Cuál es el valor esperado ⟨Z₀Z₁⟩?",
  "program": "H 0\nCNOT 0 1\nX 1",
  "observable": "Z 0 Z 1",
  "hint": "El estado solo tiene soporte en |01⟩ y |10⟩, y en ambos los cúbits discrepan, así que cada disparo devuelve el valor propio de Z₀Z₁ igual a −1 y la esperanza es exactamente −1. En términos de MaxCut, ⟨ZᵢZⱼ⟩ = −1 significa que la arista está cortada — el observable de costo de QAOA es una suma de precisamente estos términos de arista."
}
```

Optimizadores habituales para ese bucle exterior: **COBYLA** y **Nelder–Mead** (sin gradiente, robustos al
ruido), **SPSA** (dos evaluaciones por paso) y **Adam** (basado en gradiente vía la regla de
desplazamiento de parámetros, que se enseña en [Aprendizaje automático cuántico](../04-quantum-ml/GUIDE.es.md)).

## Estimación de amplitud, y un control

La **estimación de amplitud** generaliza Grover: en lugar de encontrar un elemento marcado, *estima la
probabilidad* de un resultado "bueno", convirtiendo la aceleración cuadrática de Grover en una aceleración cuadrática sobre
Monte Carlo clásico ($O(1/\epsilon)$ consultas frente a $O(1/\epsilon^2)$ muestras para precisión
$\epsilon$). Es la base de enfoques cuánticos a la valuación de opciones y el análisis de riesgo.

```quiz
{
  "questions": [
    {
      "id": "algo-dj-one-query",
      "q": "En Deutsch–Jozsa con 3 cúbits, alguien te entrega una función que rompe la promesa: `f(x) = 1` en 2 de las 8 entradas y 0 en las otras 6. Ejecutas el algoritmo, con su única consulta. ¿Cuál es la probabilidad de medir 000?",
      "hint": "La amplitud de 000 es un promedio de ocho signos. Cuenta cuántos son + y cuántos son −.",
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
            "why": "Esa es la amplitud, (6 − 2)/8. La probabilidad es su cuadrado."
          },
          {
            "values": [
              0
            ],
            "why": "La amplitud se cancela por completo solo cuando la mitad de los signos son −. Aquí seis + se encuentran con dos −, y algo queda."
          },
          {
            "values": [
              0.75
            ],
            "why": "Esa es la proporción de entradas donde f(x) = 0. El algoritmo promedia los signos +1 y −1, y la medición eleva el resultado al cuadrado."
          },
          {
            "values": [
              1
            ],
            "why": "Eso es lo que da una función constante, cuando los ocho signos coinciden. Aquí dos de ellos discrepan."
          }
        ]
      },
      "a": "La única consulta actúa sobre las 8 entradas a la vez, y los Hadamards finales juntan sus signos: la amplitud de 000 es (1/8) Σ (−1)^f(x) = (6 − 2)/8 = 1/2, así que la probabilidad es 1/4. Una función constante hace que esa amplitud sea ±1 y una balanceada la hace exactamente 0. La promesa deja solo esos dos casos, así que una consulta resuelve lo que a un algoritmo clásico puede costarle 2^(n−1) + 1 consultas.",
      "review": "03-algorithms#deutschjozsa-una-consulta-basta"
    },
    {
      "id": "algo-grover-geometry",
      "q": "Una búsqueda de Grover tiene 16 elementos, uno de ellos marcado, y todas las amplitudes empiezan en 1/4. Ejecutas una iteración completa: el oráculo y luego la reflexión de cada amplitud respecto de la media. ¿Cuál es la probabilidad de medir el elemento marcado?",
      "hint": "La media se toma después de que el oráculo cambió una de las 16 amplitudes. Reflejar una amplitud a respecto de una media m da 2m − a.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "P(elemento marcado)",
            "answer": 0.473,
            "tolerance": 0.005
          }
        ],
        "misses": [
          {
            "values": [
              0.0625
            ],
            "why": "Esa es la probabilidad antes de la reflexión. El oráculo solo cambia un signo, y la reflexión convierte ese signo en una amplitud mayor."
          },
          {
            "values": [
              0.6875
            ],
            "why": "Esa es la amplitud, 11/16. La probabilidad es su cuadrado."
          },
          {
            "values": [
              0.5625
            ],
            "why": "Eso usa una media de 1/4, la de antes del oráculo. Después del oráculo una amplitud es −1/4, así que la media es 7/32."
          }
        ]
      },
      "a": "Después del oráculo la media es (15 − 1)/64 = 7/32. Reflejar −1/4 respecto de ella da 7/16 + 1/4 = 11/16, y (11/16)² ≈ 0.473, cuando antes era 1/16. Geométricamente, el oráculo refleja el estado respecto de los elementos no marcados y la difusión lo refleja respecto de la superposición uniforme. Dos reflexiones forman una rotación, siempre del mismo ángulo.",
      "review": "03-algorithms#bsqueda-de-grover-amplificacin-de-amplitud"
    },
    {
      "id": "algo-qft-period",
      "q": "Un registro de 7 cúbits guarda un estado que se repite con un periodo r desconocido. Después de la QFT, las mediciones dan solo los valores 0, 16, 32 y así hasta 112, todos con la misma frecuencia. ¿Cuánto vale r?",
      "hint": "El espaciado de los picos depende de r y del tamaño del registro. ¿Cuántos estados de la base tienen 7 cúbits?",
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
            "why": "Ese es el espaciado de los picos, N/r. El periodo es N dividido entre ese espaciado, con N = 2⁷ = 128."
          },
          {
            "values": [
              7
            ],
            "why": "Ese es el número de picos por encima de 0, y también el número de cúbits. El pico en 0 también cuenta, y en total hay r picos."
          }
        ]
      },
      "a": "La QFT de un estado con periodo r interfiere constructivamente solo en los múltiplos de N/r y se cancela en el resto. Aquí N = 2⁷ = 128 y los picos están a 16 de distancia, así que r = 128/16 = 8. Leer un periodo a partir del espaciado de los picos es el paso central del algoritmo de Shor.",
      "review": "03-algorithms#la-transformada-cuntica-de-fourier-la-interferencia-lee-periodicidad"
    },
    {
      "id": "algo-qaoa-gamma-beta",
      "q": "Ejecutas una capa de QAOA para MaxCut, con el ángulo γ en la unitaria de costo y el ángulo β en el mezclador. ¿Cuáles de estas afirmaciones son verdaderas? Selecciona todas.",
      "hint": "Mira los dos exponentes. ¿Cuál contiene el grafo?",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Añadir una arista al grafo cambia la unitaria de costo y deja el mezclador como estaba.",
            "correct": true
          },
          {
            "text": "Con γ = 0, el estado final no lleva información sobre el grafo.",
            "correct": true
          },
          {
            "text": "Un optimizador clásico elige los siguientes ángulos a partir del corte esperado medido hasta ahora.",
            "correct": true
          },
          {
            "text": "Cuanto mayor es γ, mayor es el corte esperado, hasta llegar al mejor corte del grafo.",
            "why": "El corte esperado sube y baja al crecer γ, porque las fases dan la vuelta. Por eso hay que buscar los ángulos."
          },
          {
            "text": "β fija cuánto pesa cada arista del grafo en el costo.",
            "why": "Ese es el trabajo de γ, que escala la unitaria de costo. β escala el mezclador, la misma rotación en cada cúbit."
          },
          {
            "text": "Un grafo con diez aristas necesita diez valores de γ en la capa, uno por arista.",
            "why": "Una capa tiene un γ y un β, sin importar cuántas aristas haya. Lo que añade ángulos es añadir capas."
          }
        ]
      },
      "a": "γ escala la unitaria de costo e^(−iγC), la única parte construida a partir del grafo, que escribe el problema como fases. β escala el mezclador e^(−iβΣX), la misma rotación en cada cúbit, que mueve amplitud entre asignaciones. Un optimizador clásico busca el par (γ, β) con el mayor corte esperado.",
      "review": "03-algorithms#algoritmos-variacionales-y-qaoa"
    }
  ]
}
```

---

## Práctica mixta

Hasta ahora cada ejercicio estaba bajo el título que nombraba su herramienta. Estos cuatro no. La mayoría necesita una idea de esta sección y otra de una sección anterior, y el primer trabajo es decidir cuáles. Elige o escribe tu respuesta. El sitio la corrige, te dice por qué y trae la pregunta de vuelta al repaso, antes si fallaste.

```quiz
{
  "questions": [
    {
      "id": "mix-algo-which-algorithm",
      "q": "¿Cuáles de estos problemas están emparejados con el algoritmo correcto? Selecciona todos.",
      "hint": "No empieces por los algoritmos. Empieza por lo que te da cada problema: ninguna estructura, un patrón que se repite, una promesa sobre toda la función, un número por estimar.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Encontrar la única clave válida entre un millón, con solo una comprobación de sí o no para cada una: Grover.",
            "correct": true
          },
          {
            "text": "Encontrar el periodo de una función que se repite: la transformada cuántica de Fourier.",
            "correct": true
          },
          {
            "text": "Decidir si una función, con la promesa de ser constante o balanceada, es constante: Deutsch–Jozsa.",
            "correct": true
          },
          {
            "text": "Leer la fase propia de una unitaria como número binario: Grover.",
            "why": "Eso es la estimación de fase, que termina en una QFT inversa. Grover necesita un oráculo que marque elementos, y aquí no hay nada que marcar."
          },
          {
            "text": "Estimar la probabilidad de un resultado bueno con error menor que 0.001: Deutsch–Jozsa.",
            "why": "Eso es la estimación de amplitud, que se construye sobre Grover. Deutsch–Jozsa responde una sola pregunta de sí o no, para funciones que cumplen su promesa."
          },
          {
            "text": "Partir un grafo para cortar muchas aristas, en un dispositivo ruidoso: la estimación de fase cuántica.",
            "why": "La estimación de fase necesita un circuito profundo y exacto. QAOA está hecho para esto: un circuito superficial cuyos ángulos ajusta un optimizador clásico."
          }
        ]
      },
      "a": "Si no hay estructura y solo tienes una comprobación, usa amplificación de amplitud, con una aceleración cuadrática. Si hay un patrón que se repite, usa la QFT, porque la interferencia lee periodicidad. Si hay una promesa sobre toda la función, Deutsch–Jozsa lo resuelve con una consulta. Una fase propia pide estimación de fase; una probabilidad, estimación de amplitud; y un problema de optimización en un dispositivo ruidoso, QAOA.",
      "review": "03-algorithms#bsqueda-de-grover-amplificacin-de-amplitud"
    },
    {
      "id": "mix-algo-grover-fewer-iterations",
      "q": "Una búsqueda de Grover entre 64 elementos encuentra el elemento marcado con estas probabilidades ideales: 0.34 tras 2 iteraciones, 0.59 tras 3, 0.82 tras 4, 0.96 tras 5 y 1.00 tras 6. En tu QPU, el ruido multiplica la probabilidad por 0.8 por cada iteración que ejecutas. ¿Cuál de estos cinco números de iteraciones da la mejor probabilidad?",
      "hint": "Cada iteración compra amplitud en el elemento marcado y cuesta un factor de 0.8. Calcula el producto en cada caso.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Iteraciones",
            "answer": 4,
            "tolerance": 0
          }
        ],
        "misses": [
          {
            "values": [
              6
            ],
            "why": "Ese es el mejor en un simulador perfecto. Aquí seis factores de 0.8 dejan 1.00 × 0.26 = 0.26."
          },
          {
            "values": [
              5
            ],
            "why": "Cerca: 0.96 × 0.8⁵ ≈ 0.31. La quinta iteración gana menos amplitud de la que quita el ruido."
          },
          {
            "values": [
              2
            ],
            "why": "Eso mantiene el ruido al mínimo, pero el elemento marcado aún tiene poca amplitud: 0.34 × 0.8² ≈ 0.22."
          }
        ]
      },
      "a": "Multiplica cada probabilidad ideal por 0.8 una vez por iteración: 0.22, 0.30, 0.34, 0.31 y 0.26. Lo mejor son 4 iteraciones, dos menos que el máximo ideal. Cada iteración añade profundidad, porque el oráculo y la difusión se compilan en muchas puertas de dos cúbits, más SWAP en un dispositivo con conectividad limitada. A partir de cierto punto, una iteración más pierde por el ruido más de lo que gana.",
      "review": "02-hardware#ruido-la-realidad-definitoria-de-nisq"
    },
    {
      "id": "mix-algo-phase-needs-interference",
      "q": "En un cúbit, el oráculo de fase de `f(x) = x` es una puerta Z. El circuito A es H, Z y luego una medición. El circuito B es H, Z, H y luego una medición. ¿Cuál es la probabilidad de leer 1 en cada uno?",
      "hint": "Una medición ve el tamaño de cada amplitud, y Z solo cambia un signo. ¿Qué circuito deja que las dos ramas se encuentren de nuevo?",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "P(1) en el circuito A",
            "answer": 0.5,
            "tolerance": 0.005
          },
          {
            "label": "P(1) en el circuito B",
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
            "why": "El circuito A es correcto. En el circuito B el último H hace que las dos ramas interfieran, y convierte |−⟩ exactamente en |1⟩."
          },
          {
            "values": [
              0.5,
              0
            ],
            "why": "El circuito A es correcto. Leer siempre 0 es lo que da H, H sin oráculo en medio. El signo de la Z manda el resultado a 1."
          },
          {
            "values": [
              1,
              1
            ],
            "why": "El circuito B es correcto. En el circuito A el signo está ahí, pero ambas amplitudes siguen teniendo tamaño 1/√2, así que la lectura es 50/50."
          }
        ]
      },
      "a": "Después de H y Z el estado es |−⟩ = (|0⟩ − |1⟩)/√2. Sus dos amplitudes tienen el mismo tamaño, así que el circuito A lee 1 la mitad de las veces y el signo no se ve. El último H convierte |−⟩ en |1⟩, así que el circuito B lee 1 siempre. Cada algoritmo de esta sección tiene un paso así: los Hadamards finales en Deutsch–Jozsa, la difusión en Grover y la QFT inversa en la estimación de fase.",
      "review": "01-foundations#las-puertas-con-nombre-y-lo-que-hace-la-fase"
    },
    {
      "id": "mix-algo-maxcut-qaoa-or-grover",
      "q": "Tienes un problema MaxCut de 12 nodos y una QPU con error notable en las puertas de dos cúbits. ¿Qué ejecutas y por qué?",
      "hint": "Estima cuántas iteraciones de Grover necesitan 12 cúbits y qué tan profunda es cada una. Cada corte tiene una imagen especular con el mismo valor, así que al menos dos cadenas de bits son óptimas.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "QAOA, porque tú eliges el número de capas y puedes mantener corto el circuito.",
            "correct": true
          },
          {
            "text": "QAOA, porque una sola capa ya pone toda la probabilidad en el mejor corte.",
            "why": "QAOA es aproximado. Una capa sube la probabilidad de los buenos cortes, y más capas pueden subirla más, pero no aísla el mejor."
          },
          {
            "text": "Grover, porque su aceleración cuadrática le permite terminar antes de que el ruido se acumule.",
            "why": "Aun con la aceleración, 4,096 cadenas de bits exigen decenas de iteraciones, cada una con un oráculo profundo. El ruido gana mucho antes del final."
          },
          {
            "text": "Grover, porque 12 cúbits son tan pocos que le bastan dos o tres iteraciones.",
            "why": "Las iteraciones crecen con √N, y aquí N = 2¹² = 4,096. Con dos cadenas óptimas hacen falta unas 35."
          }
        ]
      },
      "a": "La profundidad de QAOA la fija el número de capas que eliges, así que puede mantenerse dentro de lo que el dispositivo puede ejecutar, y el optimizador clásico absorbe parte del ruido. Grover sobre 4,096 cadenas de bits necesita decenas de iteraciones de un oráculo profundo, unas 35 cuando el mejor corte y su imagen especular son las únicas dos óptimas. Un dispositivo ruidoso no sobrevive a tanta profundidad.",
      "review": "03-algorithms#algoritmos-variacionales-y-qaoa"
    }
  ]
}
```

---

## Ejercicios prácticos

1. **`notebooks/01-deutsch-jozsa.ipynb`** — Implementa el algoritmo Deutsch-Jozsa para n=3 cúbits. Construye oráculos constantes y balanceados. Verifica la determinación con una sola consulta. Compara con la complejidad de consulta clásica.

2. **`notebooks/02-grovers-search.ipynb`** — Implementa el algoritmo de Grover para n=3 (espacio de búsqueda de 8). Construye oráculos personalizados. Grafica la probabilidad de éxito frente al número de iteraciones. Observa el número óptimo de iteraciones.

3. **`notebooks/03-qft.ipynb`** — Construye el circuito de la QFT desde cero (Hadamards + rotaciones controladas + swaps). Verifica que transforma correctamente los estados de la base computacional. Compara la salida con el FFT de numpy.

4. **`notebooks/04-qpe.ipynb`** — Implementa QPE para estimar la fase de una puerta T (debe dar phi = 1/8). Explora la precisión frente al número de cúbits ancilla. Conecta con la estimación de valores propios.

5. **`notebooks/05-qaoa-maxcut.ipynb`** — Define un problema MaxCut en un grafo pequeño. Construye el circuito QAOA (p=1 y p=2). Busca gamma y beta en una malla con NumPy (los envoltorios de COBYLA están en `scripts/variational_utils.py`). Visualiza el paisaje de energía.

6. **`notebooks/06-amplitude-estimation.ipynb`** — Implementa estimación de amplitud básica. Compara la tasa de convergencia con Monte Carlo clásico. Aplícala a un ejemplo toy de valuación financiera.

**Scripts:**
- `scripts/oracles.py` — Funciones reutilizables para construir circuitos de oráculo (constante, balanceado, de marcado)
- `scripts/variational_utils.py` — Envoltorios de optimizadores clásicos (COBYLA, SPSA) con historial por iteración y callbacks

## A dónde va esto después

Ya tienes el kit algorítmico: oráculos y amplificación de amplitud, la transformada de Fourier
y la estimación de fase, y el bucle variacional. Los dos módulos siguientes lo especializan. **`04-quantum-ml`**
convierte circuitos variacionales en modelos de aprendizaje automático — codificaciones, kernels cuánticos y
clasificadores variacionales — y **`05-quantum-chemistry`** apunta la estimación de fase y el método
variacional a moléculas, calculando energías del estado base con VQE.

---

## Referencias

### Documentación de AWS
- [Amazon Braket algorithm examples](https://github.com/amazon-braket/amazon-braket-examples/tree/main/examples/quantum_algorithms) — Ejemplos oficiales en notebooks para Grover, QFT, QPE
- [Running circuits with OpenQASM 3.0](https://docs.aws.amazon.com/braket/latest/developerguide/braket-openqasm.html) — Formato alternativo de especificación de circuitos
- [Hybrid quantum algorithms on Braket](https://docs.aws.amazon.com/braket/latest/developerguide/braket-jobs.html) — Ejecutar QAOA/VQE como trabajos híbridos

### Recursos en video
- [Quantum Algorithms — IBM Qiskit Summer School 2020](https://www.youtube.com/watch?v=VPfQMh4uxEM) — Abe Asfaw, 90 min, cubre Deutsch-Jozsa hasta Grover con demostraciones
- [Grover's Algorithm Visualized](https://www.youtube.com/watch?v=ePr2MgQkqL0) — Visualización al estilo 3Blue1Brown, 20 min, intuición geométrica de la amplificación de amplitud
- [Quantum Fourier Transform — Qiskit](https://www.youtube.com/watch?v=lOKq3rTrTjM) — Julien Gacon, 30 min, construcción paso a paso de la QFT
- [QAOA Explained — Musty Thoughts](https://www.youtube.com/watch?v=AOKM9BkweVU) — Michal Stechly, 25 min, explicación intuitiva de QAOA con MaxCut
- [Variational Quantum Algorithms — AWS re:Invent 2022](https://www.youtube.com/watch?v=3KVqpRQjr5o) — Equipo de AWS Braket, 45 min, VQE y QAOA en Braket con código
- [Quantum Phase Estimation — Minutephysics](https://www.youtube.com/watch?v=5kcoaanYyZw) — 12 min, recorrido visual claro del circuito de QPE

### Artículos y lectura adicional
- [A fast quantum mechanical algorithm for database search (Grover, 1996)](https://arxiv.org/abs/quant-ph/9605043) — El artículo original de Grover
- [Quantum Approximate Optimization Algorithm (Farhi et al., 2014)](https://arxiv.org/abs/1411.4028) — Artículo original de QAOA
- [Quantum Computation by Adiabatic Evolution (Farhi et al., 2000)](https://arxiv.org/abs/quant-ph/0001106) — Fundamento teórico que conecta con QAOA
- [Variational Quantum Eigensolver review (Tilly et al., 2022)](https://arxiv.org/abs/2111.05176) — Revisión exhaustiva de enfoques variacionales
