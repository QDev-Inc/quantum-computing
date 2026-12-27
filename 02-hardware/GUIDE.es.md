# Hardware cuántico en Amazon Braket

En los dos módulos anteriores construiste circuitos impecables en un simulador ideal: compuertas
perfectas, mediciones perfectas, paciencia infinita y sin factura. Las computadoras cuánticas reales
no son nada de eso. Son **ruidosas**, **escasamente interconectadas**, **lentas** y **medidas por
consumo**. Este módulo trata de enfrentar esa realidad: qué son realmente las máquinas de hoy, cómo
sus imperfecciones afectan tus circuitos y cómo elegir (y pagar) la adecuada.

Todo aquí se ejecuta en vivo en tu navegador: el ruido, el enrutamiento y el costo se simulan o
calculan de forma local. Nada envía una tarea ni gasta un centavo.

> **Al terminar podrás** distinguir máquinas de iones atrapados, superconductoras y de átomos
> neutros, leer la conectividad y la fidelidad de un dispositivo, razonar sobre el ruido, subir la
> escalera de simuladores y estimar el costo antes de tocar un QPU. **Necesitas primero:**
> `01-foundations` (circuitos, compuertas, medición). Para ejecutar los notebooks en hardware real
> también necesitarás credenciales de AWS (`make setup`) — pero esta página no las requiere.

Por ahora la plataforma no ofrece ejecuciones en hardware. Todo lo de esta página — el
descubrimiento de dispositivos, el modelo de ruido, la escalera de costos, el estimador — se
ejecuta gratis en tu navegador contra el simulador. Para ejecutar hoy en un QPU real necesitas tu
propia cuenta de AWS, y Braket le cobra directamente a esa cuenta: calcula el costo primero y
luego decide.

---

## Por qué no existe una sola "mejor" computadora cuántica

Si un enfoque de hardware fuera estrictamente superior, solo existiría uno. En cambio, cada
implementación física intercambia una virtud por otra, y Amazon Braket te ofrece varias de ellas
detrás de una sola API para que elijas por problema. Los ejes que realmente deciden el destino de un
circuito:

- **Conectividad** — qué cúbits pueden interactuar de forma directa. Todo-a-todo significa que
  cualquier par se entrelaza directamente; una red 2D significa que los cúbits distantes deben
  acercarse primero.
- **Fidelidad de compuerta** — con cuánta precisión se ejecuta cada compuerta. Los errores se
  acumulan, así que un circuito largo en una máquina con 98 % por compuerta puede ser mayormente
  ruido al final.
- **Tiempo de coherencia** — cuánto tiempo un cúbit mantiene su estado antes de decaer. Todo tu
  circuito debe terminar bien dentro de ese tiempo.
- **Velocidad de reloj** — qué tan rápido corren las compuertas (nanosegundos vs microsegundos).
- **Cantidad de cúbits** — qué tan grande puede ser el problema que siquiera puedes expresar.

Ten presentes estos cinco. Cada dispositivo de abajo es solo un punto distinto en este espacio de
compromisos — y las siguientes dos secciones muestran los dos intercambios que más duelen.

## Ruido — la realidad definitoria de NISQ

Vivimos en la era **NISQ**: Noisy Intermediate-Scale Quantum (cuántica de escala intermedia y
ruidosa). "Ruidosa" es la palabra operativa. Las compuertas reales se equivocan un poco, los cúbits
filtran lentamente su estado al entorno (**decoherencia**), y la medición misma puede leer mal. El
resultado: los picos de probabilidad limpios que tu circuito *debería* producir se difuminan hacia
ruido aleatorio, más aún cuanto más profundo es el circuito.

Dos modelos canónicos de error capturan la mayor parte. El ruido **despolarizante** empuja un cúbit
hacia el estado maximamente mixto — una moneda que olvida hacia dónde se inclinaba. El **amortiguamiento
de amplitud** modela la pérdida de energía — un $\ket{1}$ excitado que se relaja hacia $\ket{0}$,
como decae un cúbit real. La **fidelidad** mide qué tan cerca se mantiene el resultado ruidoso del
ideal.

Míralo ocurrir. Abajo está el par de Bell que construiste en fundamentos. Con tasa de error 0, los
dos picos ($\ket{00}$ y $\ket{11}$) son nítidos y la fidelidad es 100 %. Mueve el control y observa
cómo la distribución se pudre hacia ruido plano — luego cambia el canal de despolarizante a
amortiguamiento de amplitud y ve cuán distinto corrompen:

```qnoise
qubits 2
H 0
CNOT 0 1
```

Esta es *la* razón por la que la computación cuántica es difícil, y por la que tanta parte del
campo se dedica a la mitigación de errores y, eventualmente, a la corrección de errores. Cada
circuito que ejecutas en hardware real es una carrera contra este decaimiento.

```qcard
{"id":"hw-nisq-noise-1","prompt":"En una máquina ruidosa cada compuerta sale bien con probabilidad 0.98, sin depender de las demás. ¿Cuál es la probabilidad de que todas las compuertas salgan bien en un circuito de 10 compuertas? ¿Y en uno de 50? Da cada una como una probabilidad de 0 a 1, con dos decimales.","check":{"type":"number","fields":[{"label":"10 compuertas","answer":0.8171,"tolerance":0.005},{"label":"50 compuertas","answer":0.3642,"tolerance":0.005}],"misses":[{"values":[0.8,0],"why":"Restaste 2 % por cada compuerta. Las probabilidades se multiplican, 0.98 × 0.98 y así, de modo que el resultado se reduce sin llegar nunca a cero."},{"values":[0.98,0.98],"why":"Esa es la probabilidad de una sola compuerta. El circuito sale limpio solo cuando salen bien todas."},{"values":[0.1829,0.6358],"why":"Esa es la probabilidad de que falle al menos una compuerta. Réstala de 1."}]},"answer":"0.98^10 ≈ 0.82 y 0.98^50 ≈ 0.36. El circuito más profundo corre limpio solo una de cada tres veces, más o menos, y los errores de las demás ejecuciones reparten conteos entre los resultados equivocados. Así se aplanan los picos ideales hasta volverse ruido cuando el circuito es más profundo. La decoherencia y el error de lectura empujan en la misma dirección."}
```

El decaimiento necesita un patrón de medida, y el par de Bell de arriba es el clásico: su
correlación de dos cúbits tiene un valor ideal exacto, y cuánto se queda corto un dispositivo es uno
de los testigos más simples de fidelidad perdida. Calcula el número que el hardware persigue:

```qexpect
{
  "id": "hw-readout-zz-1",
  "prompt": "Un dispositivo ideal ejecuta el circuito de Bell (H 0, CNOT 0 1) muchas veces y promedia el producto de las dos lecturas ±1. ¿Cuál es la correlación ideal ⟨Z₀Z₁⟩ que reporta?",
  "program": "H 0\nCNOT 0 1",
  "observable": "Z 0 Z 1",
  "qubits": 2,
  "hint": "Cada disparo ideal lee 00 o 11 — nunca un desacuerdo. El producto de las dos lecturas ±1 es (+1)(+1) o (−1)(−1), que es +1 en ambos casos, así que el promedio de disparos es exactamente +1. El ruido es lo que arrastra el número de un dispositivo real por debajo de ese techo."
}
```

## Conectividad — la restricción de cableado

El segundo impuesto es geométrico. Una compuerta de dos cúbits necesita que los dos cúbits estén
físicamente adyacentes. Si tu hardware solo cablea vecinos más cercanos y tu algoritmo quiere que el
cúbit 0 hable con el cúbit 8, el compilador debe primero **SWAP** los estados a lo largo de una
cadena de cúbits intermedios para juntarlos — y cada SWAP son tres compuertas de dos cúbits más,
añadiendo profundidad y, según la sección anterior, más ruido.

Elige los dos extremos en los menús Cúbit A / Cúbit B de abajo en una cuadrícula 3×3 (red de vecinos
más cercanos estilo IQM) y observa la cadena de SWAP que el enrutador debe insertar. Luego imagina la
misma compuerta en una máquina de iones atrapados, donde cada cúbit ya está conectado con todos los
demás: **cero** SWAPs.

```qcard
{"id":"hw-swap-tax-1","prompt":"Cinco cúbits están en línea, 0–1–2–3–4, y cada uno está cableado solo con sus vecinos. Quieres un `CNOT` entre el cúbit 0 y el cúbit 4. El enrutador usa `SWAP` para dejar los dos estados adyacentes y no devuelve nada a su sitio. ¿Cuál es el menor número de `SWAP`, y cuántas compuertas extra de dos cúbits son?","check":{"type":"number","fields":[{"label":"SWAP","answer":3,"tolerance":0},{"label":"Compuertas extra de dos cúbits","answer":9,"tolerance":0}],"misses":[{"values":[4,12],"why":"Hay cuatro enlaces entre los cúbits 0 y 4, pero los dos estados solo tienen que quedar uno junto al otro. En el último enlace corre el `CNOT`."},{"values":[3,3],"why":"Tres `SWAP` es correcto. Cada `SWAP` se construye con tres compuertas de dos cúbits."},{"values":[3,10],"why":"Contaste el `CNOT` que pediste. Las compuertas extra son las que añaden los `SWAP`."}]},"answer":"Tres `SWAP` llevan el estado del cúbit 0 hasta el cúbit 3, junto al cúbit 4. Cada `SWAP` son tres compuertas de dos cúbits, así que el enrutador añade nueve, con su profundidad y su ruido. En una máquina todo-a-todo no añade ninguna."}
```

