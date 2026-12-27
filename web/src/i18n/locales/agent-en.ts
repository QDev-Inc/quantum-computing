import type { TranslationDict } from "../types";

/**
 * The words the agent layer writes: the static text form of every widget
 * (lib/agent/fence-text.ts), the curriculum files, llms.txt and the markdown
 * copy of a lesson. Server-only: read through lib/agent/agent-dict.ts, never
 * merged into en.ts, so none of it ships to the browser. The placeholder's
 * own strings live in en.ts under `agent.placeholder`. agent-es.ts holds the
 * same keys in Spanish.
 *
 * `widget.<kind>.summary` is one sentence per widget kind saying what the
 * figure lets a reader do. `widget.<kind>.title` exists only for a kind whose
 * widget has no heading of its own in the widget dictionary (fence-text's
 * TITLE_KEY names the heading every other kind already shows).
 */
export const agentEn: TranslationDict = {
  widget: {
    qsim: { summary: "Edit a small circuit, one gate per line, and watch its state and measurement probabilities update." },
    qscrub: { summary: "Step through a circuit gate by gate and watch the amplitudes and the most likely outcome change." },
    qchallenge: { summary: "Write a circuit that prepares the state the prompt asks for; it is graded on its state, up to global phase." },
    qpredict: { summary: "Predict a circuit's measurement outcome before it is run, then compare with the exact probabilities." },
    qblochtarget: { summary: "Steer one qubit to a target point on the Bloch sphere with two angles." },
    qcostestimate: { summary: "Estimate what a run on a quantum computer costs from the provider's task fee and per-shot rate." },
    qdebug: { summary: "Find and fix the mistake in a circuit so it prepares the state the prompt describes." },
    qexpect: { summary: "Work out the expectation value of an observable for the state a circuit prepares." },
    quiz: { summary: "Answer each question; the site marks it, explains the answer and schedules its review." },
    runnable: { summary: "Edit and run real Braket-style Python in the browser, on a simulator that needs no account." },
    qbloch: { summary: "Set the polar and azimuthal angles of one qubit and see its state on the Bloch sphere." },
    qshots: { summary: "Sample a circuit's measurement many times and watch the counts approach the exact probabilities." },
    qcorr: { summary: "Measure two circuits many times and compare whether the second qubit's result follows the first." },
    qcost: { summary: "Pick a device, shots and tasks and see what a run would cost at the provider's list rates." },
    qdevices: { summary: "Browse the quantum computers on Amazon Braket by technology, qubit count, connectivity and status." },
    qtopo: { summary: "See how a device's qubit connectivity forces extra SWAP gates between qubits that are not neighbours." },
    qnoise: { summary: "Add a noise channel to a circuit and watch its outcome probabilities blur as the noise grows." },
    qgrover: { title: "Grover", summary: "Step through Grover's search one iteration at a time and watch the marked state's probability grow." },
    qft: { title: "Fourier", summary: "Apply the quantum Fourier transform to an input state and see the spectrum it produces." },
    qdj: { title: "Deutsch–Jozsa", summary: "Run Deutsch–Jozsa on constant and balanced oracles and see one query tell them apart." },
    qoptim: { title: "QAOA", summary: "Tune the two QAOA angles for a small Max-Cut graph and watch the expected cut change." },
    qencode: { summary: "Encode a classical data point into qubit states with different feature maps and compare the results." },
    qkernel: { summary: "Compare quantum feature maps on a toy dataset through the decision boundary their kernel produces." },
    qbarren: { summary: "See how the variance of a circuit's gradient shrinks with qubit count for a global and a local cost." },
    qvqc: { title: "VQC", summary: "Train a small variational classifier and watch its decision boundary and loss change." },
    qjw: { summary: "Map a fermionic creation or annihilation operator onto qubits with the Jordan–Wigner transform." },
    qham: { summary: "Inspect the weighted Pauli terms of the hydrogen molecule's qubit Hamiltonian at a chosen bond length." },
    qvqe: { summary: "Move the ansatz angle of a VQE for hydrogen and find the lowest energy it reaches." },
    qpes: { summary: "Trace hydrogen's potential energy curve across bond lengths, comparing Hartree-Fock with the exact energy." },
    qjob: { summary: "Compare the wall-clock time and cost of a loop of separate tasks with the same loop run as a Hybrid Job." },
    qparam: { summary: "Compare recompiling a circuit on every iteration with compiling a parametric circuit once and reusing it." },
    qcheckpoint: { summary: "See how checkpointing lets a failed job resume from its last save instead of starting over." },
    qmetrics: { summary: "Watch a job's energy metric converge as it runs, and whether it reaches the target." },
    qcard: { summary: "Answer from memory; the site marks it, explains the answer and schedules its review." },
    qscrolly: { summary: "Follow a qubit's state through a sequence of rotations, one caption at a time." },
  },
  fence: {
    starter: "Starter circuit",
    broken: "Circuit to fix",
    circuit: "Circuit",
    python: "Python",
    config: "Configuration",
    entangled: "Entangled circuit",
    product: "Product circuit",
    qubits: "Qubits: {{n}}",
    task: "The questions are about the request above them, in the same chapter. The whole job takes about {{minutes}} minutes, notebook included.",
    allowedGates: "Allowed gates: {{gates}}",
    observable: "Observable: {{observable}}",
    modeTop: "Answer: the most likely measurement outcome",
    modeNonzero: "Answer: every outcome with a nonzero probability",
    answerValue: "Answer: one of the values listed",
    answerDollar: "Answer: a dollar amount",
    provider: "Provider: {{provider}} · {{shots}} shots · {{tasks}}",
    tasks: {
      one: "{{count}} task",
      other: "{{count}} tasks",
    },
    tolerance: "Tolerance: {{deg}}° of arc on the Bloch sphere",
    target: "Target state: {{ket}}",
    fromMemory: "Target hidden: steer to it from the prompt alone",
    language: "Language: the circuit language of the playground, one gate per line",
    pythonTier: "Answer: Braket-style Python that builds a circuit named circuit",
    beat: "Step {{n}}: {{caption}}",
    unparsed: "This activity could not be read: {{error}}",
  },
  teaching: {
    step1:
      "Send the learner to the check on the site first (its `url`; no account, nothing to install) and have them commit an answer there, with Sure or Guessing when it asks. The site records that first attempt and schedules the check's spaced review from it.",
    step2:
      "If they are stuck before answering, give the `hints` one at a time. If they cannot answer a quiz question or recall card, \"I don't know\" is an answer: the page shows the right one and brings the check back soon. After a wrong answer to a circuit the page shows the `hintsAfterMiss` itself; help them reason through those rather than past them.",
    step3:
      "Then grade or discuss their answer with the method in `grading`. Every check has one: a circuit is run, an option is right or wrong, a number is right within its tolerance. qcsim runs the same state-vector math (import it first; the playground-to-qcsim mapping is on the For AI agents page). A circuit can be right without matching the reference.",
    step4: "Show the reference answer last, after their own attempt. For a circuit, say it is one correct answer among many.",
    step5:
      "If you show an answer before they have answered on the site, tell them to leave that check until it comes back in review: an answer copied from you would be scheduled as if they had recalled it, and spaced review is where retention comes from.",
  },
  grading: {
    comparison: "every amplitude within tolerance once the global phases are aligned",
    bitOrder: "qubit 0 is the leftmost bit of a basis label and the most significant bit of an amplitude's index",
    notGraded: "not graded",
    predictNonzero: "the set of basis states with probability above zeroProbability, exactly",
    predictTop: "any basis state tied for the highest probability",
    expect: "the option equal to the exact value at that many decimals",
    bloch: "great-circle angle on the Bloch sphere at most toleranceDeg",
    costFormula: "tasks × perTask + tasks × shots × perShot, each part rounded to the cent",
    costRates: "the provider's public list rates in US dollars",
    choice: "one option, and it is the right one",
    multi: "every true option and no false one",
    number: "each number within its tolerance of the exact value, in the order of `fields`",
    numberForms: "a decimal, a fraction or a percentage: 0.5, 1/2 and 50% are the same answer",
  },
  simulatorNote:
    "Import qcsim before anything else: it registers the braket.* module names, so code written `from braket.circuits import Circuit`, like every Python check's starter, runs against it.",
  pageLanguage:
    "Lesson pages show English unless Español is chosen in the Language menu in the header; the choice is kept in this browser.",
  md: {
    canonical: "Canonical",
    language: "Language",
    otherLanguage: "Other language",
    check: "Check",
    hintAfterMiss: "Hint {{n}}, shown after a wrong answer",
    answerOnPage: "Answer it on the page",
    reference: "Reference answer, for after an attempt",
    notebooks: "Notebooks",
    exercises: "exercises",
    about: "about",
    practises: "practice for",
    runsInBrowser: "runs in the browser",
    yes: "yes",
    no: "no",
    openInLab: "open in the lab",
    download: "download",
    source: "source",
    glossary: "Glossary terms in this lesson",
  },
  account: {
    heading: "Using a QDEV account",
    intro:
      "Each link opens the place where one thing is done, and each control named here keeps its id in every language. A password, a card and the final yes to a payment belong to the person: hand them the page and wait. Never ask for a password or a card number in the chat.",
    note: "No account is needed; progress stays in the browser you use.",
    noteSynced:
      "No account is needed; progress stays in the browser you use, and is also kept with the QDEV account of someone who signs in.",
    noteRequired:
      "The files listed here need no account. Opening a lesson or a tool in a browser asks for a free QDEV account.",
    toolsSynced:
      "The descriptions below are of a browser where nobody is signed in. Once someone signs in, the same progress is also kept with their QDEV account and appears in every browser they sign in from.",
    signInTitle: "Sign in",
    signIn:
      "press \"{{button}}\" (id `{{id}}`). QDEV's own page opens for the person to enter their password, then returns to the path in `next`, which can be any path on this site. A failed try comes back to this page with the reason in words. Each browser tab signs in by itself: a new tab says when the person is signed in in another one.",
    claimTitle: "Keep progress made before signing in",
    claim:
      "it is not in the account until the person says so. After signing in, a notice at the top of the page offers it: the button with id `{{add}}` adds it to the account, and the one with id `{{remove}}` deletes it from the browser with no undo.",
    createTitle: "Create a QDEV account",
    create: "on quantumdev.io, free (id `{{id}}` on the sign-in page). Afterwards, return to this site to sign in.",
    planTitle: "Check the plan and the credits",
    plan: "once signed in, the section with id `billing` gives the plan, the credit balance and the next payment date.",
    buyTitle: "Buy {{plan}}",
    buy: "opens the price list at that plan (heading id `{{heading}}`). Read the person the price and the renewal terms shown there. \"{{button}}\" asks for sign-in if needed, then opens a Stripe page where the person enters their own email address and card.",
    topUpTitle: "Buy extra credits",
    topUp: "the credit packs are on the same page and open the same kind of Stripe page. They are for members with an active plan.",
    cancelTitle: "Cancel a plan or change the card",
    cancel:
      "press \"{{button}}\" in the section with id `billing`. It opens Stripe's billing page, where the plan is cancelled, the card changed and the invoices read.",
    signOutTitle: "Sign out",
    signOut: "open the account menu in the header and press \"{{button}}\" (id `{{id}}`). It ends the session on QDEV's sign-in page too.",
    deleteDataTitle: "Delete the progress kept here",
    deleteData:
      "signed in, press the button with id `{{id}}` and type the word it asks for. It deletes the synced progress, the email preference and this browser's copy, with no undo, so do it only when the person has asked. Progress made in the browser while signed out stays unless the box with id `{{box}}`, shown when there is any, is ticked.",
    closeTitle: "Close the QDEV account",
    close: "on quantumdev.io, with the person's password (id `{{id}}` on the workspace page). Delete the progress kept here first.",
    closeWithPlanTitle: "Close the QDEV account",
    closeWithPlan:
      "on quantumdev.io, with the person's password (id `{{id}}` on the workspace page). It ends a Learn plan at once, with no refund for the time left, and any unused credits are lost, bought ones included: say so to the person first. Delete the progress kept here first.",
  },
  // How to ask the lesson tutor (lib/agent/tutor-api.ts). Printed only while it is on.
  tutorApi: {
    heading: "The lesson tutor",
    intro:
      "The tutor answers one question about one lesson, from that lesson's text. A question spends the member's credits or one of their free questions, so ask only what the person wants asked.",
    panel:
      "On a lesson page: press `{{trigger}}`, type the question in `#ask-tutor-input`, pick a model in `#ask-tutor-model` when it is there, and press `#ask-tutor-submit`. The answer is in `#ask-tutor-answer`, what it cost in `#ask-tutor-cost`, the balance or free questions left in `#ask-tutor-balance`. A refusal is in `#ask-tutor-notice`, with its code in `data-code`.",
    address: "Over HTTP: `POST {{url}}` with a JSON body and `content-type: application/json`.",
    auth: "Header `x-tutor-auth`: the member's QDEV ID token for this site. There is no anonymous access.",
    hash: "Header `x-amz-content-sha256`: the SHA-256 of the exact body, in lowercase hexadecimal. Without it the answer is HTTP 403.",
    request:
      'Body: `{"slug":"<lesson slug>","question":"<up to {{max}} characters>"}`. Optional: `model`, an id from the status answer, and `requestId`, 8 to 64 letters, digits or hyphens. Send a new `requestId` with every new question; a request that repeats a recent one is refused as `duplicate` and not charged again.',
    status:
      'Body `{"status":true}` costs nothing. It answers JSON: `access` (plan, credits, trial, trial_off, none or paused), `tier`, `credits`, `creditsOwed`, `models`, `defaultModel` and, without a plan, `trialLeft`: the free questions that can be asked now.',
    stream:
      "The answer is HTTP 200 and plain text, sent as it is written; blank lines may come first. A whole answer ends with `{{meta}}` and JSON: `model`, `label`, `cutShort` (it reached its length limit), `credits` (what it cost), and `balance` or `trialLeft`. Text that ends without that line and without a refusal was cut off on the way.",
    refusal:
      "A refusal is `{{error}}` and JSON: `code`, and `message` in English. It is also HTTP 200, it can come after part of an answer, and it is never charged. With `not_enough_credits` there is also `needed`: the credits the balance has to cover before an answer starts, which is the longest one that model could give. Only the real length is charged.",
    codes: "Codes: {{codes}}.",
    person:
      "Some codes are for the person to act on. `sign_in`: open {{login}} and let them enter their password. `not_enough_credits`, `spending_paused` and `trial_used`: show them {{pricing}}; paying is theirs to do. `trial_paused` and `trial_day_limit`: free questions come back at midnight UTC.",
    limit: "HTTP 429 means too many requests from one address. Wait a few minutes.",
  },
  unavailable: {
    heading: "Not available on this site",
    auth: "Accounts and sign-in are not open.",
    sync: "Progress does not sync between devices; it stays in the browser you use.",
    tutor: "The lesson tutor does not answer questions.",
    reviewEmails: "Review reminder emails are not sent.",
    billing: "Nothing is for sale: there are no plans, credits or payments.",
    billingTutorMetered: "Plans and top-ups are not on sale on this site.",
    hardware:
      "This site does not run circuits on quantum hardware; the simulator in your browser runs them. The notebooks can, from your own AWS account and at your own cost.",
  },
  tools: {
    playground:
      "The circuit playground: write a circuit one instruction per line and see its state, probabilities and diagram. A circuit can be shared as a link; the format is on the For AI agents page.",
    review:
      "The review queue: the checks you have answered come back on a spaced schedule. Each due item is the same named check group as on its lesson, answered the same way through the accessibility tree, and marked by the site. When nothing is due the page gives the date of the next cards, the lesson to go on with, and a calendar file (.ics) for that date whose whole text is in the link's address. Its schedule stays in this browser and moves with the Runbook backup.",
    runbook:
      "The Runbook: what you have carried into long-term retention, your weekly streak and the days you practised, with a backup of your progress you can download, copy as text or paste back. It keeps its state in this browser.",
    workspace:
      "Your progress, linked in the site menu under that name: what is due, the lesson to go on with, a map of the course, your records and what is within reach next. Its sections are a named radio group and its records named links. It reads this browser's progress.",
    credentials:
      "Credentials: medals earned in this browser for lessons finished and checks remembered, set out as a readable list. They are worked out from this browser's progress.",
  },
};
