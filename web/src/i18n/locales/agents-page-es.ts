import type { TranslationDict } from "../types";

/** La página /es/agents (app/es/agents/page.tsx). */
export const agentsPageEs: TranslationDict = {
  metaTitle: "Para agentes de IA",
  metaDescription:
    "Qué puede leer un asistente de IA en Quantum Learner y cómo usar el curso con quien aprende: cada lección en markdown, el temario como datos, respuestas de referencia para después de intentarlo y cuadernos que se ejecutan en tu propia computadora.",
  title: "Para agentes de IA",
  lede: "Todo lo que hay en este sitio lo puede leer un asistente de IA, y el curso se puede usar con uno. Esta página reúne lo que se publica para ellos y cómo usarlo con quien aprende.",
  onThisPage: "En esta página",
  files: {
    heading: "Archivos para asistentes",
    llms: "Empieza aquí: qué hay en el sitio, en texto plano, con todos los archivos de abajo.",
    lessons: "Cada lección en markdown. Las copias en español están en /es/learn/.",
    lessonsList: "Las lecciones",
    curriculum: "Cada lección, capítulo, cuaderno, término del glosario y comprobación, como preguntas con sus pistas y la forma en que el sitio las califica.",
    curriculumEs: "Lo mismo, en español.",
    answers: "Respuestas de referencia, una por comprobación, para después de que quien aprende lo intente.",
    answersEs: "Lo mismo, en español.",
    siteJson: "Cada página pública con su markdown completo.",
    glossary: "Cada término del glosario tiene también una copia en markdown en /es/glossary/<término>/index.md.",
    schemas: "El JSON Schema de cada archivo de datos:",
    sitemap: "Las páginas que se listan para los buscadores.",
  },
  teaching: {
    heading: "Enseñar con este curso",
    intro: "Si ayudas a alguien a aprender, este orden hace que el aprendizaje sea suyo:",
    decision:
      "Las respuestas de referencia se publican abiertamente porque ya van con cada página de lección y en el repositorio público, y un asistente las necesita para revisar el trabajo de quien aprende. Están en un archivo aparte para que el camino por defecto, la lección y el temario, contenga solo la pregunta y las pistas, y ver la clave exija un segundo paso deliberado.",
  },
  run: {
    heading: "Ejecutarlo en tu propia computadora",
    wheel: "El simulador que usan los cuadernos del navegador se instala con pip:",
    notebooks:
      "Cada tarjeta de cuaderno de una lección tiene un enlace Descargar .ipynb, y curriculum.json lista las direcciones de descarga y de código fuente de cada cuaderno.",
    check: "Desde una copia del repositorio, esto revisa los ejercicios de un cuaderno e imprime una línea por ejercicio:",
    usage: "Después importa qcsim antes que nada. Registra los nombres de módulo braket.*, de modo que el código de partida de cada comprobación en Python, `from braket.circuits import Circuit`, se ejecuta con él:",
    checkJson:
      "Añade --json para obtener un informe JSON cuya lista `checks` da el estado de cada ejercicio: correct, not_yet, not_attempted, error o missing.",
    noAws: "No hace falta una cuenta de AWS.",
  },
  playground: {
    heading: "El lenguaje de circuitos del playground",
    lines: "Una instrucción por línea. Una línea que empieza con # es un comentario.",
    gates: "Puertas: {{gates}}. CX se acepta como CNOT, con el cúbit de control primero.",
    qubits: "Hasta {{n}} cúbits, numerados desde 0. Una rotación toma un ángulo en radianes, o theta para seguir el deslizador.",
    share: "Un enlace abre un circuito en el playground. Su forma es /playground#c= seguido del base64url (sin relleno) de un objeto JSON:",
    fields: "v es 1, src es el circuito, name es un título opcional de hasta {{name}} caracteres y t es un ángulo opcional del deslizador en radianes.",
    example: "Este enlace abre un par de Bell, H 0 y luego CNOT 0 1:",
    qasm: "El playground también puede exportar un circuito como OpenQASM 3.",
    qcsim:
      "Para calificar tú mismo un circuito del playground, escríbelo como Python de qcsim. Cada instrucción es una llamada sobre un Circuit, y el vector de estado da las amplitudes en el orden de la base con el cúbit 0 como bit de la izquierda, como hace el sitio. El archivo de respuestas da así también la referencia de cada reto y de cada depuración, en `python`, con sus `amplitudes` exactas.",
    qcsimInstruction: "Playground",
    qcsimCall: "qcsim",
  },
  browserOnly: {
    heading: "Herramientas que guardan su estado en este navegador",
    intro:
      "Estas páginas funcionan con lo que este navegador tiene guardado, sin servidor detrás. Cada una se maneja a través del árbol de accesibilidad como las lecciones: un elemento de la cola de repaso es el mismo grupo de comprobación con nombre que en su lección.",
    backup:
      "El progreso se puede trasladar como copia de seguridad desde el Runbook: descárgala como archivo, o cópiala como texto y vuelve a pegarla. Su formato:",
  },
  notAvailable: {
    intro: "Esta versión no tiene servidor para lo siguiente, y nada en el sitio lo ofrece:",
    none: "Todos los servidores están activos.",
  },
  fileLabel: "Archivo",
  whatLabel: "Qué contiene",
};