```qtopo
{"topology": "grid", "qubits": 9, "gate": [0, 8]}
```

La conectividad es por qué un algoritmo que en el papel parece poco profundo puede inflarse en
profundidad en hardware real — y por qué las máquinas todo-a-todo se valoran para problemas densamente
conectados.

El enrutamiento tiene un filo más agudo: un CNOT no es simétrico. Control y objetivo son roles
distintos, y una compuerta cableada al revés corre sin quejarse — solo calcula la cosa incorrecta.
Aquí está ese fallo en una cadena como la de arriba; corrige el cableado para que coincida con la
intención:

```qdebug
{
  "id": "hw-debug-chain-cnot-1",
  "prompt": "En una cadena de vecinos más cercanos 0–1–2, este circuito debía entrelazar los extremos lejanos a través del cúbit del medio y producir el estado GHZ (|000⟩ + |111⟩)/√2. En cambio el cúbit 2 nunca se mueve — los disparos solo muestran 000 y 110. Un CNOT está cableado en contra de la intención. Arréglalo.",
  "qubits": 3,
  "broken": { "program": "H 0\nCNOT 0 1\nCNOT 2 1" },
  "target": { "program": "H 0\nCNOT 0 1\nCNOT 1 2" },
  "allowedGates": ["H", "CNOT"],
  "hint": "Lee cada CNOT como control primero, objetivo segundo. La última compuerta usa el cúbit 2 — aún |0⟩ — como su control, así que nunca se activa. El entrelazamiento tiene que saltar por la cadena 0 → 1 → 2: el cúbit del medio debe controlar al lejano."
}
```

## Las tres familias de hardware

Con esos dos compromisos en mano, los dispositivos en Braket se agrupan en tres familias físicas,
cada una en un punto distinto del espacio.

**IonQ — iones atrapados.** Átomos cargados individuales retenidos en campos electromagnéticos; los
cúbits se codifican en sus niveles de energía y las compuertas se impulsan con pulsos láser. Braket
lleva dos máquinas *Forte* de 36 cúbits: **Forte Enterprise 1** (Basilea), que está en línea, y
**Forte 1** (Maryland), que está fuera de línea por mantenimiento mientras se escribe esto. Su
predecesor *Aria* (25 cúbits) está retirado para siempre. Las compuertas nativas de Forte son GPi, GPi2 y el
entrelazador ZZ. (El entrelazador de Aria era la compuerta Mølmer–Sørensen, MS; las dos
difieren solo en rotaciones de un cúbit.) Su superpoder es la **conectividad
todo-a-todo** (sin impuesto de SWAP) y alta fidelidad (un cúbit >99.5 %, dos cúbits >97 %) con
coherencia medida en *segundos*. El costo: compuertas lentas a escala de microsegundos y menos
cúbits. Ideal para circuitos donde la conectividad y la fidelidad importan más que la velocidad
cruda.

Un segundo proveedor de iones atrapados vive en la misma familia: **AQT** (Innsbruck) opera
*IBEX Q1*, 12 cúbits, compuertas nativas PRx, XX y RZ, totalmente conectado. Doce cúbits es poco,
pero es la misma física y la misma historia de cableado — y una máquina de 12 cúbits a la que
puedes entrar vale más que una de 36 que está en ventana de mantenimiento.

**IQM — superconductor.** Pequeños circuitos transmon enfriados a ~15 milikelvin, impulsados por
pulsos de microondas. *Garnet* (20 cúbits, red cuadrada, Espoo) y su hermana mayor *Emerald*
(54 cúbits, Múnich) están ambas en Braket con compuertas nativas CZ y
PRx. Las compuertas corren en *nanosegundos* — órdenes de magnitud más rápido — y la fabricación
aprovecha décadas de manufactura de semiconductores. El costo: **conectividad de vecinos más
cercanos** (el impuesto de SWAP de arriba) y ~100 microsegundos de coherencia. Ideal para circuitos
con estructura local donde gana la velocidad.

**Rigetti** construye sobre la misma física y volvió a Braket con *Cepheus-1-108Q* (California),
compuertas nativas RX, RZ y CZ sobre una red — la máquina de modelo de compuertas más grande de la
flota. Red más grande, impuesto de SWAP más grande: el costo de enrutamiento crece con la distancia
entre los cúbits que tu circuito quiere entrelazar, así que una red de cien cúbits no abarata un
problema de grafo denso. Lo que hace es agrandar un problema con estructura *local*.

**QuEra — átomos neutros (analógico).** Arreglos de átomos de rubidio retenidos en pinzas ópticas.
*Aquila* (256 átomos) es fundamentalmente distinto: **no** ejecuta circuitos de compuertas. En su
lugar colocas los átomos en una geometría, los impulsas con campos dependientes del tiempo
(frecuencia de Rabi, desintonización) y dejas que el sistema evolucione bajo el Hamiltoniano de
Rydberg — computación cuántica **analógica**. Su superpoder es la escala (256 cúbits) y un encaje
natural para problemas con estructura geométrica, como Maximum Independent Set. El costo: no es una
máquina general de modelo de compuertas.

La tabla interactiva hace concretos los compromisos — ordena por cantidad de cúbits o filtra a una
tecnología. Nota que Aquila es la única fila que no es de modelo de compuertas:

```qdevices
```

Una forma de sentir la diferencia: una cadena de entrelazamiento que salta de cúbit a cúbit. En la
red de Garnet cada enlace de abajo necesita cúbits adyacentes; en Forte las mismas compuertas aterrizan
en cualquier lugar gratis. De cualquier modo, la máquina se califica contra la misma salida ideal —
nómbrala:

```qpredict
{
  "id": "hw-predict-ghz-1",
  "prompt": "Una cadena de entrelazamiento de cuatro cúbits — H 0, luego CNOT 0 1, CNOT 1 2, CNOT 2 3 — se ejecuta en una máquina ideal. ¿Qué estados de la base aparecen con probabilidad no nula? (Estos son los picos que un dispositivo ruidoso solo aproxima.)",
  "program": "H 0\nCNOT 0 1\nCNOT 1 2\nCNOT 2 3",
  "mode": "nonzero-states",
  "hint": "Cada CNOT pasa el valor del cúbit líder un eslabón más abajo en la cadena, así que los cuatro bits siempre coinciden. Solo los dos estados unánimes llevan probabilidad — los otros catorce son exactamente cero, y cualquier conteo que veas ahí en hardware real es puro error."
}
```

### La flota cambia bajo tus pies

Cada especificación de arriba es una instantánea. Las máquinas entran en línea, salen de línea para
recalibrarse y se retiran del todo; la flota que obtienes es la que Braket le expone a tu cuenta y
región el día que preguntas. Esta es la instantánea al 2026-09-04:

| Dispositivo | Proveedor | Familia | Cúbits | Cableado | Región | Estado |
| --- | --- | --- | ---: | --- | --- | --- |
| Forte Enterprise 1 | IonQ | Iones atrapados | 36 | todo-a-todo | `us-east-1` | ONLINE |
| Forte 1 | IonQ | Iones atrapados | 36 | todo-a-todo | `us-east-1` | OFFLINE |
| IBEX Q1 | AQT | Iones atrapados | 12 | todo-a-todo | `eu-north-1` | ONLINE |
| Garnet | IQM | Superconductor | 20 | red | `eu-north-1` | ONLINE |
| Emerald | IQM | Superconductor | 54 | red | `eu-north-1` | ONLINE |
| Cepheus-1-108Q | Rigetti | Superconductor | 107 | red | `us-west-1` | ONLINE |
| Aquila | QuEra | Átomos neutros (analógico) | 256 | geométrico | `us-east-1` | ONLINE |
| SV1 | AWS | Simulador (vector de estado) | 34 | — | cuatro regiones | ONLINE |
| DM1 | AWS | Simulador (matriz de densidad) | 17 | — | cuatro regiones | ONLINE |
| TN1 | AWS | Simulador (red de tensores) | 50 | — | — | **RETIRADO** |

Tres filas de esa tabla cargan toda la lección.

**`OFFLINE` es temporal; `RETIRED` es permanente.** Forte 1 está fuera de línea — una ventana de
mantenimiento o recalibración, y volverá. TN1 y el Aria de IonQ están retirados: sus ARN todavía se
parsean, las máquinas ya no existen, y una tarea enviada a cualquiera de las dos simplemente falla.
Nada en la cadena del ARN te dice en cuál de los dos casos estás. Solo `status` lo dice, y solo en
el momento en que preguntas.

**El nombre no es la especificación.** El *Cepheus-1-108Q* de Rigetti reporta `qubitCount = 107`.
Lee el número del dispositivo, no de la etiqueta.

