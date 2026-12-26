import type { Locale } from "@/i18n/types";
import type { SectionSlug } from "@/lib/glossary";

/**
 * The questions at the end of each module.
 *
 * Every question exists to change its module, so each one carries `improves`:
 * what someone would do with the answers. Write that line first. If it is hard
 * to write, the question is not worth a learner's time.
 *
 * Rules for an edit:
 *  - An id is what stored answers are counted under. Never reuse one, and give
 *    a question whose meaning changes a new id. Fixing a typo keeps the id.
 *  - 2 or 3 questions a module, one pick each, 3 to 6 options. Include an
 *    option for the learner who had no trouble.
 *  - Name what is on the page (a section, an exercise, a notebook). When the
 *    lesson changes, read its questions again.
 *  - Then run `npm run gen:feedback`. It writes the copy the endpoint checks
 *    answers against (lambda/feedback/questions.json), and a test fails until
 *    the two match.
 *
 * This module is read on the server only: the lesson page hands the form the
 * two languages without `improves` (feedbackFor).
 */

type Text = Record<Locale, string>;

interface FeedbackOption {
  id: string;
  text: Text;
}

export interface FeedbackQuestion {
  id: string;
  text: Text;
  options: FeedbackOption[];
  /** What the answers would change in the module. For us; never shown to a learner. */
  improves: string;
}

/** One question as the form gets it, in one language. */
export interface FormQuestion {
  id: string;
  text: string;
  options: { id: string; text: string }[];
}

export type FormQuestions = Record<Locale, FormQuestion[]>;

const opt = (id: string, en: string, es: string): FeedbackOption => ({ id, text: { en, es } });

