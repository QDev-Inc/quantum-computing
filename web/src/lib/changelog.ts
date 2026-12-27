import type { SectionSlug } from "@/lib/glossary";

/**
 * The learner-facing record of what changed in Quantum Learner.
 *
 * English is canonical and carries the structure; changelog-es.ts holds the
 * Spanish twin, keyed by entry id. Two rules this file exists to hold:
 *
 *  - `shipped` means VISIBLE TO A LEARNER IN PRODUCTION, not merged. For web
 *    changes the two coincide (Amplify deploys from main); for the Lambdas they
 *    do not. No test can check this — the field name is the whole enforcement.
 *  - Never announce a surface the deployed system does not expose. The repo is
 *    public and this page is indexed, so an entry here is a rule 13 claim with
 *    SEO reach. The ban list lives in __tests__/_support/changelog-ban-list.ts
 *    and is run over three surfaces: these strings, the rendered page in both
 *    locales, and the page's metadata export.
 *
 * The record is forward-only. It begins at its first entry and makes no claim
 * about anything before that date; the page's lede says so.
 */

/** new = new stuff · improved = refinements · fixed = fixes */
export type ChangeKind = "new" | "improved" | "fixed";

export interface ChangeEntry {
  /**
   * Stable, URL-safe, NEVER reused or renamed: `/changelog#<id>` is a permanent
   * deep link and the Spanish twin is keyed by it. Convention: the ship date,
   * then a short slug.
   *
   * Note the id begins with a digit. That is a valid HTML id and a valid URL
   * fragment, but an INVALID bare CSS selector — reach these elements with
   * getElementById, never querySelector("#" + id).
   */
  id: string;
  /** ISO yyyy-mm-dd. See the note above — production, not merge. */
  shipped: string;
  kind: ChangeKind;
  /** One line, learner voice. No PR numbers, no file paths, no jargon. */
  title: string;
  /** One to three sentences: what changed, and what it means for them. */
  body: string;
  /** Optional internal route to go and see it. Must start with "/". */
  href?: string;
  /** Optional curriculum section, reusing the glossary's slug union. */
  section?: SectionSlug;
}

/** Entry ids are permanent deep links, so their shape is pinned by a test. */
export const ENTRY_ID_PATTERN = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/;