**Así que resuelve los dispositivos; no los vuelvas a teclear.** Cada tabla de esta GUÍA — incluida
la de arriba — es material didáctico con fecha. El código que trabaja de verdad le pregunta al
servicio: `AwsDevice.get_devices()` devuelve la flota viva con el `status` de cada máquina, y
`python 02-hardware/scripts/device_status.py` imprime exactamente eso. Dentro de este repositorio la
identidad de los dispositivos vive en un solo archivo, `lib/hardware/devices.py`, para que haya un
solo lugar que corregir cuando una máquina se retira, en vez de una docena de copias tecleadas a
mano que hay que ir cazando. El retiro de TN1 es la razón por la que esa regla existe y no es una
mera preferencia de estilo: era un peldaño de la escalera de simuladores de abajo, enseñado en un
notebook y citado en tres archivos, y ninguno se enteró por el ARN.

## La escalera de simuladores — tu defensa

Dado todo lo anterior, casi nunca empiezas en un QPU. Subes una escalera de simuladores clásicos,
cada uno una defensa contra desperdiciar tiempo y dinero en hardware real:

- **Simulador local** (gratis, instantáneo) — corre en tu laptop, vector de estado exacto hasta ~25
  cúbits (cada cúbit duplica la memoria: $2^n$ amplitudes). Tu predeterminado para desarrollo y
  depuración.
- **SV1** (vector de estado, hasta 34 cúbits, $0.075/min, mínimo de 3 segundos por tarea) — exacto, administrado, para validar
  algoritmos a una escala que tu laptop no puede sostener.
- **DM1** (matriz de densidad, hasta 17 cúbits, $0.075/min) — el único simulador *gestionado* que modela
  **ruido**. Un vector de estado describe un único estado cuántico definido; una matriz de densidad también puede describir una mezcla probabilística de varios, llamada **estado mixto**, que es justo lo que produce el ruido. En local, el `LocalSimulator("braket_dm")` del SDK real ejecuta los mismos canales de ruido gratis en alrededor de una docena de cúbits; no forma parte del kernel del navegador, y por eso los notebooks modelan el ruido en NumPy. Aquí estudias el decaimiento que viste arriba antes de pagarle a una máquina real para
  que te lo muestre.
- **TN1** (red de tensores, hasta ~50 cúbits, $0.275/min) — **RETIRADO por AWS; ya no puedes
  enviarle nada.** Sigue en esta escalera porque su razonamiento es la parte más transferible: el
  costo de un simulador de red de tensores sigue cuánto **entrelaza** un circuito, no cuántos cúbits
  tiene, y por eso "¿qué tan grande es mi circuito?" es la pregunta equivocada sobre simulabilidad
  clásica. En la práctica, sin embargo, la escalera administrada ahora se detiene en los 34 cúbits
  de SV1. Por encima de eso vas con tu propio software de redes de tensores o con hardware.

```qcard
{"id":"hw-dm1-noise-sim-1","prompt":"Quieres ver cómo el amortiguamiento de amplitud baja la fidelidad de un circuito de 10 cúbits, con un simulador administrado de Braket. ¿A cuál lo envías, y por qué?","check":{"type":"choice","options":[{"text":"A DM1, porque una matriz de densidad puede contener los estados mixtos que crea el ruido","correct":true},{"text":"A SV1, porque un vector de estado guarda todas las amplitudes y por eso registra cada error","why":"Un vector de estado describe un único estado definido. El ruido deja una mezcla probabilística de estados, y SV1 no tiene cómo contenerla."},{"text":"A SV1, porque admite 34 cúbits mientras que DM1 se detiene en 17","why":"Diez cúbits caben en cualquiera de los dos. Aquí decide que SV1 no tiene ruido, así que no puede aplicar el amortiguamiento."},{"text":"A TN1, porque su costo sigue al entrelazamiento y el amortiguamiento lo reduce","why":"TN1 está retirado, así que una tarea enviada ahí falla. El simulador administrado que modela ruido es DM1."}]},"answer":"DM1 es el simulador de matriz de densidad. Una matriz de densidad puede describir una mezcla probabilística de estados, llamada estado mixto, así que DM1 puede aplicar canales de ruido como el despolarizante y el amortiguamiento de amplitud, hasta 17 cúbits. SV1 es un simulador de vector de estado exacto y sin ruido."}
```

La escalera solo funciona si conoces la respuesta limpia antes de que el ruido la toque — eso es lo
que el peldaño local te da gratis. Demuéstralo en un circuito sesgado: predice el histograma ideal
que DM1 luego te mostraría decayendo:

```qpredict
{
  "id": "hw-predict-biased-1",
  "prompt": "Ejecutado de forma ideal, este circuito produce un histograma sesgado; un QPU ruidoso solo lo aproxima. ¿Qué único resultado queda arriba?",
  "program": "X 0\nRY 1 1.0472",
  "mode": "top-outcome",
  "hint": "X fija el cúbit 0 — el bit de la izquierda — en 1. RY(π/3) inclina el cúbit 1 solo a medias: se queda en |0⟩ con probabilidad cos²(π/6) = 3/4. Así que tres de cada cuatro disparos leen 10. El ruido aplana ese pico hacia los demás, pero no lo mueve."
}
```

El par de Bell que depuras localmente no cuesta nada y regresa al instante:

```qsim
qubits 2
H 0
CNOT 0 1
```

La disciplina, en orden: **desarrolla en Local → valida a escala en SV1 → estudia el ruido en DM1 →
ejecuta en un QPU solo cuando el algoritmo esté probado.** Saltar peldaños es cómo quemas un
presupuesto.

## Costo — la disciplina

Ese último peldaño se mide por consumo, y el modelo tiene dos formas. Los QPU cobran **por tarea**
(una tarifa fija cada vez que envías un circuito, $0.30) más **por disparo** (cada repetición; p. ej.
$0.08 en IonQ). Los simuladores administrados cobran **por minuto** de cómputo, con un mínimo de 3
segundos por tarea. El simulador local es gratis.

El mínimo decide la factura de los circuitos pequeños. Un par de Bell que a SV1 le toma 4 milisegundos se
cobra como 3 segundos, es decir \$0.00375. Es poco una vez, y un bucle de entrenamiento que envía miles de
tareas diminutas lo paga cada vez, así que cotiza esas contando tareas.

```qcard
{"id":"hw-cost-model-1","prompt":"IonQ cobra $0.30 por tarea y $0.08 por disparo. SV1 cobra $0.075 por minuto, con un mínimo de 3 segundos por tarea. Envías una tarea de 100 disparos a IonQ. Envías la misma tarea de 100 disparos a SV1, donde calcula durante 2 minutos. ¿Cuánto es cada factura, en dólares?","check":{"type":"number","fields":[{"label":"IonQ","answer":8.3,"tolerance":0.005},{"label":"SV1","answer":0.15,"tolerance":0.001}],"misses":[{"values":[8,0.15],"why":"Te faltó la tarifa fija. Un QPU cobra por la tarea además de por sus disparos."},{"values":[8.3,0.45],"why":"SV1 no tiene tarifa por tarea. Cobra solo los minutos que calcula."},{"values":[30.08,0.15],"why":"Cruzaste las dos tarifas de IonQ. La mayor se paga una vez por la tarea y la menor por cada disparo."}]},"answer":"IonQ cuesta 0.30 + 100 × 0.08 = 8.30 dólares, una tarifa fija por la tarea más un cargo por cada disparo. SV1 cuesta 2 × 0.075 = 0.15 dólares, porque los simuladores administrados cobran tiempo de cómputo. El número de disparos no aparece en la factura de SV1, y el mínimo de 3 segundos importa solo en tareas más cortas."}
```

La aritmética importa: 1,000 disparos en IonQ (Forte) son \$0.30 + 1,000 × \$0.08 = \$80.30 — por
tarea. Envía un barrido de parámetros de 100 puntos y son más de ocho mil dólares. Estima antes de
ejecutar:

```qcost
```

Exactamente por esto existe el flujo de trabajo de arriba, y por eso la regla del proyecto es
*simulador local primero, QPU solo cuando esté validado, siempre con una estimación de costo.*

Ahora haz la disciplina misma: cotiza una ejecución en tu cabeza y comprométete antes de que se
revele el desglose. Recuerda para qué son los disparos — cada uno es una muestra, y el error
estadístico de tu histograma se reduce como $1/\sqrt{N}$ (la historia del ruido de disparos de
Foundations) — así que cada dígito extra de precisión se compra con dólares reales:

```qcostestimate
{
  "id": "hw-cost-estimate-1",
  "prompt": "Envías una tarea de 2,000 disparos a IonQ. ¿Cuánto cuesta?",
  "provider": "IonQ",
  "shots": 2000,
  "tasks": 1,
  "hint": "Dos medidores corren a la vez: un {perTask} fijo en el momento en que envías la tarea, más {perShot} por cada uno de los {shots} disparos dentro de ella."
}
```