export const MODULE_FEEDBACK: Record<SectionSlug, FeedbackQuestion[]> = {
  "00-linear-algebra": [
    {
      id: "linalg-second-explanation",
      text: {
        en: "Which topic needs one more worked example?",
        es: "¿Qué tema necesita un ejemplo resuelto más?",
      },
      options: [
        opt("elimination", "Solving 2 equations by elimination", "Resolver 2 ecuaciones por eliminación"),
        opt("shapes", "Which shapes can be added or multiplied", "Qué formas se pueden sumar o multiplicar"),
        opt("order", "Why A @ B and B @ A differ", "Por qué A @ B y B @ A son distintos"),
        opt("transpose", "Why (A @ B).T flips the order", "Por qué (A @ B).T invierte el orden"),
        opt("none", "None of them", "Ninguno"),
      ],
      improves: "Add a worked example to the topic picked most.",
    },
    {
      id: "linalg-notebook-time",
      text: {
        en: "This module says to allow 45 to 75 minutes for each notebook. How long did yours take?",
        es: "Este módulo dice que reserves de 45 a 75 minutos por cuaderno. ¿Cuánto tardaste?",
      },
      options: [
        opt("under", "Less than 45 minutes", "Menos de 45 minutos"),
        opt("within", "45 to 75 minutes", "De 45 a 75 minutos"),
        opt("over", "More than 75 minutes", "Más de 75 minutos"),
        opt("unfinished", "I started one and did not finish it", "Empecé uno y no lo terminé"),
        opt("unopened", "I have not opened one", "No he abierto ninguno"),
      ],
      improves: "Correct the stated time, or split the exercises if most people run over or stop partway.",
    },
    {
      id: "linalg-starting-level",
      text: {
        en: "Did this module start at the right level for you?",
        es: "¿Este módulo empezó en el nivel adecuado para ti?",
      },
      options: [
        opt("right", "Yes", "Sí"),
        opt("known", "I knew most of it already", "Ya sabía la mayor parte"),
        opt("algebra", "I needed more algebra first", "Necesitaba más álgebra antes"),
        opt("python", "I needed more Python first", "Necesitaba más Python antes"),
      ],
      improves: "Reword the \"Who should skip this module\" list, or add an algebra or Python warm-up before it.",
    },
  ],

  "00-prereqs": [
    {
      id: "prereqs-read-twice",
      text: {
        en: "Which part did you have to read more than once?",
        es: "¿Qué parte tuviste que leer más de una vez?",
      },
      options: [
        opt("unitary", "Inner products and unitary matrices", "Productos internos y matrices unitarias"),
        opt("probability", "Probability and expectation values", "Probabilidad y valores esperados"),
        opt("complex", "Complex numbers and phase", "Números complejos y fase"),
        opt("dirac", "Dirac notation", "Notación de Dirac"),
        opt("bloch", "The Bloch sphere", "La esfera de Bloch"),
        opt("none", "None of them", "Ninguna"),
      ],
      improves: "Rewrite the section picked most, and check its notebook covers the same step.",
    },
    {
      id: "prereqs-amplitudes",
      text: {
        en: "What helped you most to understand a qubit's 2 amplitudes?",
        es: "¿Qué te ayudó más a entender las 2 amplitudes de un cúbit?",
      },
      options: [
        opt("coin", "The spinning coin", "La moneda que gira"),
        opt("code", "The NumPy code", "El código de NumPy"),
        opt("formula", "The formula", "La fórmula"),
        opt("sphere", "The Bloch sphere", "La esfera de Bloch"),
        opt("not-yet", "I do not understand them yet", "Todavía no las entiendo"),
      ],
      improves: "Put the explanation picked most first in section 4, and add another if many do not understand them yet.",
    },
    {
      id: "prereqs-placement-quiz",
      text: {
        en: "How did the 10-question Placement Quiz go?",
        es: "¿Cómo te fue en el cuestionario de ubicación de 10 preguntas?",
      },
      options: [
        opt("ready", "7 or more right", "7 o más correctas"),
        opt("under", "Fewer than 7 right", "Menos de 7 correctas"),
        opt("skipped", "I skipped it", "Me lo salté"),
      ],
      improves: "Add practice on what people miss if many finish under 7. Move the quiz higher if most skip it.",
    },
  ],

  "01-foundations": [
    {
      id: "foundations-unclear",
      text: {
        en: "Which idea is still unclear?",
        es: "¿Qué idea sigue sin estar clara?",
      },
      options: [
        opt("phase", "Global phase and relative phase", "Fase global y fase relativa"),
        opt("rotations", "Gates as rotations of the Bloch sphere", "Las puertas como rotaciones de la esfera de Bloch"),
        opt("cnot", "What CNOT does when its control is in superposition", "Qué hace CNOT cuando su control está en superposición"),
        opt("entanglement", "Why matching results alone do not prove entanglement", "Por qué obtener resultados iguales no basta para probar el entrelazamiento"),
        opt("none", "None of them", "Ninguna"),
      ],
      improves: "Rewrite that section and add a check to it.",
    },
    {
      id: "foundations-circuits",
      text: {
        en: "Where did you get stuck in \"Build and debug entangled states\"?",
        es: "¿Dónde te atascaste en «Construye y depura estados entrelazados»?",
      },
      options: [
        opt("psi-plus", "Building |Ψ+⟩, where the 2 qubits always disagree", "Al construir |Ψ+⟩, donde los 2 cúbits siempre difieren"),
        opt("debug", "Finding the bug in someone else's circuit", "Al encontrar el error en un circuito ajeno"),
        opt("ghz-code", "Writing the GHZ circuit in Braket Python", "Al escribir el circuito GHZ en Python de Braket"),
        opt("none", "I did not get stuck", "No me atasqué"),
        opt("skipped", "I skipped those exercises", "Me salté esos ejercicios"),
      ],
      improves: "Rewrite the hints on that exercise, or add an easier one before it.",
    },
    {
      id: "foundations-write-alone",
      text: {
        en: "Could you write a 2-qubit circuit in Braket Python now?",
        es: "¿Podrías escribir ahora un circuito de 2 cúbits en Python de Braket?",
      },
      options: [
        opt("alone", "Yes, without looking anything up", "Sí, sin consultar nada"),
        opt("with-lesson", "Yes, with the lesson open", "Sí, con la lección abierta"),
        opt("no", "Not yet", "Todavía no"),
      ],
      improves: "Add code practice before notebook 1 if many cannot write one yet.",
    },
  ],

  "02-hardware": [
    {
      id: "hardware-choosing",
      text: {
        en: "If you had to choose a machine for a circuit today, which step would be hardest?",
        es: "Si hoy tuvieras que elegir una máquina para un circuito, ¿qué paso sería el más difícil?",
      },
      options: [
        opt("specs", "Reading a device's specifications", "Leer las especificaciones de un dispositivo"),
        opt("noise", "Judging how much noise the circuit can take", "Estimar cuánto ruido soporta el circuito"),
        opt("swaps", "Counting the extra SWAP gates", "Contar las puertas SWAP adicionales"),
        opt("cost", "Estimating the bill", "Estimar el costo"),
        opt("none", "None, I could choose one", "Ninguno, podría elegir una"),
      ],
      improves: "Add a worked choice of machine that spends its time on that step.",
    },
    {
      id: "hardware-cost-estimates",
      text: {
        en: "How did the 5 cost estimates go?",
        es: "¿Cómo te fue con las 5 estimaciones de costo?",
      },
      options: [
        opt("right", "I got most of them right", "Acerté la mayoría"),
        opt("fees", "I mixed up the task fee and the shot price", "Confundí la tarifa por tarea con el precio por disparo"),
        opt("tasks", "I miscounted the tasks", "Conté mal las tareas"),
        opt("too-many", "There were too many of them", "Había demasiadas"),
        opt("skipped", "I skipped them", "Me las salté"),
      ],
      improves: "Explain the mistake picked most just before the first estimate, or cut estimates if there are too many.",
    },
    {
      id: "hardware-first-addition",
      text: {
        en: "This module uses simulators only. What should we add first?",
        es: "Este módulo usa solo simuladores. ¿Qué deberíamos añadir primero?",
      },
      options: [
        opt("results", "Real machine results next to the simulated ones", "Resultados de una máquina real junto a los simulados"),
        opt("walkthrough", "A recorded run, from the code to the bill", "Una ejecución grabada, del código a la factura"),
        opt("own-account", "Steps to run it in my own AWS account", "Pasos para ejecutarlo en mi propia cuenta de AWS"),
        opt("nothing", "Nothing, simulators were enough", "Nada, los simuladores bastaron"),
      ],
      improves: "Build the one picked most.",
    },
  ],

  "03-algorithms": [
    {
      id: "algorithms-explain",
      text: {
        en: "Which algorithm would you find hardest to explain to a coworker?",
        es: "¿Qué algoritmo te costaría más explicar a un colega?",
      },
      options: [
        opt("deutsch-jozsa", "Deutsch-Jozsa", "Deutsch-Jozsa"),
        opt("grover", "Grover's search", "La búsqueda de Grover"),
        opt("qft", "The quantum Fourier transform", "La transformada cuántica de Fourier"),
        opt("phase-estimation", "Phase estimation", "La estimación de fase"),
        opt("qaoa", "QAOA", "QAOA"),
        opt("none", "None, I could explain all 5", "Ninguno, podría explicar los 5"),
      ],
      improves: "Rework that section. Phase estimation is the only one of the 5 with no widget on the page, so build one if it leads.",
    },
    {
      id: "algorithms-kickback",
      text: {
        en: "When did phase kickback make sense to you?",
        es: "¿Cuándo entendiste el retroceso de fase?",
      },
      options: [
        opt("first-read", "When I first read about it", "La primera vez que lo leí"),
        opt("exercises", "After the exercises that prepare |−⟩", "Después de los ejercicios que preparan |−⟩"),
        opt("later", "Later, in Deutsch-Jozsa or Grover", "Más tarde, en Deutsch-Jozsa o Grover"),
        opt("not-yet", "It does not make sense yet", "Todavía no lo entiendo"),
      ],
      improves: "Move the explanation to where it works, or add a step by step version if many still do not follow it.",
    },
    {
      id: "algorithms-notebooks",
      text: {
        en: "How far did you get in the 6 notebooks?",
        es: "¿Hasta dónde llegaste en los 6 cuadernos?",
      },
      options: [
        opt("all", "I finished all 6", "Terminé los 6"),
        opt("early", "I stopped at Deutsch-Jozsa or Grover", "Paré en Deutsch-Jozsa o Grover"),
        opt("middle", "I stopped at the Fourier transform or phase estimation", "Paré en la transformada de Fourier o la estimación de fase"),
        opt("late", "I stopped at QAOA or amplitude estimation", "Paré en QAOA o la estimación de amplitud"),
        opt("unopened", "I have not opened one", "No he abierto ninguno"),
      ],
      improves: "Shorten or split the notebooks where most people stop.",
    },
  ],

  "04-quantum-ml": [
    {
      id: "qml-hardest-step",
      text: {
        en: "Which step would be hardest with your own data?",
        es: "¿Qué paso sería el más difícil con tus propios datos?",
      },
      options: [
        opt("encoding", "Choosing an encoding", "Elegir una codificación"),
        opt("circuit", "Designing the circuit", "Diseñar el circuito"),
        opt("gradients", "Computing gradients with the parameter-shift rule", "Calcular gradientes con la regla de parameter-shift"),
        opt("kernel", "Choosing between a kernel and a trained circuit", "Elegir entre un kernel y un circuito entrenado"),
        opt("plateau", "Telling a barren plateau from an ordinary stall", "Distinguir una meseta estéril de un estancamiento común"),
        opt("none", "None of them", "Ninguno"),
      ],
      improves: "Add a worked example of that step on a small real dataset.",
    },
    {
      id: "qml-background",
      text: {
        en: "How much machine learning did you know before this module?",
        es: "¿Cuánto aprendizaje automático sabías antes de este módulo?",
      },
      options: [
        opt("trained", "I had trained models, SVMs included", "Había entrenado modelos, incluidas las SVM"),
        opt("some", "I knew loss and gradient descent, but not SVMs", "Conocía la pérdida y el descenso de gradiente, pero no las SVM"),
        opt("little", "Little or none", "Poco o nada"),
      ],
      improves: "Add a short machine learning primer if most people arrive without what the module asks for.",
    },
    {
      id: "qml-fit",
      text: {
        en: "Can you tell whether quantum machine learning suits a problem you have?",
        es: "¿Puedes decir si el aprendizaje automático cuántico sirve para un problema que tienes?",
      },
      options: [
        opt("suits", "Yes, and it does", "Sí, y sirve"),
        opt("classical", "Yes, and a classical model is the better choice", "Sí, y un modelo clásico es mejor opción"),
        opt("example", "No, I need to see an example with real data", "No, necesito ver un ejemplo con datos reales"),
        opt("no-problem", "I do not have a problem in mind", "No tengo un problema en mente"),
      ],
      improves: "Add a comparison with a classical model on real data if many need an example.",
    },
  ],

  "05-quantum-chemistry": [
    {
      id: "chemistry-hardest-part",
      text: {
        en: "Which part was hardest to follow?",
        es: "¿Qué parte fue la más difícil de seguir?",
      },
      options: [
        opt("second-quantization", "Second quantization", "La segunda cuantización"),
        opt("jordan-wigner", "The Z-string in Jordan-Wigner", "La cadena de Z en Jordan-Wigner"),
        opt("tapering", "Reducing H2 from 4 qubits to 1", "Reducir H2 de 4 qubits a 1"),
        opt("ansatz", "Choosing an ansatz", "Elegir un ansatz"),
        opt("active-space", "Choosing an active space", "Elegir un espacio activo"),
        opt("none", "I followed all of it", "Pude seguirlo todo"),
      ],
      improves: "Rewrite that section with one more step between the idea and the equation.",
    },
    {
      id: "chemistry-background",
      text: {
        en: "Which background did you need more of?",
        es: "¿Qué conocimientos previos te hicieron falta?",
      },
      options: [
        opt("chemistry", "Basic chemistry, such as orbitals and bonds", "Química básica, como orbitales y enlaces"),
        opt("eigenvalues", "Eigenvalues and Hermitian matrices", "Valores propios y matrices hermíticas"),
        opt("algorithms", "Phase estimation and variational circuits", "Estimación de fase y circuitos variacionales"),
        opt("none", "None", "Ninguno"),
      ],
      improves: "Add a short primer on it, or link the lesson that teaches it where it is first used.",
    },
    {
      id: "chemistry-next-example",
      text: {
        en: "Which example should come after H2?",
        es: "¿Qué ejemplo debería venir después de H2?",
      },
      options: [
        opt("lih", "LiH, worked step by step", "LiH, resuelto paso a paso"),
        opt("drug", "A drug binding to a protein", "Un fármaco que se une a una proteína"),
        opt("material", "A catalyst or a battery material", "Un catalizador o un material para baterías"),
        opt("classical", "H2 again, next to a classical method", "H2 otra vez, junto a un método clásico"),
      ],
      improves: "Write that example next.",
    },
  ],

  "06-hybrid-jobs": [
    {
      id: "jobs-real-job",
      text: {
        en: "What would stop you from submitting a real job this week?",
        es: "¿Qué te impediría enviar un job real esta semana?",
      },
      options: [
        opt("account", "Setting up an AWS account and permissions", "Configurar una cuenta de AWS y sus permisos"),
        opt("script", "Writing the entry-point script", "Escribir el script de entrada"),
        opt("cost", "Not knowing what it would cost", "No saber cuánto costaría"),
        opt("no-need", "I have nothing that needs one", "No tengo nada que lo necesite"),
        opt("nothing", "Nothing", "Nada"),
      ],
      improves: "Write a step by step guide for the obstacle picked most.",
    },
    {
      id: "jobs-simulated-to-real",
      text: {
        en: "What is still unclear about going from a simulated job to a real one?",
        es: "¿Qué sigue sin estar claro al pasar de un job simulado a uno real?",
      },
      options: [
        opt("switch", "What the RUN_ON_AWS switch changes", "Qué cambia el interruptor RUN_ON_AWS"),
        opt("queue", "How the queue and priority access work", "Cómo funcionan la cola y el acceso prioritario"),
        opt("outputs", "Where results, metrics and logs go", "Dónde quedan los resultados, las métricas y los registros"),
        opt("bill", "What the instance and the tasks each cost", "Cuánto cuestan la instancia y las tareas"),
        opt("nothing", "Nothing", "Nada"),
      ],
      improves: "Add a side by side of a simulated and a real job that covers that point.",
    },
    {
      id: "jobs-limits",
      text: {
        en: "Which of the 3 cost controls could you not set up yet?",
        es: "¿Cuál de los 3 controles de costo todavía no podrías configurar?",
      },
      options: [
        opt("time", "The cap on run time", "El tope de tiempo de ejecución"),
        opt("tasks", "The task counter in the script", "El contador de tareas en el script"),
        opt("spending", "The Braket spending limit on a QPU", "El límite de gasto de Braket en una QPU"),
        opt("none", "I could set up all 3", "Podría configurar los 3"),
      ],
      improves: "Add an example to copy for that control.",
    },
  ],
};

/** A module's questions as the form shows them, in both languages, without `improves`. */
export function feedbackFor(slug: string): FormQuestions | null {
  const questions = (MODULE_FEEDBACK as Record<string, FeedbackQuestion[] | undefined>)[slug];
  if (!questions) return null;
  const inLocale = (locale: Locale): FormQuestion[] =>
    questions.map((q) => ({
      id: q.id,
      text: q.text[locale],
      options: q.options.map((o) => ({ id: o.id, text: o.text[locale] })),
    }));
  return { en: inLocale("en"), es: inLocale("es") };
}
