/**
 * Spanish twins for the changelog, keyed by ChangeEntry.id (see changelog.ts).
 *
 * Every id in CHANGELOG must appear here, and nothing else may — asserted in
 * BOTH directions by __tests__/lib/changelog.test.ts. The repo's other en/es
 * guard (__tests__/lib/i18n.test.ts) checks en ⊆ es only, which would let an
 * orphan for a renamed id sit here forever with CI green.
 *
 * A missing key does NOT fall back through the dictionary — this is a plain
 * Record, not a TranslationDict. The page falls back to the English entry
 * explicitly; the parity test is what keeps that path unused.
 */

export interface ChangeEntryEs {
  title: string;
  body: string;
}

export const CHANGELOG_ES: Record<string, ChangeEntryEs> = {
  "2026-12-27-put-it-to-work": {
    title: "Tres lecciones terminan con un encargo, y el sitio lo califica",
    body: "Fundamentos de computación, Hardware y Hybrid Jobs ganan un capítulo llamado Ponlo en práctica. En cada una, un colega te envía un encargo. Uno trae un circuito que no hace lo que dice su README, otro tiene que elegir entre tres máquinas con un presupuesto, y otro tiene un job que acumuló una factura. Reparas el circuito, planificas la ejecución o arreglas el script en un cuaderno que lo comprueba, y luego respondes preguntas sobre las cifras y la decisión. Cuando las has respondido todas, puedes abrir una respuesta completa.",
  },
  "2026-12-27-links-to-chapters": {
    title: "Los enlaces a un capítulo lo abren en cualquiera de los dos idiomas",
    body: "Un enlace a un capítulo ahora abre ese capítulo, se haya copiado de la lección en inglés o en español y leas en el idioma que leas. Cuando vuelves a un cuestionario terminado, Continuar te lleva a tu último resultado, y en uno sin terminar te lleva a la pregunta en la que estabas.",
  },
  "2026-12-27-questions-are-marked": {
    title: "Ahora se califica cada pregunta, y el cuestionario de ubicación te dice por dónde empezar",
    body: "En los cuestionarios y las tarjetas de recuerdo eliges una respuesta o escribes un número, y el sitio te dice si es correcta, por qué y qué capítulo releer. El cuestionario de ubicación da un resultado sobre diez y te envía a Fundamentos o te dice qué capítulos leer antes. Ya no hay respuestas escritas ni calificaciones propias, y tu calendario de repaso se conserva.",
  },
  "2026-12-26-lesson-length-and-practice": {
    title: "Las lecciones dicen cuánto duran, qué sigue y dónde practicar",
    body: "Cada lección muestra cerca de cuántos minutos toma y, a medida que marcas capítulos como leídos, cerca de cuántos quedan; el botón al final de un capítulo nombra el siguiente. Un capítulo enlaza los cuadernos que lo practican, con su número de ejercicios y un tiempo aproximado. La primera mención de un término de otra lección enlaza a su página del glosario.",
  },
  "2026-12-26-lesson-chapters-on-phones": {
    title: "Más espacio para el texto en el teléfono, y el cuestionario de Álgebra lineal en su lugar",
    body: "Mientras lees un capítulo en un teléfono o en una ventana baja, su encabezado ocupa una línea en vez de hasta cuatro, y los capítulos cerrados muestran sus minutos. En Álgebra lineal, Compruébate viene justo después de los conceptos y no después de las referencias. Los capítulos que ya habías marcado como leídos siguen marcados.",
  },
  "2026-12-26-find-your-way": {
    title: "Encuentra por dónde empezar, y qué hacer cuando vuelves",
    body: "La página de inicio tiene un bloque Por dónde empezar: tres líneas sobre lo que ya sabes hacer, cada una con la lección por la que comenzar, y un enlace al cuestionario de ubicación. Cuando vuelves, la página de inicio pone primero las tarjetas de repaso pendientes y después la lección y el capítulo en los que estabas, o la lección siguiente si terminaste una. Cuando no hay nada pendiente, Repasar te da la fecha de tus próximas tarjetas y un recordatorio para ese día que puedes añadir a tu propio calendario, sin cuenta. Las medallas de Credenciales abren sus lecciones.",
  },
  "2026-12-26-menu-and-glossary-links": {
    title: "Las lecciones, el glosario y tu progreso están en el menú, y en el móvil hay más espacio para leer",
    body: "El menú de arriba tiene ahora Lecciones, Glosario y Tu progreso, una página con lo que está pendiente, lo que sigue y lo que has retenido. En el móvil, al desplazarte solo se queda en pantalla la barra superior, y el botón que abre la lista de lecciones está en esa barra en lugar de encima del texto. Cada término del glosario enlaza al capítulo que lo enseña, si hay uno, y muchas puertas y estados se abren en el Playground con un circuito cargado.",
  },
  "2026-12-26-open-in-playground": {
    title: "Abre el circuito de una lección en el Playground, y lee todas las etiquetas de la esfera de Bloch",
    body: "Las tarjetas de circuito en vivo y de paso a paso de una lección tienen ahora un enlace Abrir en el Playground, que lleva el circuito, con el ángulo que elegiste, a una página donde puedes cambiarlo. Las tarjetas de predicción, de reto y de corregir el circuito muestran el enlace cuando ya has respondido. En la esfera de Bloch, las seis etiquetas de estado tienen ahora el mismo tamaño y se ven enteras mientras la giras, y la esfera que sigue tu desplazamiento en Fundamentos ya no queda detrás del título del capítulo.",
  },
  "2026-12-26-lab-first-run": {
    title: "Una celda que ejecutas antes de que Python esté listo ahora espera, en vez de no hacer nada",
    body: "Si pulsabas Ejecutar mientras un cuaderno aún arrancaba, el laboratorio descartaba la ejecución sin avisar, sobre todo con una conexión lenta. Ahora la celda muestra [*] y se ejecuta cuando Python está listo. La lista de cuadernos también dice cuánto descarga el primer arranque, unos 25 MB, antes de que abras uno.",
  },
  "2026-12-26-course-corrections": {
    title: "Correcciones a lo que el curso dice sobre entrelazamiento, límites de costo y conjugados",
    body: "Varias afirmaciones eran incorrectas. Que los conteos sean solo 00 y 11 no prueba el entrelazamiento, porque una moneda copiada también los da: el primer cuaderno de Fundamentos ahora ejecuta los dos casos y muestra la prueba que los separa. En Hybrid Jobs, un límite de tiempo de ejecución pone tope al tiempo, no a lo que cuestan las tareas cuánticas, y la calculadora de la lección y su cuaderno ahora multiplican por las tareas que envía cada iteración. La lección también explica los program sets, que en algunos dispositivos llevan hasta 100 circuitos en una sola tarea con una sola tarifa de tarea. El cargo mínimo de 3 segundos por tarea de SV1 se explica y se incluye en las estimaciones, un costo local debe tener el mismo mínimo que la meta real, y tres comprobaciones de Prerrequisitos ahora notan cuando falta un conjugado complejo, así que esos ejercicios piden un poco más que antes.",
  },
  "2026-12-21-for-ai-agents": {
    title: "Una página para agentes de IA, y cada lección como archivo de texto",
    body: "Una página nueva, Para agentes de IA, explica qué puede leer aquí un asistente y cómo usar el curso con quien aprende: cada lección como archivo markdown en inglés y en español, el temario con cada comprobación como datos, las respuestas de referencia en un archivo aparte pensado para después de intentarlo, y cómo ejecutar los cuadernos en tu propia computadora sin cuenta de AWS.",
  },
  "2026-12-21-exercises-without-a-mouse": {
    title: "Los ejercicios se pueden leer y responder sin ratón, y antes de que carguen",
    body: "Cada comprobación muestra ahora su pregunta como texto mientras carga, así que un lector de pantalla, un navegador de solo texto o un asistente pueden leerla. Los editores de Python tienen un interruptor Texto sin formato que conserva la sangría tal como la escribes, y un lector de pantalla ya lee el código que contienen. Los deslizadores de ángulo de la esfera de Bloch aceptan un valor exacto en grados, las copias de seguridad del Runbook se pueden copiar y pegar como texto, y un enlace a una comprobación la abre lista para responder. Un lector de pantalla oye ahora cada tarjeta de repaso, cuestionario y figura por su nombre, la valoración que eliges queda marcada como elegida, y copiar un enlace para compartir del Playground lo confirma y muestra el enlace. El enlace de hardware de la página de inicio abre ahora la lección de hardware.",
  },
  "2026-12-20-spanish-widgets": {
    title: "En español, los ejercicios y las figuras interactivas también están en español",
    body: "Con el sitio en español, las partes prácticas de una lección seguían en inglés: los botones, los veredictos, los mensajes sobre tu circuito y las etiquetas que lee un lector de pantalla. Ahora siguen tu idioma en todas las lecciones, en la página de Repaso, en el Playground y en el Runbook. Los nombres de puertas, de Python y de Braket se quedan como se escriben en el código. Los cuadernos siguen en inglés. En inglés no cambia nada.",
  },
  "2026-12-20-notebooks-marked-english": {
    title: "En español, las lecciones avisan de que los cuadernos están en inglés",
    body: "Los cuadernos están escritos en inglés. Con el sitio en español, la lista de cuadernos al final de una lección ahora lo dice en una línea, y todo lo que abre un cuaderno lleva una marca EN: los enlaces en el texto de la lección, las tarjetas de cuadernos y la lista de cuadernos del espacio de trabajo. La pestaña del navegador muestra el título de la lección en español, y el espacio de trabajo nombra cada módulo en español: en la lista del currículo, en el laboratorio y en el botón Continuar. Con el sitio en inglés no cambia nada.",
  },
  "2026-12-20-answers-kept-on-reload": {
    title: "Las lecciones conservan tus respuestas hasta que toca repasarlas, y las autoevaluaciones tienen dónde escribir la tuya antes",
    body: "Recarga una lección y una predicción que fijaste muestra tu elección y cómo salió, con Intentar de nuevo. Los editores de retos, de corregir el circuito y de código ejecutable se abren con tu última versión, y Volver al código inicial repone el código de la lección. Esto se guarda solo en este navegador. Cuando toca repasar una tarjeta, empieza en blanco, y eso puede pasar la misma tarde: los días de repaso cambian a medianoche UTC. Mostrar mi última respuesta o Mostrar mi última versión recuperan tu trabajo, y la tarjeta vuelve entonces al día siguiente. Repasar siempre empieza en blanco. Las preguntas de autoevaluación y las tarjetas de recordar tienen ahora un cuadro opcional Tu respuesta encima de Mostrar respuesta; lo que escribes aparece junto a la respuesta modelo, y no se guarda ni se envía.",
  },
  "2026-12-20-checks-and-review-pages": {
    title: "Mira qué comprobaciones has intentado, y repasa lo pendiente por páginas",
    body: "Al pie de cada capítulo, sus comprobaciones aparecen ahora como cuadrados: rellenos por cada una que has respondido, huecos para el resto, y un cuadrado hueco te lleva a su comprobación. La barra lateral y el espacio de trabajo las cuentan por sección, por ejemplo comprobaciones 9/20 y retenidas 3. Intentada significa que tu respuesta se calificó. Retenida significa que el intervalo de repaso de la comprobación llegó a tres semanas. Una sección sigue marcándose como completada cuando lees sus capítulos. En Repasar, las tarjetas pendientes llegan ahora ordenadas por lo atrasada que va cada una respecto a su intervalo, mezcladas entre lecciones, de 15 en 15, con un tiempo aproximado y un botón Siguientes.",
  },
  "2026-12-20-exercise-results-on-the-lesson": {
    title: "Los resultados de los ejercicios se ven en las tarjetas de cuadernos de la lección",
    body: "Al final de una lección, la tarjeta de cada cuaderno que se ejecuta en el navegador muestra ahora los ejercicios del cuaderno como cuadrados, rellenos por cada comprobación superada en el laboratorio en este navegador. La lección lee la copia que guarda el laboratorio, así que un resultado aparece cuando el laboratorio guarda: cada dos minutos, o al instante con el botón de guardar del laboratorio o Ctrl+S. Si tu copia guardada se hizo a partir de una versión anterior de un cuaderno, la tarjeta lo dice y te explica cómo obtener la actual.",
  },
  "2026-12-20-keep-your-place": {
    title: "Las lecciones recuerdan dónde ibas, y puedes guardar una copia de tu progreso",
    body: "Recarga una lección o vuelve a ella con el botón de atrás y se reabren los capítulos que tenías abiertos, en la línea que estabas leyendo. En una visita posterior, un enlace Continuar bajo el título de la lección te lleva a donde lo dejaste. Cerrar un capítulo largo desde su encabezado fijo ahora te deja en la fila de ese capítulo. El Runbook tiene dos controles nuevos, Descargar mi progreso y Restaurar desde un archivo, para conservar una copia de tu progreso o llevarlo a otro navegador.",
  },
  "2026-12-20-miss-feedback": {
    title: "Un circuito fallado muestra lo que produjo, y una tarjeta olvidada lleva de vuelta a su capítulo",
    body: "Cuando fallas un reto de circuito o un ejercicio de corregir el circuito, ahora ves el estado que produjo tu circuito junto al objetivo, en barras y como línea de estado. En Prerrequisitos y Fundamentos el primer fallo da una pista sobre qué mirar, y los pasos completos esperan a un segundo fallo o a \"Mostrar el siguiente paso\". En Repasar, los pasos completos cuentan como mirar la respuesta, así que la tarjeta vuelve mañana. En Repasar, una sesión con una tarjeta olvidada ahora termina con \"Sesión terminada, 1 por repasar\". La tarjeta enlaza al capítulo del que salió si la viste en una lección después de este cambio, y al final se añade una copia para intentarla de nuevo, con la tarjeta que respondiste plegada encima. Intentarla de nuevo no cambia cuándo vuelve la tarjeta.",
  },
  "2026-12-20-readable-errors-named-sections": {
    title: "Errores de Python que se pueden leer, explicaciones tras cada predicción y lecciones llamadas por su nombre",
    body: "Un error de Python en una lección empieza ahora con tu propia línea y el error, como en \"Línea 2: NameError\", con el traceback completo a un clic debajo. Si escribes el nombre de una puerta de Qiskit, como cx, el error da el nombre que usa Braket. Después de fijar una predicción siempre ves la explicación, y una predicción con cuatro opciones o menos pregunta si estás seguro o adivinando. Un acierto que marcaste como suposición sigue con intervalos de repaso más cortos que uno del que estabas seguro. Las lecciones se refieren ahora unas a otras por su nombre, con un enlace, donde antes usaban números de carpeta que no coincidían con la barra lateral, y la barra lateral muestra cada título completo. En un teléfono, la tabla de CNOT en Fundamentos son cuatro filas cortas, y una ecuación ancha se puede desplazar con el teclado.",
  },
  "2026-12-20-lih-depth-check": {
    title: "El barrido de profundidad de LiH comprueba lo que muestra el barrido",
    body: "El ejercicio 2 del notebook de LiH comparaba tus tres brechas con valores de referencia exactos, y el mismo código correcto puede dar valores algo distintos en otra máquina. La comprobación ahora pide lo que enseña el ejercicio: cada profundidad queda por encima de la energía exacta, ninguna alcanza la precisión química en 60 pasos y cada par de capas adicional cierra más la brecha. Si tus números no encajan, los muestra junto a una ejecución de referencia.",
  },
  "2026-12-20-start-and-practice": {
    title: "Una entrada clara, y cuadernos que se abren desde la lección",
    body: "La página de inicio tiene ahora un botón que empieza la primera lección. El capítulo de Configuración de Álgebra lineal y Prerrequisitos dice que no hay nada que instalar y enlaza al primer cuaderno, con la instalación local plegada para quien la quiera. La lista de cuadernos de cada lección abre los cuadernos que describe, y las tarjetas del final muestran el título completo de cada cuaderno y dicen si se ejecuta en tu navegador o necesita tu propia máquina. En un teléfono, un cuaderno se abre a todo el ancho.",
  },
  "2026-12-20-lab-notebooks-set-themselves-up": {
    title: "Los notebooks del laboratorio se preparan solos y enlazan a la lección",
    body: "Cada notebook del laboratorio se abre ahora con un enlace a su lección y una nota breve sobre cómo ejecutarlo, y su primera celda de código instala por sí misma el simulador del curso. Tras reiniciar el kernel, una comprobación de ejercicio carga lo que necesita y te pide ejecutar el notebook desde el principio, donde antes se detenía con un error. Abrir un notebook ya no guarda en tu navegador una copia que oculta las correcciones posteriores, y si tienes una copia guardada antigua, cierra el notebook y bórrala en el explorador de archivos del laboratorio para recuperar la versión actual.",
  },
  "2026-12-20-run-output-line-breaks": {
    title: "La salida de Python conserva sus saltos de línea",
    body: "Cuando pulsas Run en un bloque de código de una lección, cada print() aparece ahora en su propia línea, y un mensaje de error empieza en una línea nueva después de la salida. Antes, todo lo que imprimía un bloque salía junto en una sola línea, y el primer ejemplo de Álgebra lineal costaba leerlo.",
  },
  "2026-12-20-circuit-editor-notation": {
    title: "Los ejercicios de circuitos muestran cómo escribir una puerta",
    body: "Cada ejercicio de circuitos que se escribe como lista de puertas tiene ahora una línea bajo el editor con la notación: una puerta por línea, cúbits numerados desde 0, y CNOT escrita primero el control y luego el objetivo. Puedes escribir un cúbit como q0, como lo muestran las etiquetas de las puertas, y CX sirve como otro nombre de CNOT. Pulsar Check con el editor vacío ahora te pide una puerta en lugar de mostrar la pista y contarte un fallo.",
  },
  "2026-12-20-review-answer-shown": {
    title: "Una tarjeta de Repasar resuelta con la respuesta abierta vuelve mañana",
    body: "En Repasar, si abres «¿Atascado? Muestra una respuesta correcta» y luego resuelves la tarjeta, ahora vuelve mañana, y la tarjeta te dice por qué. Vale también si recargas la página antes o resuelves la tarjeta en su lección. Antes contaba como recordarla, así que el siguiente repaso se alejaba para una tarjeta en la que habías necesitado la respuesta.",
  },
  "2026-12-19-hybrid-instance-prices": {
    title: "Un solo conjunto de precios de instancia en Hybrid Jobs",
    body: "Todos los notebooks de Hybrid Jobs toman ahora los precios de instancia clásica de la lección. Dos notebooks más enlazan a ella en lugar de dar su propio rango, y el estimador de costes del notebook de producción indica que su tarifa por hora es el precio que la lección da para esa instancia.",
  },
  "2026-12-19-quera-local-run": {
    title: "El notebook de QuEra ahora ejecuta su programa analógico",
    body: "El notebook analógico de QuEra ejecuta su programa de cinco átomos en el simulador local gratuito del SDK de Braket y muestra con qué frecuencia los átomos llegan a la respuesta que el notebook calcula a mano. Se ejecuta en tu propia máquina con el SDK de Braket instalado, sin cuenta de AWS y sin coste. Tres notebooks de Hybrid Jobs ahora remiten a la lección para los precios de instancia en lugar de dar los suyos.",
  },
  "2026-12-18-exercises-you-have-to-do": {
    title: "Los ejercicios ahora necesitan tu propio trabajo para aprobarse",
    body: "En Álgebra lineal y Prerrequisitos, las soluciones resueltas son ahora un bloque de texto plegado, así que ejecutar un notebook desde el principio ya no marca todos los ejercicios como correctos. Siete ejercicios de QML, Química cuántica y Hybrid Jobs se rehicieron para que la comprobación ejecute lo que escribiste con casos que no has visto, algo que un número copiado no puede superar. El notebook de job de QML ahora ejecuta su script de job, se detiene en un checkpoint y se reanuda desde él. La línea discontinua del gráfico de métricas de Hybrid Jobs ahora se llama energía objetivo, que es lo que muestra.",
  },
  "2026-12-17-second-pass-corrections": {
    title: "Una segunda pasada de correcciones en todas las secciones",
    body: "Una segunda pasada por todas las secciones corrigió unos sesenta problemas menores y los últimos cuatro mayores de la lectura completa del curso. Las listas de notebooks de cada lección ahora describen lo que hace cada notebook. Términos como ancilla, retroceso de fase, matriz de densidad y estado mixto se explican antes de usarse. Se corrigieron decenas de pequeños errores de aritmética, redacción y referencias cruzadas. Muchas comprobaciones de ejercicios ya no aceptan una respuesta que nunca se calculó, así que algunas piden ahora un valor más. Álgebra lineal da la razón real por la que la transpuesta de un producto invierte su orden. Los scripts de job dentro de los notebooks de QML y de Química cuántica ahora leen sus ajustes y reanudan desde un checkpoint como enseña la sección Hybrid Jobs. Dos ejercicios de Prerrequisitos usan un estado nuevo para no repetir una celda que acabas de ejecutar.",
  },
  "2026-12-17-complex-numbers-notebook": {
    title: "Un notebook sobre números complejos y la fórmula de Euler",
    body: "Prerrequisitos tiene un notebook nuevo, Números complejos y la fórmula de Euler, entre Probabilidad y Qué es un cúbit. El curso usaba números complejos desde la primera lección cuántica y nunca los enseñaba. En unos veinte minutos cubre la aritmética a partir de la única regla de que i al cuadrado es menos uno, la magnitud y la fase, qué significa la fórmula de Euler, y por qué una fase no se ve en una sola medición pero decide si dos amplitudes se refuerzan o se cancelan. Se ejecuta en el navegador y tiene tres ejercicios con autocomprobación. Si ya terminaste Prerrequisitos, vale la pena hacerlo antes de seguir.",
  },
  "2026-12-16-job-scripts-follow-the-contract": {
    title: "Los scripts de Hybrid Jobs ahora usan los ajustes que les pasas",
    body: "Los tres scripts de job de la sección Hybrid Jobs (QAOA MaxCut, química con VQE y entrenamiento de QML) ignoraban todos los ajustes que les pasabas y corrían con sus valores por defecto, porque leían sus ajustes de un lugar donde Braket nunca escribe. Dos de ellos además se detenían con un error en cualquier job nuevo, y el script de QAOA fallaba en un dispositivo local. Ahora leen los ajustes como enseñan los notebooks, eligen su dispositivo de la misma manera, guardan checkpoints y reanudan desde un job anterior cuando les das su nombre. El script de QML ya no necesita scikit-learn para su conjunto de datos incorporado.",
  },
  "2026-12-16-words-match-numbers": {
    title: "Cinco notebooks cuyo texto contradecía su salida",
    body: "Cinco notebooks decían una cosa mientras su propia salida mostraba otra, y ahora las palabras coinciden con los números. En QML, la dispersión de una medición local se estrecha cuando un circuito entrelaza más, lo cual es concentración y no cobertura. El ejercicio de kernels muestra que las dos clases empiezan a parecerse con mucha profundidad de codificación, y el texto ahora lo describe así. El notebook de mesetas estériles compara el piso de ruido de muestreo con el gradiente que midió: con cinco cúbits el gradiente todavía se ve, y el notebook calcula dónde deja de verse. En Química cuántica, el notebook de LiH dice que Hartree-Fock ya está dentro de la precisión química en su pequeño espacio activo y que el circuito genérico es lento, no que esté atascado. La comprobación del notebook del hybrid job ahora compara dos energías que coinciden, y verifica que coincidan.",
  },
  "2026-12-15-exercise-traps": {
    title: "Seis trampas de ejercicios eliminadas",
    body: "Se corrigieron seis lugares donde un ejercicio o una pregunta podía hacerte tropezar sin motivo. En Fundamentos, las recetas de los estados de Bell ahora listan sus puertas en el orden en que se aplican, la nota sobre lo que prueba una comprobación en dos bases ya no la llama prueba de Bell, y la pregunta sobre medir a lo largo de X ahora dice cómo se puntúa una medición de X. En Algoritmos, el primer ejercicio de estimación de amplitud advierte que no sobrescribas los valores que usan los dos ejercicios siguientes, y el ejercicio de Grover de cuatro cúbits avisa desde el principio que necesita una construcción que el notebook no ha hecho, y que también se acepta la aritmética directa. En QML, el ejercicio de kernels da una geometría de datos que funciona, y su comprobación ya no culpa a los nombres de tus variables cuando la causa es la geometría.",
  },
  "2026-12-15-facts-corrected": {
    title: "Diez datos corregidos en Hardware, QML, Química y Hybrid Jobs",
    body: "Diez afirmaciones de hecho en cuatro secciones eran incorrectas o estaban desactualizadas, y están corregidas. Hardware: la compuerta de entrelazamiento nativa de IonQ Forte es ZZ, el simulador local gratuito de matriz de densidad puede modelar ruido igual que DM1, y un SWAP se cuenta como tres compuertas nativas de dos cúbits en todas partes, lo que lleva el ejemplo de enrutamiento a 19 compuertas. QML: los dispositivos de Braket calculan gradientes por parameter-shift, incluido el local. Química cuántica: una energía medida con un número finito de shots puede quedar por debajo del piso exacto, y la escalera de CNOT es el costo de aplicar una cadena de Pauli en un circuito. Hybrid Jobs: el ejemplo de PennyLane necesita unas 6,000 tareas en una QPU, las tareas dentro de un job pagan las tarifas habituales, la tasa de aprendizaje llega por get_hyperparameters(), y la comprobación de parada temprana ya no se llama stopping condition.",
  },
  "2026-12-14-walkthrough-corrections": {
    title: "Cinco errores de enseñanza corregidos",
    body: "Una lectura completa del curso encontró cinco lugares donde una lección enseñaba algo incorrecto o no se podía seguir, y están corregidos. La configuración local de las dos secciones iniciales ahora incluye la línea que hace funcionar las comprobaciones de ejercicios en tu propia máquina. En Algoritmos, el ejercicio de estimación de amplitud ahora dice que, con un esquema fijo, más shots mejoran el error como uno sobre la raíz cuadrada de los shots. En QML, el notebook del hybrid job ahora calcula el gradiente de la pérdida con la regla de la cadena. En Química cuántica, los notebooks del H2 reducido ya no llaman primer estado excitado al nivel superior, y la comparación de ansatz ahora muestra que el circuito genérico mejora con más pasos y cuenta el trabajo que cuesta. También se corrigieron tres respuestas de Práctica mixta.",
  },
  "2026-12-13-mixed-practice": {
    title: "Práctica mixta al final de cinco secciones",
    body: "Hardware, Algoritmos, QML, Química cuántica y Hybrid Jobs terminan cada una con un capítulo nuevo, Práctica mixta. Sus cuatro preguntas no están archivadas bajo la idea que evalúan: cada una necesita algo de esa sección y algo de una anterior, y decidir qué es parte de la pregunta. Elegir la herramienta correcta es más difícil que usar una que te acaban de dar, y es la habilidad que pide un problema real. Cada pregunta entra en tu cola de repaso cuando la calificas.",
  },
  "2026-12-13-pages-describe-the-site-as-it-runs": {
    title: "Las páginas de inicio y de precios describen el sitio tal como funciona hoy",
    body: "Las páginas de inicio y de precios describían un tutor de IA, cuentas y sincronización del progreso que este sitio todavía no tiene, y la introducción del playground prometía enviar circuitos a hardware real. Ahora dicen lo que es cierto hoy: todas las lecciones están abiertas sin cuenta, tu progreso se guarda en este navegador, y un circuito sale del playground como OpenQASM, que Amazon Braket acepta desde tu propia cuenta de AWS. Cuando se activen las cuentas, la sincronización y el tutor, las páginas volverán a describirlos.",
  },
  "2026-12-12-spanish-pages-have-addresses": {
    title: "Las páginas en español tienen su propia dirección",
    body: "La página de inicio, el glosario y cada uno de sus 100 términos, precios, privacidad y este registro de cambios ahora existen en español en direcciones que empiezan con /es, por ejemplo /es/glossary/qubit. Una página en español carga en español desde el primer momento, sin un destello de inglés, y un buscador puede encontrarla. Al elegir un idioma en el menú pasas a la misma página en ese idioma. Las lecciones y las herramientas conservan una sola dirección y siguen el idioma que elegiste.",
  },
  "2026-12-12-hybrid-jobs-in-the-browser": {
    title: "Los hybrid jobs ahora se ejecutan en tu navegador",
    body: "Cinco de los siete notebooks de la última sección necesitaban una cuenta de AWS antes de hacer algo interesante. Ahora se ejecutan en el navegador. Cada uno ejecuta su script de algoritmo como un job simulado: lo consultas mientras pasa por en cola, en ejecución y completado, lees sus métricas y su resultado, y en el notebook de checkpoints ves fallar un job y a un segundo reanudarse desde su checkpoint. Un job simulado no tiene instancia, ni cola, ni factura, y se ejecuta en el simulador local. El script y las reglas bajo las que corre son los reales, y la llamada real a AWS aparece junto a cada ejemplo para cuando tengas una cuenta. Los notebooks de contenedores personalizados y de PennyLane siguen ejecutándose solo en local.",
  },
  "2026-12-12-foundations-shorter-chapters": {
    title: "Dos capítulos largos de Fundamentos ahora son cuatro",
    body: "\"Puertas como rotaciones\" y \"Entrelazamiento\" tomaban unos 17 minutos cada uno, con nueve ejercicios. Cada uno es ahora dos capítulos: las puertas con nombre y la fase tienen el suyo, y también construir y depurar estados entrelazados. No se quitó nada. Si ya habías leído alguno de los dos, revisa el capítulo nuevo que le sigue, porque los números de capítulo de esta sección cambiaron.",
  },
  "2026-12-10-pick-up-where-you-left-off": {
    title: "Continúa donde lo dejaste",
    body: "La página de inicio ahora ofrece un enlace a la lección que estabas leyendo, y la lección se abre en tu primer capítulo sin leer. La ruta de aprendizaje junto a cada lección muestra cuántos capítulos has leído en cada sección. Leer el último capítulo de una sección la marca como completa.",
  },
  "2026-12-10-glossary-open-to-everyone": {
    title: "El glosario está abierto a todos",
    body: "Los 100 términos del glosario se pueden leer y compartir sin una cuenta, y los buscadores ya pueden listarlos. Cada término tiene su propia página con un enlace que puedes copiar.",
  },
  "2026-12-08-lessons-in-chapters": {
    title: "Las lecciones ahora se abren un capítulo a la vez",
    body: "Cada lección está dividida en capítulos, con su tiempo de lectura y el número de ejercicios interactivos que contiene. Hay un capítulo abierto a la vez, y su título se queda a la vista mientras lo lees. \"Marcar como leído y continuar\" cierra el capítulo y abre el siguiente, y el sitio recuerda en este dispositivo dónde te quedaste. \"Abrir todos\" muestra la lección completa en una sola página, como antes.",
  },
  "2026-12-08-glossary-spanish-and-lesson-links": {
    title: "Glosario y enlaces de las lecciones corregidos",
    body: "La barra de búsqueda del glosario ahora se queda arriba mientras te desplazas. En español, cada término aparece bajo la primera letra de su nombre en español, y la búsqueda encuentra una palabra la escribas con acentos o sin ellos, así que \"cubit\" encuentra \"cúbit\". Los enlaces al final de las dos primeras secciones ahora abren la sección siguiente. Antes llevaban a una página que no existía. Una dirección mal escrita ahora muestra una página que lo dice, con enlaces de vuelta al currículo.",
  },
  "2026-12-07-learn-on-qdev": {
    title: "Quantum Learner ahora es Learn, en quantumdev.io",
    body: "El sitio se mudó a learn.quantumdev.io y ahora comparte un mismo aspecto con el resto de QDEV: blanco y negro, líneas finas y la marca de QDEV en la esquina. El tema claro es el predeterminado, y el oscuro está a un clic, arriba a la derecha. Cada lección y cada widget funciona igual que antes. Las dos fotografías de la página de inicio ahora son figuras en 3D, un refrigerador de dilución y una esfera de Bloch, que giran despacio y se pueden pausar. Los diagramas de circuitos, las gráficas y el código se dibujan con una sola tinta, así que nada en la página depende de distinguir dos colores.",
  },
  "2026-09-08-hero-buttons-clickable": {
    title: "Los botones de la página de inicio vuelven a funcionar",
    body: "Los tres botones de la parte superior de la página de inicio no hacían nada al pulsarlos en un navegador de escritorio. El dial del plan de estudios que está detrás se dibuja como una sola capa de ancho completo, y esa capa quedaba encima de los botones y se quedaba con cada clic dirigido a ellos. El dial sigue funcionando igual que antes; ya no tapa nada más. Los teléfonos nunca se vieron afectados, porque a ese tamaño el dial no se dibuja.",
  },
  "2026-09-07-linear-algebra-on-ramp": {
    title: "Un nuevo primer módulo enseña el álgebra lineal que todo lo demás da por sabida",
    body: "El plan de estudios empezaba con Prerrequisitos, que avanza rápido porque da por hecho que ya sabes multiplicar dos matrices y por qué importa el orden. Ahora hay un módulo nuevo delante que construye justamente eso, partiendo del álgebra de secundaria: ecuaciones lineales, sumar y escalar matrices, la regla de filas por columnas y la transpuesta. Sin cálculo, sin números complejos, sin nada cuántico y sin instalar nada — las cuatro lecciones se ejecutan en tu navegador. Si multiplicar matrices ya te resulta rutinario, sáltatelo y empieza donde empezabas antes; la página inicial del módulo te da cinco preguntas para decidirlo.",
  },
  "2026-09-06-hardware-pricing-copy": {
    title: "Los paneles de hardware describen los precios con m\u00e1s cuidado",
    body: "Los paneles del espacio de trabajo y del laboratorio que describen el dispositivo IQM Garnet inclu\u00edan una frase sobre c\u00f3mo se calcular\u00eda el precio de una ejecuci\u00f3n. Se escribi\u00f3 antes del modelo de precios actual y ya no era cierta, as\u00ed que se ha eliminado en lugar de reformularla: esos paneles ahora indican la tarifa publicada por Amazon Braket para el dispositivo y no afirman nada m\u00e1s. Nada de lo que puedes hacer cambia y nada te cobra hoy \u2014 es una correcci\u00f3n de lo que dicen las p\u00e1ginas, no de lo que hacen.",
  },
  "2026-09-06-lighter-pages": {
    title: "Las p\u00e1ginas de lecciones y del glosario llegan con una fracci\u00f3n de la descarga",
    body: "Cada p\u00e1gina de lecci\u00f3n, y las 89 p\u00e1ginas del glosario, le entregaban a tu navegador toda la maquinaria para componer las f\u00f3rmulas matem\u00e1ticas y colorear el c\u00f3digo, y luego la ejecutaban en tu dispositivo \u2014 aunque el texto no cambia nunca una vez escrito. Ese trabajo ahora se hace una sola vez, al construir el sitio, y lo que te llega es la p\u00e1gina ya terminada. Un t\u00e9rmino del glosario llega con alrededor de la vig\u00e9sima parte de lo que descargaba antes, y una p\u00e1gina de lecci\u00f3n con alrededor de la cuarta parte. Nada se ve ni se comporta distinto: las matem\u00e1ticas, el c\u00f3digo resaltado y el cambio entre ingl\u00e9s y espa\u00f1ol siguen igual. Lo \u00fanico que cuesta algo m\u00e1s es pasar directamente de una lecci\u00f3n a la siguiente, porque ahora ambos idiomas se preparan por adelantado.",
  },
  "2026-09-04-fleet-that-exists": {
    title: "Las p\u00e1ginas de dispositivos ahora describen las m\u00e1quinas que Amazon Braket tiene de verdad",
    body: "Las tablas de dispositivos, el estimador de costos y el selector de backend para trabajos h\u00edbridos se hab\u00edan alejado de la flota real. Varias m\u00e1quinas que AWS ya retir\u00f3 segu\u00edan apareciendo como si pudieras enviarles trabajo, y cuatro que s\u00ed est\u00e1n activas \u2014 la Forte Enterprise de IonQ, la Emerald de IQM, la IBEX Q1 de AQT y la Cepheus de Rigetti \u2014 no ten\u00edan ninguna entrada. Cada dispositivo lleva ahora su estado verdadero, uno retirado lo dice con claridad en lugar de desaparecer sin m\u00e1s, y el estimador solo pone precio a lo que existe. La lecci\u00f3n de hardware, el glosario y los cuadernos afectados se corrigieron para coincidir, y una comprobaci\u00f3n nocturna compara ahora las tablas con Amazon Braket para que no vuelvan a desviarse sin que nadie lo note.",
  },
  "2026-09-04-privacy-lists-every-total": {
    title: "La pol\u00edtica de privacidad ahora enumera cada total diario que guardamos",
    body: "Nuestros servidores guardan un peque\u00f1o recuento diario de c\u00f3mo se usa el sitio, calculado despu\u00e9s a partir de los registros de acceso ordinarios del alojamiento web, sin direcciones, sin identificadores y sin nada que enlace un d\u00eda con otro. Hemos empezado a contar m\u00e1s que antes: junto a cu\u00e1ntas personas llegaron y cu\u00e1ntas iniciaron sesi\u00f3n, el recuento ahora tambi\u00e9n registra cu\u00e1ntas abrieron cada cuaderno de lecci\u00f3n, cu\u00e1ntas abrieron cada secci\u00f3n del curso, a cu\u00e1ntas secciones lleg\u00f3 la gente ese d\u00eda y hasta qu\u00e9 secci\u00f3n llegaron m\u00e1s lejos. Queremos saber si el temario se lee de verdad hasta el final. No se a\u00f1adi\u00f3 nada a la p\u00e1gina para lograrlo \u2014 ning\u00fan script, ninguna cookie, ning\u00fan identificador \u2014 y la pol\u00edtica nombra cada uno de estos totales antes de guardar el primero.",
  },
  "2026-09-03-google-sign-in-stall": {
    title: "Iniciar sesión con Google ya no se atasca ni dice que falló cuando funcionó",
    body: "Iniciar sesión con Google podía quedarse en \"Iniciando sesión…\" durante quince segundos, mostrar \"El inicio de sesión con Google no se completó\" y aun así dejarte entrar un momento después. Un rastro de cualquier intento anterior con Google que no terminaste — un botón atrás, una pestaña cerrada, un reinicio del navegador a mitad del proceso — bloqueaba la comprobación que confirma quién eres, y el error era en realidad la página rindiéndose de esperar. Ese rastro ahora se borra antes de que algo lo espere. Dos arreglos relacionados: la página solo dice que el inicio de sesión falló cuando de verdad falló, y si llegaste desde una lección, Google te devuelve a esa lección en lugar de al espacio de trabajo.",
  },
  "2026-09-03-notebooks-that-teach": {
    title: "Los cuadernos de las lecciones ahora se explican solos",
    body: "Cada cuaderno del plan de estudios se ha reescrito para ense\u00f1ar, no solo para etiquetar. Cada secci\u00f3n dice ahora qu\u00e9 va a mostrar el c\u00f3digo, en qu\u00e9 fijarse en el resultado y el error que te est\u00e1 evitando, con las salvedades honestas incluidas, para que aprendas d\u00f3nde deja de funcionar cada idea y no solo d\u00f3nde empieza. Los ejercicios, las pistas y las autocomprobaciones no cambian.",
  },
  "2026-09-02-pricing-page-reads-right": {
    title: "La página de precios se lee bien en español, y dice solo lo que es cierto",
    body: "Cada cifra de créditos de la página de precios en español se escribe ahora a la española, con la palabra en español y el separador de miles español, y las viñetas de cada plan toman sus números de la misma tabla que los precios, así que ya no pueden contradecirse. La descripción que los buscadores muestran de la página ya no hace una afirmación sobre precios que el monedero no implementa. Para quienes usan lector de pantalla o teclado: los botones de valores predefinidos anuncian cuál está seleccionado, las dos tablas de tarifas tienen nombre, la tabla de hardware se desplaza con el teclado, y la etiqueta del plan destacado se lee bien en el tema oscuro.",
  },
  "2026-08-31-learner-quantumenv-dev": {
    title: "Quantum Learner se une a la plataforma Quantum Env",
    body: "La dirección del sitio ahora es learner.quantumenv.dev, junto a las demás aplicaciones de Quantum Env. La dirección anterior, quantumlearner.dev, redirige aquí automáticamente, y todos los marcadores y enlaces compartidos siguen funcionando. El inicio de sesión no cambia, incluido Google.",
  },
  "2026-08-30-black-and-gold": {
    title: "Negro y dorado",
    body: "El verde desapareció: Quantum Learner ahora descansa sobre un fondo negro verdadero, con el acento dorado haciendo el mismo trabajo discreto de siempre. El tema claro se aclaró a un blanco cálido con tinta casi negra. Nada se movió y nada cambió de significado — cada página, gráfico e icono simplemente estrena el nuevo traje, en ambos temas.",
  },
  "2026-08-29-canonical-domain": {
    title: "Quantum Learner ahora vive en quantumlearner.dev",
    body: "La dirección del sitio ahora es quantumlearner.dev. La dirección anterior, quantum.altivum.ai, redirige aquí automáticamente, y todos los marcadores y enlaces compartidos siguen funcionando. Si iniciabas sesión con correo y contraseña, se te pedirá restablecer la contraseña una vez; el inicio de sesión con Google no cambia.",
  },
  "2026-08-28-hardware-lesson-copy": {
    title: "La lección de hardware ahora dice claramente qué está disponible hoy",
    body: "La guía de 02-hardware y el README del proyecto aún describían un beneficio de hardware gratuito que ya había sido retirado. Ambos ahora lo dicen claro: todo lo de la lección funciona gratis en tu navegador con el simulador, y usar un QPU real hoy requiere una cuenta de AWS propia, facturada directamente por AWS.",
  },
  "2026-08-24-after-dark-redesign": {
    title: "Una nueva imagen, y un currículo que puedes pilotar",
    body: "Quantum Learner se ha redibujado: un fondo verde-negro profundo, un acento dorado reservado para lo que vale la pena notar, y una nueva marca |Q⟩. El currículo de la página de inicio es ahora un dial: elige el número de cualquier sección y la aguja se mueve hasta ella con una breve descripción, para que puedas sopesar un módulo antes de abrirlo. Todo se lee igual en ambos temas.",
  },
  "2026-08-20-example-scripts-correctness": {
    title:
      "Los ejemplos de Grover y VQE ya no dan respuestas silenciosamente incorrectas",
    body: "El ejemplo de búsqueda de Grover devolvía una distribución uniforme en lugar de encontrar el elemento marcado en circuitos de cuatro o más cúbits, y el ejemplo de VQE podía etiquetar mal los resultados de medición cuando un circuito omitía un cúbit. Ambos calculan ahora la respuesta correcta en cualquier tamaño — o se detienen con un error claro en vez de reportar un número equivocado.",
  },
  "2026-08-20-kernel-explorer-convention": {
    title:
      "El explorador de kernels ahora prepara los mismos estados que la biblioteca del curso",
    body: "El widget interactivo de kernels codificaba los datos con una convención de mapa de características distinta de la que enseña el curso, así que las mismas entradas producían estados cuánticos diferentes en el widget y en tu propio código. Ahora coinciden exactamente, y el deslizador de escala llega más lejos para que veas dónde empieza realmente la sobrecodificación.",
  },
  "2026-08-20-changelog-page": {
    title: "Un registro público de lo que cambia aquí",
    body: "Esta página enumera lo nuevo, lo que mejoró y lo que se corrigió, de lo más reciente a lo más antiguo, en inglés y en español. Está abierta a cualquiera: no hace falta una cuenta. El registro comienza con esta entrada; nada anterior aparece en la lista.",
  },
};