/** Newest first, as authored. A test asserts the ordering. */
export const CHANGELOG: readonly ChangeEntry[] = [
  {
    id: "2026-12-27-put-it-to-work",
    shipped: "2026-12-27",
    kind: "new",
    title: "Three lessons end with a job to do, and the site marks it",
    body: "Computing Foundations, Hardware and Hybrid Jobs each gain a chapter called Put it to work. In each one a colleague sends a request. One has a circuit that does not do what its README says, one has to choose between three machines on a budget, and one has a job that ran up a bill. You repair the circuit, plan the run or fix the script in a notebook that checks it, then answer questions about the figures and the decision. Once you have answered them all, you can open one full reply.",
    href: "/learn/01-foundations#put-it-to-work",
  },
  {
    id: "2026-12-27-links-to-chapters",
    shipped: "2026-12-27",
    kind: "fixed",
    title: "Links to a chapter open it in either language",
    body: "A link to a chapter now opens that chapter whether it was copied from the English or the Spanish lesson, and whichever language you read in. When you come back to a finished quiz, Resume takes you to your last result, and in a quiz you had not finished it takes you to the question you were on.",
    href: "/learn/00-prereqs",
  },
  {
    id: "2026-12-27-questions-are-marked",
    shipped: "2026-12-27",
    kind: "improved",
    title: "Every question is now marked, and the placement quiz says where to start",
    body: "In quizzes and recall cards you pick an answer or type a number, and the site tells you whether it is right, why, and which chapter to read again. The placement quiz gives a score out of ten and either sends you to Computing Foundations or lists the chapters to read first. Written answers and rating yourself are gone, and your review schedule carries over.",
    href: "/learn/00-prereqs",
    section: "00-prereqs",
  },
  {
    id: "2026-12-26-lesson-length-and-practice",
    shipped: "2026-12-26",
    kind: "improved",
    title: "Lessons say how long they take, what comes next and where to practice",
    body: "Each lesson now shows about how many minutes it takes, then about how many are left as you mark chapters read, and the button at the end of a chapter names the next one. A chapter links the notebooks that practice it, with their number of exercises and a rough time. The first mention of a term from another lesson links to its glossary page.",
    href: "/learn/01-foundations",
  },
  {
    id: "2026-12-26-lesson-chapters-on-phones",
    shipped: "2026-12-26",
    kind: "improved",
    title: "More room for the text on a phone, and Linear Algebra's quiz in its place",
    body: "While you read a chapter on a phone or in a short window, its heading now takes one line instead of up to four, and closed chapters show their minutes. In Linear Algebra, Check yourself comes right after the concepts instead of after the references. The chapters you had already marked read stay marked.",
    href: "/learn/00-linear-algebra",
    section: "00-linear-algebra",
  },
  {
    id: "2026-12-26-find-your-way",
    shipped: "2026-12-26",
    kind: "new",
    title: "Find where to start, and what to do next when you come back",
    body: "The home page has a Where to start block: three lines about what you can already do, each with the lesson to begin at, and a link to the placement quiz. When you return, the home page puts due review cards first, then the lesson and chapter you were in, or the next lesson once one is finished. When nothing is due, Review gives the date of your next cards and a reminder for that day you can add to your own calendar, with no account. The medals on Credentials open their lessons.",
    href: "/#where-to-start",
  },
  {
    id: "2026-12-26-menu-and-glossary-links",
    shipped: "2026-12-26",
    kind: "improved",
    title: "Lessons, glossary and your progress are in the menu, and phones get more room to read",
    body: "The menu at the top now has Lessons, Glossary and Your progress, a page with what is due, what comes next and what you have retained. On a phone, only the top bar stays on screen as you scroll, and the button that opens the list of lessons sits in that bar instead of over the text. Each glossary term links to the chapter that teaches it where one does, and many gates and states open in the Playground with a circuit loaded.",
    href: "/glossary",
  },
  {
    id: "2026-12-26-open-in-playground",
    shipped: "2026-12-26",
    kind: "new",
    title: "Open a lesson's circuit in the Playground, and read every label on the Bloch sphere",
    body: "The live circuit and step-through cards in a lesson now have an Open in Playground link, which takes the circuit, and the angle you set, to a page where you can change it. Prediction, challenge and debugging cards show the link once you have answered. On the Bloch sphere, all six state labels are now the same size and stay whole as you turn it, and the sphere that follows your scrolling in Foundations no longer slides behind the chapter heading.",
    href: "/playground",
  },
  {
    id: "2026-12-26-lab-first-run",
    shipped: "2026-12-26",
    kind: "fixed",
    title: "A notebook cell you run before Python is ready now waits instead of doing nothing",
    body: "If you pressed Run while a notebook was still starting, the lab dropped the run without a message, most often on a slow connection. The cell now shows [*] and runs when Python is ready. The notebook list also says what the first start downloads, about 25 MB, before you open one.",
  },
  {
    id: "2026-12-26-course-corrections",
    shipped: "2026-12-26",
    kind: "fixed",
    title: "Corrections to what the course says about entanglement, cost limits and conjugates",
    body: "Several statements were wrong. Matching 00 and 11 counts do not prove entanglement, because a copied coin gives them too: the first Foundations notebook now runs both and shows the test that separates them. In Hybrid Jobs, a run-time limit caps time, not what the quantum tasks cost, and the lesson's calculator and its notebook now multiply by the tasks each iteration submits. The lesson also explains program sets, which put up to 100 circuits in one task with one task fee on some devices. SV1's 3-second minimum charge per task is stated and included in the estimates, a local cost must share the real goal's minimum, and three Prerequisites checks now notice a missing complex conjugate, so those exercises ask for a little more than before.",
    href: "/learn/01-foundations",
  },
  {
    id: "2026-12-21-for-ai-agents",
    shipped: "2026-12-21",
    kind: "new",
    title: "A page for AI agents, and every lesson as a plain text file",
    body: "A new page, For AI agents, lists what an assistant can read here and how to use the course with a learner: every lesson as a markdown file in English and Spanish, the curriculum with every check as data, the reference answers in a separate file meant for after an attempt, and how to run the notebooks on your own computer with no AWS account.",
    href: "/agents",
  },
  {
    id: "2026-12-21-exercises-without-a-mouse",
    shipped: "2026-12-21",
    kind: "improved",
    title: "Exercises can be read and answered without a mouse, and before they load",
    body: "Each check now shows its question as text while it loads, so a screen reader, a text-only browser or an assistant can read it. The Python editors have a Plain text switch that keeps your indentation exactly as typed, and a screen reader now reads the code in them. The Bloch sphere's angle sliders take an exact value in degrees, Runbook backups can be copied and pasted as text, and a link to a check opens it ready to answer. A screen reader now hears each recall card, quiz and figure by name, the rating you chose is marked as chosen, and copying a Playground share link says so and shows the link. The home page's hardware link now opens the hardware lesson.",
  },
  {
    id: "2026-12-20-spanish-widgets",
    shipped: "2026-12-20",
    kind: "improved",
    title: "In Spanish, the exercises and interactive figures are in Spanish too",
    body: "With the site in Spanish, the hands-on parts of a lesson used to stay in English: the buttons, the verdicts, the messages about your circuit and the labels a screen reader speaks. They now follow your language, in every lesson, on the Review page, in the Playground and on the Runbook. Gate names, Python and Braket names stay as they are written in code. The notebooks are still in English. Nothing changes in English.",
  },
  {
    id: "2026-12-20-notebooks-marked-english",
    shipped: "2026-12-20",
    kind: "improved",
    title: "In Spanish, lessons say that the notebooks are in English",
    body: "The notebooks are written in English. With the site in Spanish, the notebook list at the foot of a lesson now says so in one line, and everything that opens a notebook carries an EN mark: the links in the lesson text, the notebook cards and the workspace's notebook list. The browser tab shows the lesson's Spanish title, and the workspace names every module in Spanish, in the curriculum list, the lab and the Continue button. Nothing changes with the site in English.",
  },
  {
    id: "2026-12-20-answers-kept-on-reload",
    shipped: "2026-12-20",
    kind: "improved",
    title: "Lessons keep your answers until their review is due, and self-checks have a place to write yours first",
    body: "Reload a lesson and a prediction you locked in shows your pick and how it went, with Try again. Challenge, fix-the-circuit and runnable editors open on your last version, and Reset to starter puts the lesson's code back. This is kept in this browser only. Once a card is due for review it starts blank, and that can be the same evening: review days change at midnight UTC. Show my last answer or Show my last version brings your work back, and the card then returns the next day. Review always starts blank. Self-check questions and recall cards now have an optional Your answer box above Show answer; what you write appears beside the model answer, and it is not saved or sent.",
  },
  {
    id: "2026-12-20-checks-and-review-pages",
    shipped: "2026-12-20",
    kind: "new",
    title: "See which checks you have tried, and review a backlog a page at a time",
    body: "The foot of each chapter now shows its checks as squares: filled for each one you have answered, hollow for the rest, and a hollow square takes you to its check. The sidebar and the workspace count them per section, for example checks 9/20 and retained 3. Tried means your answer was graded. Retained means the check's review interval has reached three weeks. A section is still marked complete when its chapters are read. On the Review page, due cards now come in order of how overdue each is for its interval, mixed across lessons, 15 at a time with an approximate time and a Next button.",
    href: "/review",
  },
  {
    id: "2026-12-20-exercise-results-on-the-lesson",
    shipped: "2026-12-20",
    kind: "new",
    title: "Exercise results show on the lesson's notebook cards",
    body: "At the foot of a lesson, the card of each notebook that runs in the browser now shows the notebook's exercises as squares, filled for every check that passed in the lab in this browser. The lesson reads the copy the lab saves, so a result appears after the lab saves: every two minutes, or at once with the lab's Save button or Ctrl+S. If your saved copy was made from an earlier version of a notebook, the card says so and tells you how to get the current one.",
  },
  {
    id: "2026-12-20-keep-your-place",
    shipped: "2026-12-20",
    kind: "improved",
    title: "Lessons remember your place, and you can back up your progress",
    body: "Reload a lesson or come back to it with the back button and it reopens the chapters you had open, at the line you were reading. On a later visit, a Resume link under the lesson title takes you to where you stopped. Closing a long chapter from its pinned heading now leaves you at that chapter's row. The Runbook has two new controls, Download my progress and Restore from file, so you can keep a copy of your progress or move it to another browser.",
    href: "/runbook",
  },
  {
    id: "2026-12-20-miss-feedback",
    shipped: "2026-12-20",
    kind: "improved",
    title: "A missed circuit shows what it made, and a forgotten card leads back to its chapter",
    body: "When a circuit challenge or a fix-the-circuit exercise misses, you now see the state your circuit made beside the target, as bars and as a state line. In Prerequisites and Foundations the first miss gives a pointer to what to look at, and the full steps wait for a second miss or for \"Show the next step\". In Review, the full steps count as looking at the answer, so the card comes back tomorrow. In Review, a session with a forgotten card now ends with \"Session done, 1 to revisit\". The card links back to the chapter it came from when you met it in a lesson after this change, and a copy to try again is added at the end, with the card you answered folded away above it. Trying again does not change when the card comes back.",
    href: "/review",
  },
  {
    id: "2026-12-20-readable-errors-named-sections",
    shipped: "2026-12-20",
    kind: "improved",
    title: "Python errors you can read, explanations after every prediction, and lessons called by name",
    body: "A Python error in a lesson now starts with your own line and the error, as in \"Line 2: NameError\", with the full traceback one click below it. If you type a Qiskit gate name such as cx, the error gives Braket's name for it. After you lock in a prediction you always see the explanation, and a prediction with four options or fewer asks whether you are sure or guessing. A right answer you marked as a guess stays on shorter review intervals than one you were sure of. Lessons now refer to each other by name, with a link, where they used folder numbers that did not match the sidebar, and the sidebar shows each title in full. On a phone, the CNOT table in Foundations is four short rows, and a wide equation can be scrolled from the keyboard.",
    href: "/learn/01-foundations",
    section: "01-foundations",
  },
  {
    id: "2026-12-20-lih-depth-check",
    shipped: "2026-12-20",
    kind: "fixed",
    title: "The LiH depth sweep checks what the sweep shows",
    body: "Exercise 2 in the LiH notebook used to compare your three gaps with exact reference values, and the same correct code can land on slightly different values on a different machine. The check now asks what the exercise teaches: every depth stays above the exact energy, none reaches chemical accuracy in 60 steps, and each extra pair of layers closes the gap further. If your numbers miss, it shows them beside a reference run.",
    section: "05-quantum-chemistry",
  },
  {
    id: "2026-12-20-start-and-practice",
    shipped: "2026-12-20",
    kind: "improved",
    title: "A clear way in, and notebooks you can open from the lesson",
    body: "The home page now has a button that starts the first lesson. The Setup chapter of Linear Algebra and Prerequisites says there is nothing to install and links to the first notebook, with the local install folded away for anyone who wants it. Each lesson's notebook list opens the notebooks it describes, and the cards at the end show each notebook's full title and say whether it runs in your browser or needs your own machine. On a phone, a notebook opens full width.",
    href: "/learn/00-prereqs",
    section: "00-prereqs",
  },
  {
    id: "2026-12-20-lab-notebooks-set-themselves-up",
    shipped: "2026-12-20",
    kind: "fixed",
    title: "Notebooks in the lab set themselves up and link back to the lesson",
    body: "Each notebook in the lab now opens with a link back to its lesson and a short note on how to run it, and its first code cell installs the course simulator itself. After a kernel restart, an exercise check loads what it needs and tells you to run the notebook from the top, where it used to stop with an error. Opening a notebook no longer saves a copy in your browser that hides later corrections, and if you have an older saved copy, close the notebook, then delete it in the lab's file browser to bring back the current version.",
  },
  {
    id: "2026-12-20-run-output-line-breaks",
    shipped: "2026-12-20",
    kind: "fixed",
    title: "Python output keeps its line breaks",
    body: "When you press Run on a code block in a lesson, each print() now shows on its own line, and an error message starts on a new line after the output. Before, everything a block printed ran together on one line, which made the first Linear Algebra example hard to read.",
    href: "/learn/00-linear-algebra",
    section: "00-linear-algebra",
  },
  {
    id: "2026-12-20-circuit-editor-notation",
    shipped: "2026-12-20",
    kind: "improved",
    title: "Circuit exercises show how to write a gate",
    body: "Every circuit exercise written as a list of gates now has a line under the editor with the notation: one gate per line, qubits numbered from 0, and CNOT written control first, then target. You can write a qubit as q0, the way the gate labels show it, and CX works as another name for CNOT. Pressing Check on an empty editor now asks for a gate instead of showing the hint and counting a miss against you.",
    href: "/learn/00-prereqs",
    section: "00-prereqs",
  },
  {
    id: "2026-12-20-review-answer-shown",
    shipped: "2026-12-20",
    kind: "fixed",
    title: "A Review card solved with the answer open comes back tomorrow",
    body: "In Review, if you open \"Stuck? Show a correct answer\" and then solve the card, it now comes back tomorrow, and the card tells you why. That holds if you reload the page first, or solve the card in its lesson. Before, it counted as remembering, so the next review moved further away for a card you had needed the answer for.",
    href: "/review",
  },
  {
    id: "2026-12-19-hybrid-instance-prices",
    shipped: "2026-12-19",
    kind: "fixed",
    title: "One set of instance prices across Hybrid Jobs",
    body: "Every Hybrid Jobs notebook now takes classical instance prices from the lesson. Two more notebooks link to it instead of quoting their own range, and the production notebook's cost estimator says its hourly rate is the lesson's price for that instance.",
    section: "06-hybrid-jobs",
  },
  {
    id: "2026-12-19-quera-local-run",
    shipped: "2026-12-19",
    kind: "improved",
    title: "The QuEra notebook now runs its analog program",
    body: "The QuEra analog notebook runs its five-atom program on the Braket SDK's free local simulator and shows how often the atoms land on the answer the notebook works out by hand. It runs on your own machine with the Braket SDK installed, with no AWS account and no charge. Three Hybrid Jobs notebooks now point to the lesson for instance prices instead of quoting their own.",
    section: "02-hardware",
  },
  {
    id: "2026-12-18-exercises-you-have-to-do",
    shipped: "2026-12-18",
    kind: "improved",
    title: "Exercises now need your own work to pass",
    body: "In Linear Algebra and Prerequisites, the worked solutions are now a collapsed block of text, so running a notebook from the top no longer marks every exercise correct. Seven exercises in Quantum ML, Quantum Chemistry and Hybrid Jobs were rebuilt so the check runs what you wrote on cases you have not seen, which a copied number cannot pass. The Quantum ML job notebook now runs its job script, stops at a checkpoint and resumes from it. The dashed line on the Hybrid Jobs metrics chart is now labelled target energy, which is what it shows.",
  },
  {
    id: "2026-12-17-second-pass-corrections",
    shipped: "2026-12-17",
    kind: "fixed",
    title: "A second pass of corrections across every section",
    body: "A second pass over every section fixed about sixty smaller problems and the last four larger ones from the course read-through. Lesson notebook lists now describe what each notebook does. Terms such as ancilla, phase kickback, density matrix and mixed state are explained before they are used. Dozens of small slips in arithmetic, wording and cross-references are corrected. Many exercise checks no longer accept an answer that was never computed, so a few of them now ask for one more value. Linear Algebra gives the real reason the transpose of a product reverses its order. The job scripts inside the Quantum ML and Quantum Chemistry notebooks now read their settings and resume from a checkpoint the way the Hybrid Jobs section teaches. Two Prerequisites exercises use a new state so they no longer repeat a cell you just ran.",
  },
  {
    id: "2026-12-17-complex-numbers-notebook",
    shipped: "2026-12-17",
    kind: "new",
    title: "A notebook on complex numbers and Euler's formula",
    body: "Prerequisites has a new notebook, Complex numbers and Euler's formula, between Probability and What is a qubit. The course used complex numbers from the first quantum lesson onward and never taught them. In about twenty minutes it covers arithmetic from the one rule that i squared is minus one, magnitude and phase, what Euler's formula means, and why a phase cannot be seen in one measurement but decides whether two amplitudes reinforce or cancel. It runs in the browser and has three self-check exercises. If you have already finished Prerequisites, it is worth doing before you go on.",
    href: "/learn/00-prereqs",
    section: "00-prereqs",
  },
  {
    id: "2026-12-16-job-scripts-follow-the-contract",
    shipped: "2026-12-16",
    kind: "fixed",
    title: "The Hybrid Jobs scripts now use the settings you pass",
    body: "The three job scripts in the Hybrid Jobs section (QAOA MaxCut, VQE chemistry and QML training) ignored every setting you passed them and ran on their defaults, because they read their settings from a place Braket never writes to. Two of them also stopped with an error on any new job, and the QAOA script failed on a local device. They now read settings the way the notebooks teach, pick their device the same way, save checkpoints, and resume from an earlier job when you give them its name. The QML script no longer needs scikit-learn for its built-in dataset.",
    section: "06-hybrid-jobs",
  },
  {
    id: "2026-12-16-words-match-numbers",
    shipped: "2026-12-16",
    kind: "fixed",
    title: "Five notebooks whose text contradicted their output",
    body: "Five notebooks said one thing while their own output showed another, and now the words match the numbers. In Quantum ML, the spread of a local measurement narrows as a circuit becomes more entangling, which is concentration and not coverage. The kernels exercise shows the two classes starting to look alike at high encoding depth, which the text now describes. The barren-plateaus notebook compares the shot-noise floor with the gradient it measured: at five qubits the gradient is still visible, and the notebook computes where it stops being so. In Quantum Chemistry, the LiH notebook says that Hartree-Fock already sits inside chemical accuracy in its small active space and that the generic circuit is slow, not stuck. The hybrid-job notebook's sanity check now compares two energies that agree, and checks that they do.",
  },
  {
    id: "2026-12-15-exercise-traps",
    shipped: "2026-12-15",
    kind: "fixed",
    title: "Six exercise traps removed",
    body: "Six places where an exercise or question could trip you up for no good reason are fixed. In Foundations, the Bell-state recipes now list their gates in the order you apply them, the note on what a two-basis check proves no longer calls it a Bell test, and the question about measuring along X now says how an X measurement is scored. In Algorithms, the first amplitude-estimation exercise warns you not to overwrite the values the next two exercises use, and the four-qubit Grover exercise says up front that it needs a construction the notebook has not built, and that plain arithmetic is also accepted. In Quantum ML, the kernels exercise gives a dataset geometry that works, and its check no longer blames your variable names when the geometry is the cause.",
  },
  {
    id: "2026-12-15-facts-corrected",
    shipped: "2026-12-15",
    kind: "fixed",
    title: "Ten facts corrected in Hardware, Quantum ML, Chemistry and Hybrid Jobs",
    body: "Ten statements of fact across four sections were wrong or out of date, and are corrected. Hardware: IonQ Forte's native entangling gate is ZZ, the free local density-matrix simulator can model noise as well as DM1, and a SWAP is counted as three native two-qubit gates everywhere, which makes the routing example cost 19 gates. Quantum ML: Braket devices take gradients by parameter-shift, including the local one. Quantum Chemistry: an energy measured with a finite number of shots can land below the exact floor, and the CNOT ladder is the cost of applying a Pauli string in a circuit. Hybrid Jobs: the PennyLane example needs about 6,000 tasks on a QPU, tasks inside a job pay the usual rates, a learning rate arrives through get_hyperparameters(), and the early-stop check is no longer called a stopping condition.",
  },
  {
    id: "2026-12-14-walkthrough-corrections",
    shipped: "2026-12-14",
    kind: "fixed",
    title: "Five teaching errors corrected",
    body: "A full read-through of the course found five places where a lesson taught something wrong or could not be followed, and they are corrected. The local setup for the two starting sections now includes the line that makes the exercise checks work on your own machine. In Algorithms, the amplitude-estimation exercise now says that with a fixed schedule, more shots improve the error like one over the square root of the shots. In Quantum ML, the hybrid-job notebook now takes the gradient of the loss with the chain rule. In Quantum Chemistry, the tapered H2 notebooks no longer call the upper level the first excited state, and the ansatz comparison now shows the generic circuit improving with more steps and counts the work it costs. Three answers in Mixed practice were also corrected.",
  },
  {
    id: "2026-12-13-mixed-practice",
    shipped: "2026-12-13",
    kind: "new",
    title: "Mixed practice at the end of five sections",
    body: "Hardware, Algorithms, Quantum ML, Quantum Chemistry and Hybrid Jobs each end with a new chapter, Mixed practice. Its four questions are not filed under the idea they test: each one needs something from that section and something from an earlier one, and working out which is part of the question. Choosing the right tool is harder than using a tool you were just handed, and it is the skill a real problem asks for. Each question joins your review queue once you rate it.",
  },
  {
    id: "2026-12-13-pages-describe-the-site-as-it-runs",
    shipped: "2026-12-13",
    kind: "fixed",
    title: "The home and pricing pages describe the site as it runs today",
    body: "The home and pricing pages described an AI tutor, accounts and progress sync that this site does not run yet, and the playground's introduction promised to send circuits to real hardware. They now say what is true today: every lesson is open without an account, your progress is kept in this browser, and a circuit leaves the playground as OpenQASM, which Amazon Braket accepts from your own AWS account. When accounts, sync and the tutor are switched on, the pages will describe them again.",
  },
  {
    id: "2026-12-12-spanish-pages-have-addresses",
    shipped: "2026-12-12",
    kind: "new",
    title: "Spanish pages have their own addresses",
    body: "The home page, the glossary and each of its 100 terms, pricing, privacy and this changelog now exist in Spanish at addresses that start with /es, for example /es/glossary/qubit. A Spanish page loads in Spanish straight away, with no flash of English first, and a search engine can find it. Choosing a language in the menu moves you to the same page in that language. The lessons and tools keep one address each and follow the language you chose.",
  },
  {
    id: "2026-12-12-hybrid-jobs-in-the-browser",
    shipped: "2026-12-12",
    kind: "new",
    title: "Hybrid jobs now run in your browser",
    body: "Five of the seven notebooks in the last section used to need an AWS account before they did anything interesting. They now run in the browser. Each one runs its algorithm script as a simulated job: you poll it through queued, running and completed, read its metrics and its result, and in the checkpointing notebook watch one job fail and a second one resume from its checkpoint. A simulated job has no instance, no queue and no bill, and it runs on the local simulator. The script and the rules it runs under are the real ones, and the real AWS call sits beside each example for when you have an account. The custom-containers and PennyLane notebooks still run locally only.",
    href: "/learn/06-hybrid-jobs",
    section: "06-hybrid-jobs",
  },
  {
    id: "2026-12-12-foundations-shorter-chapters",
    shipped: "2026-12-12",
    kind: "improved",
    title: "Two long chapters in Foundations are now four",
    body: "\"Gates as rotations\" and \"Entanglement\" each took about 17 minutes with nine exercises. Each is now two chapters: the named gates and phase have their own, and so does building and debugging entangled states. Nothing was removed. If you had read either chapter, check the new one after it, since chapter numbers in this section have shifted.",
    href: "/learn/01-foundations",
    section: "01-foundations",
  },
  {
    id: "2026-12-10-pick-up-where-you-left-off",
    shipped: "2026-12-10",
    kind: "new",
    title: "Pick up where you left off",
    body: "The home page now offers a link back to the lesson you were last reading, and the lesson opens at your first unread chapter. The learning path beside each lesson shows how many chapters you have read in each section. Reading the last chapter of a section marks the section complete.",
    href: "/",
  },
  {
    id: "2026-12-10-glossary-open-to-everyone",
    shipped: "2026-12-10",
    kind: "improved",
    title: "The glossary is open to everyone",
    body: "All 100 glossary terms can be read and shared without an account, and search engines can now list them. Each term has its own page with a link you can copy.",
    href: "/glossary",
  },
  {
    id: "2026-12-08-lessons-in-chapters",
    shipped: "2026-12-08",
    kind: "improved",
    title: "Lessons now open one chapter at a time",
    body: "Each lesson is split into chapters, listed with a reading time and the number of interactive exercises inside. One chapter is open at a time, and its heading stays in view while you read it. \"Mark read and continue\" closes the chapter and opens the next, and the site remembers where you stopped on this device. \"Open all\" shows the whole lesson on one page, as before.",
    href: "/learn/01-foundations",
  },
  {
    id: "2026-12-08-glossary-spanish-and-lesson-links",
    shipped: "2026-12-08",
    kind: "fixed",
    title: "Glossary and lesson links fixed",
    body: "The glossary's search bar now stays at the top while you scroll. In Spanish, each term is filed under the first letter of its Spanish name, and search finds a word whether or not you type its accents, so \"cubit\" finds \"cúbit\". The links at the end of the first two sections now open the next section. They used to lead to a missing page. A mistyped address now shows a page that says so, with links back to the curriculum.",
    href: "/glossary",
  },
  {
    id: "2026-12-07-learn-on-qdev",
    shipped: "2026-12-07",
    kind: "improved",
    title: "Quantum Learner is now Learn, on quantumdev.io",
    body: "The site has moved to learn.quantumdev.io and now shares one look with the rest of QDEV: black and white, thin lines, and the QDEV mark in the corner. Light is the default, and the dark theme is one click away at the top right. Every lesson and widget works as before. The two photographs on the home page are now 3D figures, a dilution refrigerator and a Bloch sphere, that turn slowly and can be paused. Circuit diagrams, charts and code are drawn in one ink, so nothing on the page depends on telling two colours apart.",
    href: "/",
  },
  {
    id: "2026-09-08-hero-buttons-clickable",
    shipped: "2026-09-08",
    kind: "fixed",
    title: "The buttons on the home page work again",
    body: "The three buttons at the top of the home page did nothing when clicked on a desktop browser. The curriculum dial behind them is drawn as one full-width layer, and that layer was quietly sitting on top of the buttons and catching every click meant for them. The dial still works exactly as before; it no longer covers anything else. Phones were never affected, because the dial is not drawn at that size.",
    href: "/",
  },
  {
    id: "2026-09-07-linear-algebra-on-ramp",
    shipped: "2026-09-07",
    kind: "new",
    title: "A new first module teaches the linear algebra everything else assumes",
    body: "The curriculum used to open with Prerequisites, which moves quickly because it takes for granted that you can already multiply two matrices and know why the order matters. A new module now sits in front of it and builds exactly that, starting from high-school algebra: linear equations, adding and scaling matrices, the rows-times-columns rule, and the transpose. No calculus, no complex numbers, nothing quantum, and nothing to install — all four lessons run in your browser. If matrix multiplication is already routine for you, skip it and begin where you did before; the module's opening page gives you five questions to decide with.",
    href: "/learn/00-linear-algebra",
    section: "00-linear-algebra",
  },
  {
    id: "2026-09-06-hardware-pricing-copy",
    shipped: "2026-09-06",
    kind: "fixed",
    title: "The hardware panels describe pricing more carefully",
    body: "The workspace and playground panels that describe the IQM Garnet device carried a sentence about how a run would be priced. It was written before the current pricing model and no longer held, so it has been removed rather than reworded around it: those panels now state Amazon Braket's own published rate for the device and claim nothing beyond it. Nothing you can do changes and nothing charges you today \u2014 this is a correction to what the pages say, not to what they do.",
    href: "/workspace",
  },
  {
    id: "2026-09-06-lighter-pages",
    shipped: "2026-09-06",
    kind: "improved",
    title: "Lesson and glossary pages arrive with a fraction of the download",
    body: "Every lesson page, and all 89 glossary pages, used to hand your browser the whole machinery for typesetting mathematics and colouring code, then run it on your device \u2014 even though the text never changes once it is written. That work now happens once, when the site is built, and the finished page is what reaches you. A glossary term arrives with roughly a twentieth of the download it needed before, and a lesson page with roughly a quarter. Nothing looks or behaves differently: the mathematics, the highlighted code and the English/Spanish switch are all unchanged. The one thing that costs a little more is stepping straight from one lesson to the next, because both languages are now prepared ahead of time.",
    href: "/glossary",
  },
  {
    id: "2026-09-04-fleet-that-exists",
    shipped: "2026-09-04",
    kind: "fixed",
    title: "The device pages now describe the machines Amazon Braket actually has",
    body: "The device tables, the cost estimator and the hybrid-job backend picker had drifted away from the real fleet. Several machines AWS has since retired were still listed as though you could send them work, and four that are live \u2014 IonQ's Forte Enterprise, IQM's Emerald, AQT's IBEX Q1 and Rigetti's Cepheus \u2014 had no entry at all. Every device now carries its true status, a retired one says so plainly instead of quietly vanishing, and the estimator prices only what exists. The hardware lesson, the glossary and the affected notebooks were corrected to match, and a nightly check now compares the tables against Amazon Braket so they cannot drift again unnoticed.",
    href: "/learn/02-hardware",
    section: "02-hardware",
  },
  {
    id: "2026-09-04-privacy-lists-every-total",
    shipped: "2026-09-04",
    kind: "improved",
    title: "The privacy policy now lists every daily total we keep",
    body: "Our servers keep a small daily tally of how the site is used, worked out after the fact from ordinary web-host access logs and containing no addresses, no identifiers and nothing that links one day to another. We have started counting more than before: alongside how many people arrived and how many signed in, the tally now also records how many opened each lesson notebook, how many opened each course section, how many sections a day's visitors reached, and which section that day's readers got furthest into. We want to know whether the curriculum is actually being read to the end. Nothing was added to the page to do it \u2014 no script, no cookie, no identifier \u2014 and the policy names every one of these totals before the first is kept.",
    href: "/privacy",
  },
  {
    id: "2026-09-03-google-sign-in-stall",
    shipped: "2026-09-03",
    kind: "fixed",
    title: "Signing in with Google no longer stalls, or claims it failed when it worked",
    body: "Signing in with Google could sit on \"Signing you in…\" for fifteen seconds, show \"Google sign-in didn't complete\", and then sign you in anyway a moment later. A leftover marker from any earlier Google attempt you did not finish — a back button, a closed tab, a browser restart part-way through — was blocking the check that confirms who you are, and the error was really just the page giving up waiting. The leftover is now cleared before anything waits on it. Two related fixes: the page only says sign-in failed when it actually did, and if you were sent to sign in from a lesson, Google now returns you to that lesson instead of the workspace.",
    href: "/login",
  },
  {
    id: "2026-09-03-notebooks-that-teach",
    shipped: "2026-09-03",
    kind: "improved",
    title: "The lesson notebooks explain themselves",
    body: "Every notebook in the curriculum has been rewritten to teach, not just to label. Each section now says what the code is about to show, what to look for in the result, and the mistake it is steering you around \u2014 with the honest caveats included, so you learn where each idea stops working as well as where it starts. The exercises, hints and self-checks are unchanged.",
    href: "/learn/00-prereqs",
    section: "00-prereqs",
  },
  {
    id: "2026-09-02-pricing-page-reads-right",
    shipped: "2026-09-02",
    kind: "fixed",
    title: "The pricing page reads right in Spanish, and says only what is true",
    body: "Every credit figure on the Spanish pricing page is now written the Spanish way, with the Spanish word and the Spanish thousands separator, and each plan's bullet points take their numbers from the same table as the prices, so the two can no longer disagree. The description search engines show for the page no longer makes a pricing claim the wallet does not implement. For screen-reader and keyboard users: the preset buttons announce which one is selected, both rate tables have names, the hardware table scrolls from the keyboard, and the highlighted plan's badge is readable in the dark theme.",
    href: "/pricing",
  },
  {
    id: "2026-08-31-learner-quantumenv-dev",
    shipped: "2026-08-31",
    kind: "improved",
    title: "Quantum Learner joins the Quantum Env platform",
    body: "The site's home address is now learner.quantumenv.dev, alongside the other Quantum Env apps. The previous address, quantumlearner.dev, forwards here automatically, and every bookmark and shared link keeps working. Sign-in is unchanged, including Google.",
    href: "/",
  },
  {
    id: "2026-08-30-black-and-gold",
    shipped: "2026-08-30",
    kind: "improved",
    title: "Black and gold",
    body: "The green is gone: Quantum Learner now sits on a true black ground, with the gold accent doing the same quiet work as before. The daylight theme brightened to a warm white with near-black ink. Nothing moved and nothing changed meaning — every page, chart, and icon simply wears the new coat, in both themes.",
    href: "/",
  },
  {
    id: "2026-08-29-canonical-domain",
    shipped: "2026-08-29",
    kind: "improved",
    title: "Quantum Learner lives at quantumlearner.dev now",
    body: "The site's home address is now quantumlearner.dev. The old address, quantum.altivum.ai, forwards here automatically, and every bookmark and shared link keeps working. If you signed in with an email and password you will be asked to reset your password once; Google sign-in is unchanged.",
    href: "/",
  },
  {
    id: "2026-08-28-hardware-lesson-copy",
    shipped: "2026-08-28",
    kind: "fixed",
    title: "The hardware lesson now says plainly what is available today",
    body: "The 02-hardware guide and the project README still described a free hardware perk that had been withdrawn. Both now say it straight: everything in the lesson works free in your browser against the simulator, and using a real QPU today takes an AWS account of your own, billed directly by AWS.",
    href: "/learn/02-hardware",
    section: "02-hardware",
  },
  {
    id: "2026-08-24-after-dark-redesign",
    shipped: "2026-08-24",
    kind: "improved",
    title: "A new look, and a curriculum you can steer",
    body: "Quantum Learner has been redrawn: a deep green-black ground, a gold accent kept for the things worth noticing, and a new |Q⟩ mark. The welcome page's curriculum is now a dial — choose any section number and the needle moves to it with a short description, so you can weigh a module before you open it. Everything reads the same way in both themes.",
    href: "/",
  },
  {
    id: "2026-08-20-example-scripts-correctness",
    shipped: "2026-08-20",
    kind: "fixed",
    title: "Grover and VQE example scripts no longer give silently wrong answers",
    body: "The Grover's search example returned an even spread instead of finding the marked item on circuits of four or more qubits, and the VQE example could mislabel measurement results when a circuit skipped a qubit. Both now compute the correct answer at any size — or stop with a clear error rather than report a wrong number.",
  },
  {
    id: "2026-08-20-kernel-explorer-convention",
    shipped: "2026-08-20",
    kind: "fixed",
    title: "The kernel explorer now prepares the same states as the course library",
    body: "The interactive kernel widget encoded data with a different feature-map convention than the one the course teaches, so the same inputs produced different quantum states in the widget and in your own code. They now match exactly, and the scale slider reaches further so you can watch where over-encoding really begins.",
    href: "/learn/04-quantum-ml",
    section: "04-quantum-ml",
  },
  {
    id: "2026-08-20-changelog-page",
    shipped: "2026-08-20",
    kind: "new",
    title: "A public record of what changes here",
    body: "This page lists what is new, what got better, and what got fixed, newest first, in English and in Spanish. It is open to anyone — no account needed. The record begins with this entry; nothing before it is listed.",
  },
];