Ten claro qué compran esos disparos: no certeza, un promedio. Cada disparo devuelve ±1, y la media
de disparos converge al valor esperado que el dispositivo está estimando. Para la superposición más
simple, calcula dónde aterriza ese promedio:

```qexpect
{
  "id": "hw-readout-plus-1",
  "prompt": "Una ejecución de 1,000 disparos del circuito de una sola compuerta H 0 promedia las lecturas ±1 de Z₀. ¿A qué valor ideal ⟨Z₀⟩ converge ese promedio de disparos?",
  "program": "H 0",
  "observable": "Z 0",
  "hint": "H|0⟩ da 0 y 1 con igual probabilidad, así que las lecturas +1 y −1 se cancelan a la larga: la expectativa es 0, aunque ningún disparo individual lea nunca 0. Tu promedio de disparos finitos solo se dispersa a su alrededor, reduciéndose como 1/√N — esa dispersión es lo que más disparos (y más dólares) compran a la baja."
}
```

Ahora cambia de proveedor. La tarifa de tarea es universal, pero el medidor de disparos no — y
asumir que todo QPU factura como IonQ es cómo se equivocan las estimaciones:

```qcostestimate
{
  "id": "hw-cost-iqm-1",
  "prompt": "Envías una tarea de 1,000 disparos a IQM Garnet. ¿Cuánto cuesta?",
  "provider": "IQM",
  "shots": 1000,
  "tasks": 1,
  "hint": "La tarifa por disparo es específica del proveedor: IQM cobra {perShot} por disparo, aproximadamente 1/55 de la tarifa de Forte de IonQ. Un {perTask} fijo por la tarea, más {shots} × {perShot}."
}
```

Y el barrido de parámetros de arriba — la forma en que realmente se queman los presupuestos. Si envías
los puntos uno por uno, cada uno es su propia tarea, y la tarifa fija viaja cada sola vez:

```qcostestimate
{
  "id": "hw-cost-ionq-sweep-1",
  "prompt": "Un barrido de parámetros de 20 puntos en IonQ: 20 tareas separadas de 100 disparos cada una. ¿Cuánto cuesta todo el barrido?",
  "provider": "IonQ",
  "shots": 100,
  "tasks": 20,
  "hint": "El {perTask} fijo se cobra por tarea, no por experimento — veinte envíos lo pagan veinte veces. Cada punto cuesta {perTask} + {shots} × {perShot}; el barrido son veinte de esos."
}
```

## Elegir un dispositivo

Juntándolo todo, un flujo de decisión rápido:

1. **¿Desarrollando o depurando?** Simulador local. Siempre.
2. **¿Validando un circuito de compuertas a escala, sin ruido?** SV1.
3. **¿Estudiando cómo el ruido afecta los resultados?** DM1.
4. **¿Circuito grande pero ligeramente entrelazado?** Ya no hay peldaño administrado para esto —
   TN1 está retirado. Córrelo en tu propio simulador de redes de tensores, o pasa a hardware.
5. **¿Listo para hardware real, problema densamente conectado (p. ej. QAOA en grafo denso)?** IonQ —
   conectividad todo-a-todo, alta fidelidad.
6. **¿Hardware real, estructura local, la velocidad importa?** IQM.
7. **¿Optimización o simulación con estructura geométrica (p. ej. Maximum Independent Set)?** QuEra
   Aquila (analógico).

Desde el paso 5 hay un segundo número que calcular: cuántos disparos necesitará el dispositivo. Supón
que el ruido encoge cada promedio que mides por un factor $F$, de modo que un 0.8 verdadero vuelve
como $0.8 \times F$. Una estimación aproximada multiplica lo que sobrevive de cada parte: la fidelidad
de dos cúbits elevada al número de compuertas de dos cúbits que ejecutas, contando tres por cada
`SWAP` que añade el enrutador, por la **fidelidad de lectura**, la probabilidad de leer bien un cúbit,
elevada al número de cúbits que lees. Para corregir un promedio medido lo divides entre $F$. Eso
divide también su barra de error entre $F$.

Así que los disparos aumentan en un factor $1/F^2$. Toma 20 compuertas de dos cúbits al 98% y 6 cúbits
leídos al 98.5%: $F = 0.98^{20} \times 0.985^{6} \approx 0.61$. Un promedio de lecturas de ±1 tiene un
error estándar de como mucho $1/\sqrt{N}$, así que 0.05 pide 400 disparos en una máquina perfecta. Aquí
pide unos 1,080. Con $F = 0.5$ serían cuatro veces los 400, y con $F = 0.25$, dieciséis veces.

El factor de lectura de esa estimación es la probabilidad de no leer mal ningún bit, y para un tipo de
cantidad muy común resulta demasiado optimista. Una **paridad** multiplica los valores ±1 de varios
cúbits, así que un bit mal leído le cambia el signo: una lectura errónea resta, mientras que la
estimación solo la deja desvanecerse hasta cero. Cada cúbit del producto conserva entonces $2f - 1$ de
la señal, para una fidelidad de lectura $f$, y no $f$. Si los 6 cúbits de arriba forman una paridad,
el factor es $0.97^{6}$ en lugar de $0.985^{6}$. $F$ baja de 0.61 a 0.56, y los 1,080 disparos pasan a
ser unos 1,290. Cuenta solo los cúbits que entran en el producto. Así que antes de confiar en una $F$,
pregunta de qué está hecha la cantidad.

Trabaja en ese orden: fidelidad, luego disparos, luego costo. El disparo más barato no siempre da la
respuesta más barata. Compara el número de disparos con el máximo que admite una tarea, que es 2,000
en AQT, 5,000 en IonQ, 20,000 en IQM y 50,000 en Rigetti. Y recuerda qué compran los disparos: reducen
la dispersión, y no hacen nada con una $F$ mal estimada.

Los pasos 5–7 terminan todos en una máquina medida por consumo, así que cierra el ciclo con dos
cotizaciones más que puedes hacer en frío. Primero IQM — donde *cómo agrupa los disparos* cambia la
factura:

```qcostestimate
{
  "id": "hw-cost-iqm-batch-1",
  "prompt": "Divides una ejecución en IQM en 5 tareas de 2,000 disparos cada una. ¿Cuánto cuestan las 5 tareas en total?",
  "provider": "IQM",
  "shots": 2000,
  "tasks": 5,
  "hint": "Solo el {perTask} fijo se preocupa por cómo divides la ejecución — cinco tareas lo pagan cinco veces, mientras el medidor de disparos ({shots} × {perShot} por tarea) rastrea el total de disparos. Los mismos 10,000 disparos en una sola tarea ahorrarían cuatro tarifas de tarea: $1.20."
}
```

Y QuEra — analógico, sin circuitos de compuertas, pero el medidor no lo sabe ni le importa:

```qcostestimate
{
  "id": "hw-cost-quera-1",
  "prompt": "Una tarea de 400 disparos en QuEra Aquila (una ejecución analógica). ¿Cuánto cuesta?",
  "provider": "QuEra",
  "shots": 400,
  "tasks": 1,
  "hint": "Analógico es un modelo de cómputo distinto, no un modelo de facturación distinto: Aquila mide exactamente como los QPU de compuertas — un {perTask} fijo al enviar, más {perShot} por cada uno de los {shots} disparos."
}
```

Compruébate. Elige o escribe una respuesta. El sitio la califica, te dice por qué y trae la pregunta de
vuelta para repaso, antes si la fallaste.

