import type { TranslationDict } from "../types";

/** The agent layer's words in Spanish. Same keys as agent-en.ts. */
export const agentEs: TranslationDict = {
  widget: {
    qsim: { summary: "Edita un circuito pequeño, una puerta por línea, y observa cómo cambian su estado y las probabilidades de medida." },
    qscrub: { summary: "Recorre un circuito puerta a puerta y observa cómo cambian las amplitudes y el resultado más probable." },
    qchallenge: { summary: "Escribe un circuito que prepare el estado que pide el enunciado; se califica por su estado, salvo una fase global." },
    qpredict: { summary: "Predice el resultado de medir un circuito antes de ejecutarlo y compáralo después con las probabilidades exactas." },
    qblochtarget: { summary: "Lleva un cúbit a un punto objetivo de la esfera de Bloch con dos ángulos." },
    qcostestimate: { summary: "Estima cuánto cuesta una ejecución en una computadora cuántica a partir de la tarifa por tarea y por disparo del proveedor." },
    qdebug: { summary: "Encuentra y corrige el error de un circuito para que prepare el estado que describe el enunciado." },
    qexpect: { summary: "Calcula el valor esperado de un observable para el estado que prepara un circuito." },
    quiz: { summary: "Responde cada pregunta; el sitio la califica, explica la respuesta y programa su repaso." },
    runnable: { summary: "Edita y ejecuta Python real al estilo de Braket en el navegador, con un simulador que no necesita cuenta." },
    qbloch: { summary: "Fija los ángulos polar y azimutal de un cúbit y observa su estado en la esfera de Bloch." },
    qshots: { summary: "Mide un circuito muchas veces y observa cómo los recuentos se acercan a las probabilidades exactas." },
    qcorr: { summary: "Mide dos circuitos muchas veces y compara si el resultado del segundo cúbit sigue al del primero." },
    qcost: { summary: "Elige un dispositivo, disparos y tareas y mira cuánto costaría la ejecución con las tarifas públicas del proveedor." },
    qdevices: { summary: "Recorre las computadoras cuánticas de Amazon Braket por tecnología, número de cúbits, conectividad y estado." },
    qtopo: { summary: "Mira cómo la conectividad de un dispositivo obliga a añadir puertas SWAP entre cúbits que no son vecinos." },
    qnoise: { summary: "Añade un canal de ruido a un circuito y observa cómo se difuminan sus probabilidades al crecer el ruido." },
    qgrover: { title: "Grover", summary: "Recorre la búsqueda de Grover iteración a iteración y observa cómo crece la probabilidad del estado marcado." },
    qft: { title: "Fourier", summary: "Aplica la transformada cuántica de Fourier a un estado de entrada y mira el espectro que produce." },
    qdj: { title: "Deutsch–Jozsa", summary: "Ejecuta Deutsch–Jozsa con oráculos constantes y equilibrados y mira cómo una sola consulta los distingue." },
    qoptim: { title: "QAOA", summary: "Ajusta los dos ángulos de QAOA para un grafo Max-Cut pequeño y observa cómo cambia el corte esperado." },
    qencode: { summary: "Codifica un dato clásico en estados de cúbits con distintos mapas de características y compara los resultados." },
    qkernel: { summary: "Compara mapas de características cuánticos en un conjunto de datos de juguete por la frontera de decisión que produce su kernel." },
    qbarren: { summary: "Mira cómo la varianza del gradiente de un circuito se reduce con el número de cúbits para un costo global y uno local." },
    qvqc: { title: "VQC", summary: "Entrena un clasificador variacional pequeño y observa cómo cambian su frontera de decisión y su pérdida." },
    qjw: { summary: "Traduce un operador fermiónico de creación o aniquilación a cúbits con la transformación de Jordan-Wigner." },
    qham: { summary: "Examina los términos de Pauli con su peso del hamiltoniano de cúbits de la molécula de hidrógeno a una distancia de enlace dada." },
    qvqe: { summary: "Mueve el ángulo del ansatz de un VQE para el hidrógeno y encuentra la energía más baja que alcanza." },
    qpes: { summary: "Sigue la curva de energía potencial del hidrógeno a lo largo de la distancia de enlace, comparando Hartree-Fock con la energía exacta." },
    qjob: { summary: "Compara el tiempo real y el costo de un bucle de tareas sueltas con el mismo bucle ejecutado como Hybrid Job." },
    qparam: { summary: "Compara recompilar un circuito en cada iteración con compilar una vez un circuito paramétrico y reutilizarlo." },
    qcheckpoint: { summary: "Mira cómo los puntos de control permiten que un trabajo que falla continúe desde lo último guardado en vez de empezar de nuevo." },
    qmetrics: { summary: "Observa cómo converge la métrica de energía de un trabajo mientras se ejecuta, y si alcanza el objetivo." },
    qcard: { summary: "Responde de memoria; el sitio la califica, explica la respuesta y programa su repaso." },
    qscrolly: { summary: "Sigue el estado de un cúbit a través de una serie de rotaciones, un texto cada vez." },
  },
  fence: {
    starter: "Circuito inicial",
    broken: "Circuito que corregir",
    circuit: "Circuito",
    python: "Python",
    config: "Configuración",
    entangled: "Circuito entrelazado",
    product: "Circuito producto",
    qubits: "Cúbits: {{n}}",
    task: "Las preguntas son sobre el encargo que las precede, en el mismo capítulo. Todo el trabajo lleva unos {{minutes}} minutos, con el cuaderno incluido.",
    allowedGates: "Puertas permitidas: {{gates}}",
    observable: "Observable: {{observable}}",
    modeTop: "Respuesta: el resultado de medida más probable",
    modeNonzero: "Respuesta: todos los resultados con probabilidad no nula",
    answerValue: "Respuesta: uno de los valores de la lista",
    answerDollar: "Respuesta: una cantidad en dólares",
    provider: "Proveedor: {{provider}} · {{shots}} disparos · {{tasks}}",
    tasks: {
      one: "{{count}} tarea",
      other: "{{count}} tareas",
    },
    tolerance: "Tolerancia: {{deg}}° de arco en la esfera de Bloch",
    target: "Estado objetivo: {{ket}}",
    fromMemory: "Objetivo oculto: llega a él solo con el enunciado",
    language: "Lenguaje: el lenguaje de circuitos del playground, una puerta por línea",
    pythonTier: "Respuesta: Python al estilo de Braket que construye un circuito llamado circuit",
    beat: "Paso {{n}}: {{caption}}",
    unparsed: "No se pudo leer esta actividad: {{error}}",
  },
  teaching: {
    step1:
      "Lleva primero a quien aprende a la comprobación en el sitio (su `url`; sin cuenta ni instalación) y pídele que responda allí, con Seguro o Adivinando cuando se lo pregunte. El sitio registra ese primer intento y programa a partir de él el repaso espaciado de la comprobación.",
    step2:
      "Si se atasca antes de responder, dale las `hints` de una en una. Si no puede responder una pregunta de cuestionario o una tarjeta de recuerdo, «No lo sé» es una respuesta: la página muestra la correcta y la comprobación vuelve pronto. Tras una respuesta incorrecta a un circuito la página muestra por sí misma las `hintsAfterMiss`; ayúdale a razonar con ellas en lugar de saltárselas.",
    step3:
      "Después califica o comenta su respuesta con el método de `grading`. Todas las comprobaciones tienen uno: un circuito se ejecuta, una opción es correcta o incorrecta, un número es correcto dentro de su tolerancia. qcsim hace los mismos cálculos de vector de estado (impórtalo primero; la correspondencia entre el playground y qcsim está en la página Para agentes de IA). Un circuito puede ser correcto sin coincidir con el de referencia.",
    step4: "Muestra la respuesta de referencia al final, después de su propio intento. Si es un circuito, di que es una respuesta correcta entre muchas.",
    step5:
      "Si le muestras una respuesta antes de que haya respondido en el sitio, dile que deje esa comprobación hasta que vuelva en el repaso: una respuesta copiada de ti se programaría como si la hubiera recordado, y la retención sale del repaso espaciado.",
  },
  grading: {
    comparison: "cada amplitud dentro de la tolerancia una vez alineadas las fases globales",
    bitOrder: "el cúbit 0 es el bit de la izquierda en la etiqueta de un estado base y el más significativo en el índice de una amplitud",
    notGraded: "no se califica",
    predictNonzero: "exactamente el conjunto de estados base con probabilidad mayor que zeroProbability",
    predictTop: "cualquier estado base empatado en la probabilidad más alta",
    expect: "la opción igual al valor exacto con ese número de decimales",
    bloch: "ángulo de círculo máximo en la esfera de Bloch de como mucho toleranceDeg",
    costFormula: "tasks × perTask + tasks × shots × perShot, cada parte redondeada al centavo",
    costRates: "las tarifas públicas del proveedor, en dólares estadounidenses",
    choice: "una opción, y es la correcta",
    multi: "todas las opciones verdaderas y ninguna falsa",
    number: "cada número dentro de su tolerancia respecto al valor exacto, en el orden de `fields`",
    numberForms: "un decimal, una fracción o un porcentaje: 0.5, 1/2 y 50% son la misma respuesta",
  },
  simulatorNote:
    "Importa qcsim antes que nada: registra los nombres de módulo braket.*, de modo que el código escrito `from braket.circuits import Circuit`, como el de partida de cada comprobación en Python, se ejecuta con él.",
  pageLanguage:
    "Las páginas de las lecciones se muestran en inglés salvo que se elija Español en el menú Idioma de la cabecera (Idioma → Español); la elección se guarda en este navegador.",
  md: {
    canonical: "Dirección canónica",
    language: "Idioma",
    otherLanguage: "Otro idioma",
    check: "Comprobación",
    hintAfterMiss: "Pista {{n}}, tras una respuesta incorrecta",
    answerOnPage: "Respóndela en la página",
    reference: "Respuesta de referencia, para después de intentarlo",
    notebooks: "Notebooks",
    exercises: "ejercicios",
    about: "cerca de",
    practises: "práctica de",
    runsInBrowser: "se ejecuta en el navegador",
    yes: "sí",
    no: "no",
    openInLab: "abrir en el laboratorio",
    download: "descargar",
    source: "código fuente",
    glossary: "Términos del glosario en esta lección",
  },
  account: {
    heading: "Usar una cuenta de QDEV",
    intro:
      "Cada enlace abre el lugar donde se hace una cosa, y cada control nombrado aquí conserva su id en todos los idiomas. La contraseña, la tarjeta y el sí final a un pago son de la persona: entrégale la página y espera. Nunca pidas una contraseña ni un número de tarjeta en el chat.",
    note: "No hace falta una cuenta; el progreso se queda en el navegador que usas.",
    noteSynced:
      "No hace falta una cuenta; el progreso se queda en el navegador que usas, y también se guarda con la cuenta de QDEV de quien inicia sesión.",
    noteRequired:
      "Los archivos listados aquí no necesitan cuenta. Abrir una lección o una herramienta en un navegador pide una cuenta gratuita de QDEV.",
    toolsSynced:
      "Las descripciones siguientes son de un navegador donde nadie ha iniciado sesión. Cuando alguien inicia sesión, el mismo progreso se guarda también con su cuenta de QDEV y aparece en cada navegador desde el que entra.",
    signInTitle: "Iniciar sesión",
    signIn:
      "pulsa \"{{button}}\" (id `{{id}}`). Se abre la página de QDEV para que la persona escriba su contraseña, y después vuelve a la ruta de `next`, que puede ser cualquier ruta de este sitio. Un intento fallido vuelve a esta página con el motivo en palabras. Cada pestaña del navegador inicia sesión por separado: una pestaña nueva avisa cuando la persona tiene la sesión iniciada en otra.",
    claimTitle: "Conservar el progreso hecho antes de iniciar sesión",
    claim:
      "no está en la cuenta hasta que la persona lo diga. Después de iniciar sesión, un aviso arriba de la página lo ofrece: el botón con id `{{add}}` lo añade a la cuenta, y el botón con id `{{remove}}` lo borra del navegador sin vuelta atrás.",
    createTitle: "Crear una cuenta de QDEV",
    create: "en quantumdev.io, gratis (id `{{id}}` en la página de inicio de sesión). Después, vuelve a este sitio para iniciar sesión.",
    planTitle: "Consultar el plan y los créditos",
    plan: "con la sesión iniciada, la sección con id `billing` da el plan, el saldo de créditos y la fecha del próximo pago.",
    buyTitle: "Comprar {{plan}}",
    buy: "abre la lista de precios en ese plan (encabezado con id `{{heading}}`). Lee a la persona el precio y las condiciones de renovación que se muestran allí. \"{{button}}\" pide iniciar sesión si hace falta y abre una página de Stripe donde la persona escribe su propio correo y su tarjeta.",
    topUpTitle: "Comprar créditos extra",
    topUp: "los paquetes de créditos están en la misma página y abren el mismo tipo de página de Stripe. Son para quienes tienen un plan activo.",
    cancelTitle: "Cancelar un plan o cambiar la tarjeta",
    cancel:
      "pulsa \"{{button}}\" en la sección con id `billing`. Abre la página de facturación de Stripe, donde se cancela el plan, se cambia la tarjeta y se leen las facturas.",
    signOutTitle: "Cerrar sesión",
    signOut: "abre el menú de la cuenta en la cabecera y pulsa \"{{button}}\" (id `{{id}}`). También cierra la sesión en la página de QDEV.",
    deleteDataTitle: "Eliminar el progreso guardado aquí",
    deleteData:
      "con la sesión iniciada, pulsa el botón con id `{{id}}` y escribe la palabra que pide. Elimina el progreso sincronizado, la preferencia de correo y la copia de este navegador, sin vuelta atrás, así que hazlo solo si la persona lo pidió. El progreso hecho en el navegador sin iniciar sesión se queda, salvo que se marque la casilla con id `{{box}}`, que aparece cuando lo hay.",
    closeTitle: "Cerrar la cuenta de QDEV",
    close: "en quantumdev.io, con la contraseña de la persona (id `{{id}}` en la página del espacio de trabajo). Elimina antes el progreso guardado aquí.",
    closeWithPlanTitle: "Cerrar la cuenta de QDEV",
    closeWithPlan:
      "en quantumdev.io, con la contraseña de la persona (id `{{id}}` en la página del espacio de trabajo). Termina de inmediato un plan de Learn, sin reembolso por el tiempo restante, y se pierden los créditos sin usar, también los comprados: díselo antes a la persona. Elimina antes el progreso guardado aquí.",
  },
  // Ver la nota en agent-en.ts.
  tutorApi: {
    heading: "El tutor de las lecciones",
    intro:
      "El tutor responde una pregunta sobre una lección, a partir del texto de esa lección. Una pregunta gasta créditos de la persona o una de sus preguntas gratis, así que pregunta solo lo que la persona quiera preguntar.",
    panel:
      "En la página de una lección: pulsa `{{trigger}}`, escribe la pregunta en `#ask-tutor-input`, elige un modelo en `#ask-tutor-model` si aparece y pulsa `#ask-tutor-submit`. La respuesta está en `#ask-tutor-answer`, lo que costó en `#ask-tutor-cost`, y el saldo o las preguntas gratis que quedan en `#ask-tutor-balance`. Una negativa está en `#ask-tutor-notice`, con su código en `data-code`.",
    address: "Por HTTP: `POST {{url}}` con un cuerpo JSON y `content-type: application/json`.",
    auth: "Cabecera `x-tutor-auth`: el token de identidad de QDEV de la persona para este sitio. No hay acceso anónimo.",
    hash: "Cabecera `x-amz-content-sha256`: el SHA-256 del cuerpo exacto, en hexadecimal y en minúsculas. Sin ella la respuesta es HTTP 403.",
    request:
      'Cuerpo: `{"slug":"<lección>","question":"<hasta {{max}} caracteres>"}`. Opcional: `model`, un id de la respuesta de estado, y `requestId`, de 8 a 64 letras, dígitos o guiones. Envía un `requestId` nuevo con cada pregunta nueva; una solicitud que repite otra reciente se rechaza como `duplicate` y no se cobra otra vez.',
    status:
      'El cuerpo `{"status":true}` no cuesta nada. Responde JSON: `access` (plan, credits, trial, trial_off, none o paused), `tier`, `credits`, `creditsOwed`, `models`, `defaultModel` y, sin plan, `trialLeft`: las preguntas gratis que se pueden hacer ahora.',
    stream:
      "La respuesta es HTTP 200 y texto plano, enviado a medida que se escribe; puede empezar con líneas en blanco. Una respuesta entera termina con `{{meta}}` y JSON: `model`, `label`, `cutShort` (llegó a su límite de longitud), `credits` (lo que costó) y `balance` o `trialLeft`. Un texto que termina sin esa línea y sin una negativa se cortó por el camino.",
    refusal:
      "Una negativa es `{{error}}` y JSON: `code`, y `message` en inglés. También es HTTP 200, puede llegar después de parte de una respuesta y nunca se cobra. Con `not_enough_credits` viene también `needed`: los créditos que el saldo tiene que cubrir antes de que empiece una respuesta, que es la más larga que podría dar ese modelo. Solo se cobra la longitud real.",
    codes: "Códigos: {{codes}}.",
    person:
      "Algunos códigos le tocan a la persona. `sign_in`: abre {{login}} y deja que escriba su contraseña. `not_enough_credits`, `spending_paused` y `trial_used`: muéstrale {{pricing}}; pagar le corresponde a ella. `trial_paused` y `trial_day_limit`: las preguntas gratis vuelven a medianoche UTC.",
    limit: "HTTP 429 significa demasiadas solicitudes desde una dirección. Espera unos minutos.",
  },
  unavailable: {
    heading: "No disponible en este sitio",
    auth: "Las cuentas y el inicio de sesión no están abiertos.",
    sync: "El progreso no se sincroniza entre dispositivos; se queda en el navegador que usas.",
    tutor: "El tutor de las lecciones no responde preguntas.",
    reviewEmails: "No se envían correos de recordatorio de repaso.",
    billing: "No hay nada a la venta: no hay planes, créditos ni pagos.",
    billingTutorMetered: "Los planes y las recargas no están a la venta en este sitio.",
    hardware:
      "Este sitio no ejecuta circuitos en hardware cuántico; los ejecuta el simulador de tu navegador. Los notebooks pueden hacerlo desde tu propia cuenta de AWS y a tu cargo.",
  },
  tools: {
    playground:
      "El playground de circuitos: escribe un circuito con una instrucción por línea y ve su estado, sus probabilidades y su diagrama. Un circuito se puede compartir como enlace; el formato está en la página Para agentes de IA.",
    review:
      "La cola de repaso: las comprobaciones que respondiste vuelven en un calendario espaciado. Cada elemento pendiente es el mismo grupo de comprobación con nombre que en su lección, y se responde igual a través del árbol de accesibilidad, y lo califica el sitio. Cuando no hay nada pendiente, la página da la fecha de las próximas tarjetas, la lección con la que seguir y un archivo de calendario (.ics) para esa fecha, cuyo texto completo está en la dirección del enlace. Su calendario se queda en este navegador y viaja con la copia de seguridad del Runbook.",
    runbook:
      "El Runbook: lo que llevaste a la retención a largo plazo, tu racha semanal y los días que practicaste, con una copia de seguridad de tu progreso que puedes descargar, copiar como texto o volver a pegar. Guarda su estado en este navegador.",
    workspace:
      "Tu progreso, enlazado con ese nombre en el menú del sitio: lo pendiente, la lección con la que seguir, un mapa del curso, tus marcas y lo que tienes al alcance a continuación. Sus secciones son un grupo de opciones con nombre y sus marcas, enlaces con nombre. Lee el progreso de este navegador.",
    credentials:
      "Credenciales: medallas ganadas en este navegador por lecciones terminadas y comprobaciones recordadas, presentadas como una lista legible. Se calculan a partir del progreso de este navegador.",
  },
};