export interface SilentChange {
  pr: number;
  reason: string;
}

/**
 * Learner-visible paths changed WITHOUT an announcement, and why.
 *
 * scripts/changelog/ requires every learner-path pull request to touch THIS
 * file. A change nobody should hear about — an internal refactor, a test-only
 * edit that happened to sit under a watched directory — satisfies the guard by
 * landing here. That is deliberately more work than a magic string in a PR
 * description, and deliberately reviewable: the decision NOT to announce ends
 * up in version control next to the decisions to announce.
 *
 * `pr` is the PULL REQUEST's own number, which does not exist until the pull
 * request does — and the guard fails on the first push, before that. So the
 * order is: push, open the pull request, read the number off it, add the line,
 * push again. The first red check is the expected path here, not a mistake.
 */
export const SILENT: readonly SilentChange[] = [
  {
    pr: 320,
    reason:
      "The feedback form at the end of each module is built but not switched on, so no lesson shows it yet. The one live difference is the privacy page, which now says what the form would store. Switching it on gets its own announcement.",
  },
  {
    pr: 319,
    reason:
      "The lesson tutor that charges credits is built but not switched on, so no page shows it and nothing can be spent. Opening the tutor gets its own announcement.",
  },
  {
    pr: 318,
    reason:
      "Signing in with a QDEV account is built but not switched on, so nobody sees the new sign-in page or its notices yet. The one live difference is the privacy page's wording, which carries its own new date. Switching sign-in on gets its own announcement.",
  },
  {
    pr: 317,
    reason:
      "Groundwork for paid plans. The store is closed and no billing backend or sign-in is configured on the live site, so the plan, renewal and billing controls this adds are not shown to anyone, and the pricing and workspace pages render as before. Opening the store gets its own announcement.",
  },
  {
    pr: 286,
    reason:
      "The error card shown when an interactive block fails gains a data-widget-error attribute and nothing else. It is invisible: the card looks and reads the same. The attribute lets the nightly browser walkthrough find a failed block on any page.",
  },
  {
    pr: 273,
    reason:
      "Operator safety: the repo's write and deploy scripts stop following the shell's AWS_PROFILE and must be told which profile to use. The one piece a learner meets is the hybrid-jobs container script, which now runs as QL_AWS_PROFILE=<your profile> ./build_and_push.sh. A learner CAN see that, but the section 06 guide (both locales) and the custom-containers notebook now show that exact command where they would read it, and the script refuses with the same fix if it is left out, so an announcement would only repeat the lesson's own instructions.",
  },
  {
    pr: 254,
    reason:
      "The last link of the same shrink chain PR 253 fixed: flex on the account menu's wrapper so the button inside follows the wrapper's compression instead of parking its chevron under the language globe. Same-night polish of 2026-08-30-black-and-gold, same PR 244 precedent.",
  },
  {
    pr: 253,
    reason:
      "One class on the account menu's wrapper div (min-w-0) so the signed-in email chip can compress instead of pushing the nav's action rail across the centered pill. A learner CAN see the un-breaking, but it lands the night 2026-08-30-black-and-gold was announced and only makes that entry's description true — the same-day-polish precedent PR 244 set.",
  },
  {
    pr: 246,
    reason:
      "Repository hygiene with no learner-visible surface: the git filter that strips notebook outputs was pointing at an interpreter in a checkout that no longer existed, and nothing versioned enforced stripping at all. Adds a run-time-resolving filter wrapper, a `make git-filters` target, and the CI guard that makes it a guarantee rather than per-machine config. The curriculum notebooks a learner reads are byte-identical before and after.",
  },
  {
    pr: 244,
    reason:
      "Alignment corrections to the welcome dial — the needle now points at its own graduation, the hero holds the fold in English as it already did in Spanish, and the readout sits with the composition. A learner CAN see these, but they land the same day as 2026-08-24-after-dark-redesign and only make that entry's description true; a second entry saying the dial was fixed hours after it was announced is noise, not news.",
  },
];