```quiz
{
  "questions": [
    {
      "id": "hard-device-topology-dense-qaoa",
      "q": "Tienes un circuito de compuertas de 20 cúbits para un grafo denso, así que cada par de cúbits debe interactuar. ¿Qué máquina lo ejecuta con menos compuertas de dos cúbits, y por qué?",
      "hint": "Algunas de estas máquinas tienen que añadir compuertas que tu circuito nunca pidió. ¿Cuándo ocurre eso, y con qué pares?",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "IonQ Forte, porque cada par está enlazado y no hace falta ningún `SWAP`",
            "correct": true
          },
          {
            "text": "IQM Garnet, porque sus compuertas de nanosegundos recorren rápido las cadenas de `SWAP`",
            "why": "Las compuertas rápidas acortan la ejecución, pero los `SWAP` siguen ahí. Cada uno añade tres compuertas de dos cúbits y sus errores."
          },
          {
            "text": "Rigetti Cepheus, porque 107 cúbits dejan espacio para rodear a los ocupados",
            "why": "Los cúbits de sobra en una red no enlazan pares distantes. El circuito sigue necesitando `SWAP` para cada par que no es adyacente."
          },
          {
            "text": "QuEra Aquila, porque sus 256 átomos se pueden colocar con todos los pares cerca",
            "why": "Aquila es una máquina analógica. Hace evolucionar átomos bajo un Hamiltoniano y no ejecuta circuitos de compuertas."
          }
        ]
      },
      "a": "Las máquinas de iones atrapados como IonQ Forte tienen conectividad todo-a-todo, así que cualquier par interactúa de forma directa y el enrutador no añade nada. En una red como la de Garnet o Cepheus la mayoría de los pares de un grafo denso no son adyacentes, y cada par distante cuesta una cadena de `SWAP` a tres compuertas de dos cúbits cada uno.",
      "review": "02-hardware#las-tres-familias-de-hardware"
    },
    {
      "id": "hard-local-sim-first",
      "q": "Estás depurando un circuito de 6 cúbits y esperas ejecutarlo 25 veces antes de que quede bien, cada vez como una tarea de 200 disparos. IonQ cobra $0.30 por tarea y $0.08 por disparo. ¿Cuánto cuestan las 25 ejecuciones en IonQ, en dólares? ¿Y en el simulador local?",
      "hint": "Calcula primero el precio de una sola ejecución. La tarifa fija vuelve con cada tarea. Luego recuerda qué peldaño de la escalera no cobra.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "IonQ",
            "answer": 407.5,
            "tolerance": 0.5
          },
          {
            "label": "Simulador local",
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
            "why": "Pagaste la tarifa fija una vez como mucho. Cada una de las 25 ejecuciones es su propia tarea, así que la tarifa se cobra 25 veces."
          },
          {
            "values": [
              16.3,
              0
            ],
            "why": "Eso es una ejecución. Piensas hacer 25."
          }
        ]
      },
      "a": "Una ejecución cuesta 0.30 + 200 × 0.08 = 16.30 dólares, así que 25 ejecuciones cuestan 407.50. El simulador local es gratis e instantáneo, y por eso ahí se buscan los errores. Sube a un simulador administrado o a un QPU cuando el circuito ya esté bien.",
      "review": "02-hardware#la-escalera-de-simuladores-tu-defensa"
    },
    {
      "id": "hard-dm1-vs-sv1",
      "q": "¿Cuáles de estos trabajos puedes darle a DM1 pero no a SV1? Marca todos los que correspondan.",
      "hint": "Revisa dos cosas en cada trabajo. ¿Necesita un canal de ruido, y cabe dentro del límite de cúbits de DM1?",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Aplicar un canal despolarizante del 1 % tras cada compuerta de un circuito de 12 cúbits",
            "correct": true
          },
          {
            "text": "Aplicar un canal de amortiguamiento de amplitud a un cúbit de un circuito de 5 cúbits",
            "correct": true
          },
          {
            "text": "Aplicar un canal despolarizante del 1 % tras cada compuerta de un circuito de 25 cúbits",
            "why": "DM1 tiene el canal pero se detiene en 17 cúbits, así que este trabajo no cabe en ninguno de los dos simuladores."
          },
          {
            "text": "Ejecutar un circuito de 30 cúbits sin ruido y comprobar su respuesta",
            "why": "Sin ruido, este trabajo es para SV1, que llega a 34 cúbits. Es demasiado grande para DM1."
          },
          {
            "text": "Tomar 1,000 disparos de un circuito de 10 cúbits sin ruido y observar la dispersión",
            "why": "La dispersión de los disparos viene del muestreo, y los dos simuladores pueden muestrear. No es ruido del dispositivo."
          }
        ]
      },
      "a": "DM1 trabaja con una matriz de densidad, así que puede aplicar canales de ruido como el despolarizante y el amortiguamiento de amplitud, hasta 17 cúbits. SV1 trabaja con un vector de estado. Es exacto y sin ruido, y llega a 34 cúbits. Los dos pueden devolver disparos, que se dispersan aunque no haya ruido.",
      "review": "02-hardware#la-escalera-de-simuladores-tu-defensa"
    },
    {
      "id": "hard-swap-routing-cnot",
      "q": "Una red cuadrada de 4×4 enlaza cada cúbit solo con sus vecinos de fila y de columna. Quieres un `CNOT` entre dos esquinas opuestas. El enrutador deja los dos estados uno junto al otro con el menor número posible de `SWAP` y no devuelve nada a su sitio. ¿Cuántos `SWAP` son, cuántas compuertas extra de dos cúbits, y cuántas extra en una máquina todo-a-todo?",
      "hint": "Cuenta los enlaces del camino más corto entre las esquinas. Los dos estados tienen que quedar en los dos extremos de un mismo enlace.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "SWAP, red",
            "answer": 5,
            "tolerance": 0
          },
          {
            "label": "Compuertas extra, red",
            "answer": 15,
            "tolerance": 0
          },
          {
            "label": "Compuertas extra, todo-a-todo",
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
            "why": "El camino tiene seis enlaces, pero el propio `CNOT` corre en el último. Los `SWAP` solo tienen que cubrir los otros cinco."
          },
          {
            "values": [
              5,
              5,
              0
            ],
            "why": "Cinco `SWAP` es correcto. Cada uno se construye con tres compuertas de dos cúbits."
          },
          {
            "values": [
              2,
              6,
              0
            ],
            "why": "Ese camino va por la diagonal, y esta red no tiene enlaces diagonales. Ve por filas y columnas."
          }
        ]
      },
      "a": "El camino más corto tiene seis enlaces, tres a lo ancho y tres a lo largo. Cinco `SWAP` dejan los dos estados en cúbits vecinos y, a tres compuertas de dos cúbits cada uno, añaden 15 compuertas a un solo `CNOT`, con más profundidad y más error. En una máquina todo-a-todo los dos cúbits ya están conectados, así que no se añade nada.",
      "review": "02-hardware#conectividad-la-restriccin-de-cableado"
    }
  ]
}
```

---

## Práctica mixta

Hasta ahora cada ejercicio estaba bajo el título que nombraba su herramienta. Estos cuatro no. Cada uno necesita una idea de esta sección y otra de una sección anterior, y el primer trabajo es decidir cuáles. Elige tu respuesta y el sitio la califica y te dice por qué. Cada pregunta entra en tu cola de repaso, y las que falles vuelven antes.

```quiz
{
  "questions": [
    {
      "id": "mix-hard-bell-wrong-outcomes",
      "q": "Ejecutas `H 0`, `CNOT 0 1` con 1,000 disparos. Un QPU devuelve `00`: 486, `11`: 473, `01`: 22, `10`: 19. El simulador local, con el mismo código, devuelve `00`: 508, `11`: 492. ¿De dónde salen los 41 conteos discordantes?",
      "hint": "Recuerda de Fundamentos qué resultados puede producir un par de Bell ideal. Luego pregúntate qué descarta la ejecución gratis.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "Del error de compuertas y de lectura del dispositivo, pues el circuito está bien",
            "correct": true
          },
          {
            "text": "Del ruido de disparos, pues 1,000 disparos dejan una dispersión de unos pocos puntos porcentuales",
            "why": "El ruido de disparos mueve conteos entre resultados que pueden ocurrir. Un par de Bell ideal da `01` y `10` con probabilidad cero, así que ningún número de disparos los produce."
          },
          {
            "text": "De un `CNOT` que tiene el control y el objetivo intercambiados en el código",
            "why": "El simulador ejecutó el mismo código y obtuvo solo `00` y `11`. Un `CNOT` invertido daría `00` y `10`, cerca de la mitad cada uno, y el simulador lo mostraría."
          },
          {
            "text": "Del estado ideal, pues la `H` deja un poco de peso en `01` y en `10`",
            "why": "El estado ideal es `(|00⟩ + |11⟩)/√2`, sin peso en `01` ni en `10`. Los conteos del simulador coinciden con eso."
          }
        ]
      },
      "a": "Un par de Bell ideal devuelve solo `00` y `11`. El simulador local confirma gratis que el código hace eso, así que el circuito está bien. Queda el hardware, donde las compuertas imperfectas y los cúbits mal leídos ponen cerca del 4 % de los disparos en `01` y `10`.",
      "review": "02-hardware#ruido-la-realidad-definitoria-de-nisq"
    },
    {
      "id": "mix-hard-more-shots-or-not",
      "q": "Un estado GHZ ideal de 3 cúbits da `000` la mitad de las veces. En un QPU la fracción de `000` es 0.45 tras 100 disparos, 0.437 tras 1,000 y 0.441 tras 10,000. ¿Qué cambios pueden acercar la fracción a 0.50? Marca todos los que correspondan.",
      "hint": "Dos cosas emborronan un histograma. Una se reduce al crecer el número de disparos y la otra es igual en cada disparo. ¿Cuál queda con 10,000 disparos?",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Un circuito más corto para el mismo estado, con menos compuertas de dos cúbits",
            "correct": true
          },
          {
            "text": "Cúbits con mayor fidelidad de compuerta y de lectura",
            "correct": true
          },
          {
            "text": "100,000 disparos en lugar de 10,000, para un promedio más preciso",
            "why": "La dispersión ya es de cerca de 0.005 con 10,000 disparos. Más disparos se asientan con más firmeza en 0.44, porque el dispositivo saca cada disparo de una distribución desplazada."
          },
          {
            "text": "Los mismos 10,000 disparos divididos en 20 tareas separadas",
            "why": "Dividir la ejecución cambia la factura, que ahora tiene 20 tarifas de tarea. Cada disparo pasa por las mismas compuertas ruidosas."
          }
        ]
      },
      "a": "El ruido de disparos cae como 1/√N, y con 10,000 disparos es de cerca de 0.005, mucho menos que la diferencia de 0.06. La diferencia viene del error de compuertas y de lectura, que desplaza la distribución de la que sale cada disparo, así que más disparos convergen al valor equivocado. Menos compuertas o mejores cúbits reducen el error mismo.",
      "review": "02-hardware#ruido-la-realidad-definitoria-de-nisq"
    },
    {
      "id": "mix-hard-ghz-chain-or-fan",
      "q": "Necesitas un estado GHZ de 5 cúbits en un dispositivo cableado en línea, 0–1–2–3–4. Tras la `H` en el cúbit 0 puedes usar un abanico, con un `CNOT` del cúbit 0 a cada uno de los demás, o una cadena, 0→1, 1→2, 2→3, 3→4. ¿Cuál cuesta menos compuertas de dos cúbits en el dispositivo, y por qué?",
      "hint": "Marca qué `CNOT` actúan sobre vecinos. Luego sigue el valor del cúbit 1, en cada rama de la superposición, cuando ya corrió el primer `CNOT`.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "La cadena, porque cada `CNOT` une a dos vecinos",
            "correct": true
          },
          {
            "text": "La cadena, porque su circuito empieza con menos `CNOT` que el abanico",
            "why": "Cuéntalos antes del enrutamiento. Cada circuito tiene cuatro. La diferencia aparece después, cuando el abanico necesita `SWAP` y la cadena no."
          },
          {
            "text": "El abanico, porque cuatro `CNOT` con el mismo control pueden correr en un solo paso",
            "why": "Las compuertas que comparten un cúbit no pueden correr en el mismo paso, y los cúbits 2, 3 y 4 no están junto al cúbit 0. El enrutador tiene que añadir `SWAP`."
          },
          {
            "text": "Ninguno, porque ambos tienen cuatro `CNOT` y el enrutamiento los trata igual",
            "why": "Los cuatro de la cadena unen vecinos, así que no se añade nada. Tres de los cuatro del abanico necesitan `SWAP`, a tres compuertas de dos cúbits cada uno."
          }
        ]
      },
      "a": "Cada `CNOT` de la cadena actúa sobre vecinos, así que el enrutador no añade nada. El abanico necesita `SWAP` para alcanzar los cúbits 2, 3 y 4. Los dos crean el mismo estado GHZ: tras el primer `CNOT` el cúbit 1 tiene el mismo valor que el cúbit 0 en cada rama, y sirve igual de bien como control del siguiente eslabón.",
      "review": "02-hardware#conectividad-la-restriccin-de-cableado"
    },
    {
      "id": "mix-hard-hh-cancels",
      "q": "Un compilador puede borrar dos compuertas contiguas solo cuando, juntas, dejan igual cualquier estado. ¿Cuáles de estos pares puede borrar antes de que el circuito llegue al dispositivo? Marca todos los que correspondan.",
      "hint": "Fundamentos describe estas compuertas como giros, intercambios y volteos condicionados. En cada par, pregúntate si la segunda compuerta deshace la primera.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "`H 0`, luego `H 0`",
            "correct": true
          },
          {
            "text": "`S 0`, luego `S 0`",
            "why": "`S` es un cuarto de giro alrededor de Z. Dos hacen un medio giro, que es la compuerta `Z`, así que la fase relativa cambia."
          },
          {
            "text": "`CNOT 0 1`, luego `CNOT 0 1`",
            "correct": true
          },
          {
            "text": "`CNOT 0 1`, luego `CNOT 1 0`",
            "why": "La segunda compuerta usa el otro cúbit como control, así que no deshace la primera. Parte de `|10⟩` y terminas en `|01⟩`."
          }
        ]
      },
      "a": "`H` intercambia los ejes Z y X, así que una segunda `H` los devuelve a su lugar. Un segundo `CNOT` con el mismo control y el mismo objetivo voltea el objetivo de vuelta. Borrar cualquiera de los dos pares deja el estado como estaba, y en hardware eso es una ganancia: cada compuerta añade algo de error y toma un tiempo en el que los cúbits pierden coherencia, así que menos compuertas dan un resultado más fiel.",
      "review": "01-foundations#las-puertas-con-nombre-y-lo-que-hace-la-fase"
    }
  ]
}
```

---

## Ejercicios prácticos

1. **`notebooks/01-device-discovery.ipynb`** — Mira cómo `AwsDevice.get_devices()` lista todo el hardware disponible (se muestra, protegido tras una bandera). Lee sin conexión el esquema de propiedades de un dispositivo: cantidad de cúbits, compuertas nativas, conectividad, estado, profundidad de cola. Ejecuta un par de Bell en el simulador local.

2. **`notebooks/02-ionq-exploration.ipynb`** — Construye las compuertas nativas de IonQ (GPi, GPi2 y la compuerta de entrelazamiento de iones atrapados) como matrices de NumPy y verifica sus propiedades. Compila una Hadamard en ellas de forma exacta. Mira lo que ahorra la conectividad todo-a-todo.

3. **`notebooks/03-iqm-exploration.ipynb`** — Enruta una CNOT a lo largo de una cadena de vecinos más cercanos insertando compuertas SWAP. Demuestra que el circuito enrutado prepara el mismo estado. Compara la cantidad de compuertas de dos cúbits y la profundidad antes/después del enrutamiento.

4. **`notebooks/04-quera-analog.ipynb`** — Define arreglos de átomos con `AnalogHamiltonianSimulation`. Configura campos de impulso (frecuencia de Rabi, desintonización). Inspecciona el programa localmente, comprueba su Maximum Independent Set con una solución clásica y ejecútalo gratis en el simulador analógico local del SDK (`LocalSimulator("braket_ahs")`) para comparar sus disparos con esa respuesta. Este cuaderno necesita el SDK real de Braket en tu propia máquina; no se ejecuta en el navegador. El envío a Aquila se muestra, protegido, con una nota de costo.

5. **`notebooks/05-simulator-comparison.ipynb`** — Ejecuta un circuito en el simulador local y luego compara los peldaños de la escalera (SV1, DM1 y el retirado TN1) en límite de cúbits, ruido y costo. Lee el código que lo enviaría a SV1 y DM1 (se muestra, no se ejecuta) y modela el ruido de DM1 en NumPy. Entiende cuándo cada uno es apropiado — y qué quita un retiro.

6. **`notebooks/06-noise-and-errors.ipynb`** — Aplica canales de ruido (despolarizante, amortiguamiento de amplitud) a matrices de densidad en NumPy. Compara resultados ruidosos vs. ideales con la fidelidad. Introducción a la mitigación de errores (concepto de extrapolación a ruido cero).

**Scripts:**
- `scripts/device_status.py` — Ejecuta desde la terminal: `python 02-hardware/scripts/device_status.py` para consultar la disponibilidad actual de dispositivos sin abrir un notebook
- `scripts/cost_estimator.py` — Estima costos: `python 02-hardware/scripts/cost_estimator.py --device IonQ --shots 1000`. `--device` toma un nombre de **proveedor** de la tabla de precios (`IonQ`, `IQM`, `IQM_Emerald`, `AQT`, `QuEra`, `Rigetti`, `SV1`, `DM1`, `TN1`, `LocalSimulator`) — estos van con mayúscula, a diferencia de los nombres cortos de dispositivo en minúsculas (`ionq_forte`, `iqm_garnet`) que toma `run_circuit`. `TN1` sigue en la tabla de precios para que el peldaño retirado se pueda seguir costeando con fines didácticos; no es enviable. Ejecútalo con `--help` para ver los valores aceptados.

## Ponlo en práctica

Un encargo, tal como podría llegarte. Resuélvelo en el cuaderno y responde a las preguntas
que siguen al encargo. El sitio califica cada una. Reserva casi una hora. Nada de esto envía una tarea.

> **De:** Ravi, grupo de materiales\
> **Asunto:** ¿Qué máquina y cuántos disparos?
>
> Necesito el promedio de una cantidad de más o menos 1 de un circuito de 10 cúbits, en 8
> configuraciones de medición, cada una con un error estándar de 0.02 después de corregir. Una tarea
> por configuración, y cada vez se leen los 10 cúbits. Mi límite es de \$300 en total. El circuito tiene
> 40 compuertas de dos cúbits tal como está dibujado.
>
> | | Dispositivo A | Dispositivo B | Dispositivo C |
> | --- | ---: | ---: | ---: |
> | Conexiones | cuadrícula | todo-a-todo | cuadrícula |
> | Fidelidad de compuerta de dos cúbits | 99.3% | 99.4% | 99.0% |
> | Fidelidad de lectura, por cúbit | 98% | 99.5% | 96% |
> | SWAP que añade el enrutador | 14 | 0 | 14 |
> | Precio por tarea | \$0.30 | \$0.30 | \$0.30 |
> | Precio por disparo | \$0.00145 | \$0.08 | \$0.000425 |
> | Máximo de disparos por tarea | 20,000 | 5,000 | 50,000 |
>
> Nuestro modelo aproximado: el ruido encoge cada promedio por un factor F = (fidelidad de dos
> cúbits)^(compuertas de dos cúbits ejecutadas) × (fidelidad de lectura)^10, y dividimos el promedio
> medido entre F para corregirlo. No nos fiamos de una corrección cuando queda menos de un tercio de
> la señal, así que F tiene que ser al menos 1/3.
>
> El becario dice que B, porque es la más precisa. Finanzas dice que C, porque sus disparos son los
> más baratos. ¿Cuál envío, con cuántos disparos por configuración, y cuánto costará? ¿Y qué
> deberíamos ejecutar primero, gratis?