/** Newest first. Ties keep their authored order. */
export function sortedEntries(entries: readonly ChangeEntry[] = CHANGELOG): ChangeEntry[] {
  return [...entries].sort((a, b) =>
    a.shipped < b.shipped ? 1 : a.shipped > b.shipped ? -1 : 0,
  );
}

export interface MonthGroup {
  /** "2026-08" — a sort key and a stable React key, never display text. */
  key: string;
  entries: ChangeEntry[];
}

/** Group newest-first entries into newest-first months. */
export function groupByMonth(entries: readonly ChangeEntry[] = CHANGELOG): MonthGroup[] {
  const groups: MonthGroup[] = [];
  for (const entry of sortedEntries(entries)) {
    const key = entry.shipped.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.entries.push(entry);
    else groups.push({ key, entries: [entry] });
  }
  return groups;
}

/**
 * Display heading for a month group, e.g. "August 2026" / "agosto de 2026".
 *
 * Takes a BCP 47 tag (feed it localeCode(locale)), and formats at UTC because
 * "2026-08-01" parses as midnight UTC — formatting it west of UTC without this
 * would file the group under July. The two locales differ in word order AND in
 * capitalization, so never post-process the result by hand.
 */
export function monthLabel(key: string, localeTag: string): string {
  const [year, month] = key.split("-").map(Number);
  return new Intl.DateTimeFormat(localeTag, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}