Los precios son las tarifas publicadas de tres máquinas de Braket. Las fidelidades y el número de SWAP
están inventados para este encargo.

**Qué necesita de vuelta**

- una tabla con una fila o columna por dispositivo: compuertas ejecutadas, F, disparos por
  configuración, costo total y si respeta los límites
- una recomendación, con el riesgo principal que queda
- qué ejecutar antes de pagar nada

**Dónde hacerlo.** El ejercicio 4 de `notebooks/06-noise-and-errors.ipynb` (en inglés) toma los tres
dispositivos y pide la función que hay detrás de la tabla. Su comprobación genera miles de promedios
con tu número de disparos, los corrige con tu F y mira cuánto se dispersan.

```quiz
{
  "task": {
    "minutes": 50,
    "example": "### La tabla\nUna SWAP son tres compuertas de dos cúbits, así que A y C ejecutan 40 + 3 × 14 = 82.\n\n| | A | B | C |\n| --- | --- | --- | --- |\n| Compuertas de dos cúbits | 82 | 40 | 82 |\n| F | 0.459 | 0.748 | 0.292 |\n| Disparos por configuración | 11,851 | 4,473 | 29,400 |\n| Costo por configuración | $17.48 | $358.14 | $12.79 |\n| Costo, 8 configuraciones | $139.87 | $2,865.12 | $102.36 |\n| Los disparos caben en una tarea | sí | sí | sí |\n| Dentro de $300 | sí | no | sí |\n| F de al menos 1/3 | sí | sí | no |\n\nLos disparos salen de la barra de error. Un promedio de lecturas de ±1 tiene un error estándar de como mucho 1/√N, así que 0.02 pide 2,500 disparos en una máquina perfecta. Dividir entre F divide también esa barra de error, de modo que el promedio sin corregir debe tener un error de 0.02 × F, y eso pide 2,500/F².\n\nSáltate ese paso y los totales son $31.40, $1,602.40 y $10.90. C parece entonces una ganga, y sus respuestas corregidas tendrían una barra de error de 0.069, más del triple de lo que pidió Ravi.\n\n### La recomendación\nEnvía A con 12,000 disparos por configuración y añade una novena tarea cuya respuesta ya conozcas. Son 9 × $17.70 = $159.30.\n\n- B tiene la mejor señal, no necesita SWAP y pide menos disparos que ninguna. Cuesta más de nueve veces el presupuesto. Lo que compran $300 allí son 465 disparos por configuración, con una barra de error de unos 0.062.\n- C cuesta $37.51 menos que A y cabe en el presupuesto. Solo queda el 29% de la señal, por debajo del tercio que pide Ravi. Cada promedio medido se multiplicaría por 3.4 para corregirlo, frente a 2.2 en A, y cualquier fallo que el modelo no incluya, como una lectura que favorezca el 0, se multiplica por ese mismo número.\n\n### El riesgo principal\nEl riesgo principal es la propia F. Es un modelo aproximado alimentado con promedios publicados, y puede fallar de dos maneras.\n\nEl modelo puede no corresponder a la cantidad. 0.98^10 es la probabilidad de no leer mal ningún bit. Si la cantidad ±1 de Ravi es la paridad de los 10 bits, un bit mal leído le cambia el signo, y cada cúbit conserva 2 × 0.98 − 1 = 0.96 de la señal. La F de A es entonces 0.374 y no 0.459, así que dividir entre 0.459 deja cada respuesta un 19% más baja: un 0.50 verdadero se lee como 0.41. También cambia la comparación. A necesitaría 17,900 disparos por configuración, y puede tomarlos. C necesitaría unos 68,900, más que sus 50,000 por tarea, y queda fuera.\n\nLos datos pueden estar equivocados. Supón que la fidelidad de dos cúbits de A es 99.4% y no 99.3%. Tras 82 compuertas, F es 0.499 y no 0.459, y cada respuesta corregida sale un 8.6% más alta: un 0.50 verdadero se lee como 0.54.\n\nEn 0.50 los dos errores superan la barra de error que pidió Ravi, y ningún número de disparos los reduce. Para eso está la novena tarea, así que ejecútala primero. Su promedio medido, dividido entre el exacto, es una F medida, y 12,000 disparos la dan con un error de alrededor del 2% si el promedio exacto está cerca de 1. Corrige con esa F y calcula con ella los disparos de las otras 8. Si sale cerca de 0.37, 18,000 disparos por configuración siguen cabiendo en el presupuesto: 9 × $26.40 = $237.60.\n\n### Qué ejecutar primero, gratis\n- Pregunta a Ravi cuántos de los 10 bits multiplica la cantidad. La respuesta decide qué F se aplica.\n- Pregunta para qué es la ejecución. Diez cúbits caben en un portátil, así que el simulador local da los 8 promedios exactos sin costo. Si Ravi solo quiere los números, ya terminó y no debería enviar nada. Pagar por hardware tiene sentido si el objetivo es probar el método antes de un circuito demasiado grande para simularlo.\n- Guarda esos promedios exactos. Son las respuestas conocidas con las que comparar el hardware, y la configuración con el mayor de ellos sirve bien como novena tarea.\n- Prueba el plan en un dispositivo ruidoso simulado: toma 12,000 lecturas de un promedio encogido por 0.459, divide entre 0.459, repítelo unos miles de veces y comprueba que las respuestas se dispersan 0.02.\n- Enruta el circuito para la cuadrícula de A y cuenta las SWAP. Toda la tabla depende de ese 14.\n\n### Dónde fallan las respuestas\nLo más habitual es usar los mismos disparos en todos los dispositivos. Lo otro es contar una SWAP como una sola compuerta, lo que deja a A con F = 0.56 y 7,997 disparos, y una barra de error un quinto más ancha de lo pedido."
  },
  "questions": [
    {
      "id": "apply-hw-gates",
      "q": "Un circuito tiene 40 compuertas de dos cúbits tal como está dibujado, y el enrutador añade 14 SWAP para que quepa en la cuadrícula de un dispositivo. ¿Cuántas compuertas de dos cúbits ejecuta el dispositivo?",
      "hint": "Una SWAP se construye con las compuertas de dos cúbits del propio dispositivo.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Compuertas de dos cúbits",
            "answer": 82
          }
        ],
        "misses": [
          {
            "values": [
              54
            ],
            "why": "Eso cuenta cada SWAP como una compuerta. Una SWAP necesita tres."
          },
          {
            "values": [
              40
            ],
            "why": "Esas son las compuertas dibujadas. Las SWAP también se ejecutan en el dispositivo."
          }
        ]
      },
      "a": "Una SWAP son tres compuertas de dos cúbits, así que 40 + 3 × 14 = 82. El enrutamiento ha hecho crecer el circuito a más del doble.",
      "review": "02-hardware#conectividad-la-restriccin-de-cableado"
    },
    {
      "id": "apply-hw-signal",
      "q": "Un dispositivo ejecuta 82 compuertas de dos cúbits con una fidelidad del 99.3% cada una y luego lee 10 cúbits al 98% cada uno. Según el modelo aproximado F = (fidelidad de compuerta)^(compuertas) × (fidelidad de lectura)^(cúbits leídos), ¿qué fracción de la señal sobrevive?",
      "hint": "Calcula las dos potencias y multiplícalas.",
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
            "why": "Eso son solo las compuertas. Se leen los 10 cúbits, y cada lectura puede fallar."
          },
          {
            "values": [
              0.551
            ],
            "why": "Eso cuenta una sola lectura. Hay 10."
          }
        ]
      },
      "a": "0.993^82 es 0.562 y 0.98^10 es 0.817. Juntas dejan 0.459 de la señal, algo menos de la mitad.",
      "review": "02-hardware#ruido-la-realidad-definitoria-de-nisq"
    },
    {
      "id": "apply-hw-shots",
      "q": "El ruido encoge un promedio de lecturas de más o menos 1 hasta 0.459 de su tamaño, y divides entre 0.459 para corregirlo. ¿Cuántos disparos le dan al promedio corregido un error estándar de 0.02? Toma 1/√disparos como error de un promedio sin corregir.",
      "hint": "Empieza por el final. ¿Qué precisión necesita el promedio sin corregir, si al dividir entre 0.459 tiene que quedar 0.02?",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Disparos",
            "answer": 11866,
            "tolerance": 120
          }
        ],
        "misses": [
          {
            "values": [
              2500
            ],
            "why": "Eso basta en una máquina perfecta. Dividir entre 0.459 también estira la barra de error, hasta 0.044."
          },
          {
            "values": [
              5447
            ],
            "why": "Eso divide entre F una sola vez. El error va como uno entre la raíz cuadrada de los disparos, así que F entra al cuadrado."
          }
        ]
      },
      "a": "El promedio sin corregir debe tener un error de 0.02 × 0.459, así que los disparos son 1/(0.02 × 0.459)², unos 11,900. Una máquina perfecta necesitaría 2,500.",
      "review": "02-hardware#ruido-la-realidad-definitoria-de-nisq"
    },
    {
      "id": "apply-hw-cost",
      "q": "Ejecutas 8 configuraciones, una tarea para cada una, con 12,000 disparos por tarea. El dispositivo cobra $0.30 por tarea y $0.00145 por disparo. ¿Cuánto es el total, en dólares?",
      "hint": "Calcula primero una tarea, con su tarifa incluida.",
      "check": {
        "type": "number",
        "fields": [
          {
            "label": "Costo total en dólares",
            "answer": 141.6,
            "tolerance": 0.01
          }
        ],
        "misses": [
          {
            "values": [
              139.5
            ],
            "why": "Eso cobra la tarifa de $0.30 una sola vez. La paga cada una de las 8 tareas."
          },
          {
            "values": [
              17.7
            ],
            "why": "Eso es una configuración. Hay 8."
          }
        ]
      },
      "a": "Una tarea cuesta $0.30 + 12,000 × $0.00145 = $17.70, y 8 cuestan $141.60. Casi todo son los disparos.",
      "review": "02-hardware#costo-la-disciplina"
    },
    {
      "id": "apply-hw-choice",
      "q": "Necesitas 8 promedios por un máximo de $300, en un dispositivo que conserve al menos un tercio de la señal. A cuesta $139.87 y conserva el 46%. B cuesta $2,865.12 y conserva el 75%. C cuesta $102.36 y conserva el 29%. ¿Cuál envías?",
      "hint": "Compara cada dispositivo con los dos límites antes de comparar precios.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "B, porque es el que más señal conserva",
            "why": "B cuesta más de nueve veces el presupuesto. Con $300 daría unos 465 disparos por configuración, y una barra de error el triple de ancha."
          },
          {
            "text": "A, el único que respeta los dos límites",
            "correct": true
          },
          {
            "text": "C, porque es el más barato que cabe en el presupuesto",
            "why": "C conserva el 29%, por debajo del límite de un tercio. Cada promedio medido se multiplicaría por 3.4, y también cualquier fallo que el modelo no incluya."
          },
          {
            "text": "Ninguno, porque ninguno cumple el presupuesto y el límite de señal",
            "why": "Revisa A: $139.87 es menos de $300, y el 46% es más de un tercio."
          }
        ]
      },
      "a": "B queda fuera por el precio y C por la señal. A cuesta $37.51 más que C, y con eso la corrección es de 2.2 veces en lugar de 3.4.",
      "review": "02-hardware#elegir-un-dispositivo"
    },
    {
      "id": "apply-hw-left-over",
      "q": "Corriges cada promedio dividiéndolo entre F, y F sale de fidelidades publicadas. ¿Qué error se queda, por muchos disparos que tomes?",
      "hint": "Más disparos estrechan la dispersión alrededor de un valor. Pregúntate si es el valor correcto.",
      "check": {
        "type": "choice",
        "options": [
          {
            "text": "La dispersión que viene de contar un número finito de disparos",
            "why": "Esa se reduce como uno entre la raíz cuadrada de los disparos."
          },
          {
            "text": "La barra de error más ancha que resulta de dividir entre F",
            "why": "Eso también es dispersión, estirada por 1/F. Con más disparos baja."
          },
          {
            "text": "Una F equivocada, que desplaza cada respuesta corregida",
            "correct": true
          },
          {
            "text": "El costo de la tarifa por tarea, repartido entre los disparos",
            "why": "Eso es dinero y no un error, y por disparo baja cuando los disparos suben."
          }
        ]
      },
      "a": "Si la fidelidad de dos cúbits es en realidad 99.4% y no 99.3%, la F de 82 compuertas es 0.499 y no 0.459, y cada respuesta sale un 8.6% más alta. Una tarea cuya respuesta exacta conoces mide F directamente.",
      "review": "02-hardware#ruido-la-realidad-definitoria-de-nisq"
    },
    {
      "id": "apply-hw-free-first",
      "q": "El circuito tiene 10 cúbits y todavía no has pagado nada. ¿Cuáles de estas cosas conviene hacer primero y no cuestan nada?",
      "hint": "Pregúntate, en cada una, si llega a una máquina que cobra.",
      "check": {
        "type": "multi",
        "options": [
          {
            "text": "Simular el circuito en el simulador local para tener los promedios exactos",
            "correct": true
          },
          {
            "text": "Enviar una configuración al dispositivo más barato para ver qué aspecto tiene",
            "why": "Eso es una tarea de pago, sea cual sea el dispositivo."
          },
          {
            "text": "Enrutar el circuito para la cuadrícula del dispositivo y contar las SWAP",
            "correct": true
          },
          {
            "text": "Generar lecturas simuladas de un promedio encogido, corregirlas y comprobar la dispersión",
            "correct": true
          },
          {
            "text": "Ejecutar en el dispositivo una tarea de respuesta conocida para medir F",
            "why": "Es la primera tarea que conviene pagar. Pero cuesta dinero."
          }
        ]
      },
      "a": "Diez cúbits caben en un portátil, así que el simulador local da las respuestas exactas con las que comparar el hardware. Contar las SWAP comprueba el número del que depende toda la tabla, y las lecturas simuladas comprueban el número de disparos.",
      "review": "02-hardware#la-escalera-de-simuladores-tu-defensa"
    }
  ]
}
```

## Hacia dónde va esto

Ya sabes qué son las máquinas reales y cómo elegir una. El siguiente módulo, **`03-algorithms`**,
las pone a trabajar: Deutsch–Jozsa, la búsqueda de Grover, la transformada cuántica de Fourier y
QAOA — los circuitos que hacen que todo este hardware valga la pena construirse. Los desarrollarás
en la escalera de simuladores que acabas de aprender, exactamente como prescribe el flujo de trabajo.

---

## Referencias

### Documentación de AWS
- [Amazon Braket supported devices](https://docs.aws.amazon.com/braket/latest/developerguide/braket-devices.html) — Lista completa de hardware disponible y regiones
- [Amazon Braket pricing](https://aws.amazon.com/braket/pricing/) — Precios actuales por disparo y por tarea para todos los dispositivos
- [Testing with simulators](https://docs.aws.amazon.com/braket/latest/developerguide/braket-test.html) — Capacidades y límites de SV1 y DM1
- [IonQ device properties](https://docs.aws.amazon.com/braket/latest/developerguide/braket-devices-ionq.html) — Compuertas nativas, conectividad, especificaciones
- [IQM device properties](https://docs.aws.amazon.com/braket/latest/developerguide/braket-devices-iqm.html) — Topología, compuertas nativas, compilación
- [QuEra Aquila documentation](https://docs.aws.amazon.com/braket/latest/developerguide/braket-devices-quera.html) — Configuración de simulación hamiltoniana analógica

### Recursos en video
- [Trapped-Ion Quantum Computing Explained — IonQ](https://www.youtube.com/watch?v=F8OU-XtqkKs) — Chris Monroe, cofundador de IonQ, 45 min, cómo funciona el hardware de iones atrapados desde la física
- [Superconducting Quantum Computing — IBM Research](https://www.youtube.com/watch?v=OGPyyDlHwCY) — Jay Gambetta, 40 min, física de transmon y desafíos de ingeniería
- [Neutral Atom Quantum Computing — QuEra](https://www.youtube.com/watch?v=tnYkR3fTTW8) — Alex Keesling, 35 min, átomos de Rydberg y simulación analógica
- [Amazon Braket Hardware Overview — AWS re:Invent 2023](https://www.youtube.com/watch?v=d0cNmPHKPcY) — Richard Moulds, 45 min, comparación de hardware en Braket con demos en vivo
- [Quantum Error Correction Explained](https://www.youtube.com/watch?v=1WHJCOotCkI) — Veritasium, 25 min, intro accesible a por qué importa el ruido
- [How a Quantum Computer Works — Kurzgesagt](https://www.youtube.com/watch?v=-UlxHPIEVqA) — 10 min, excelente panorama visual de tipos de hardware

### Artículos y lectura adicional
- [Quantum Computing: An Applied Approach (Hidary)](https://link.springer.com/book/10.1007/978-3-030-83274-2) — El capítulo 15 cubre las plataformas de hardware en detalle
- [IonQ Aria Architecture Paper](https://arxiv.org/abs/2312.10847) — Detalles técnicos del sistema Aria
- [Neutral atom quantum computing review (Henriet et al.)](https://arxiv.org/abs/2006.12326) — Revisión exhaustiva de enfoques de átomos neutros
- [Quantum Computing in the NISQ era and beyond (Preskill)](https://arxiv.org/abs/1801.00862) — Artículo fundacional sobre lo posible con hardware ruidoso
