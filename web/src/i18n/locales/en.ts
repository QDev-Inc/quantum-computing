import type { TranslationDict } from "../types";

/**
 * English dictionary — canonical source of truth for Phase 1 UI strings.
 * Every key here must exist in es.ts (completeness test).
 */
export const en: TranslationDict = {
  // The placeholder a widget shows until it loads (widget-fence.tsx). Every other
  // agent-layer string is server-only: lib/agent/agent-dict.ts.
  agent: {
    placeholder: {
      load: "Load activity",
      caption: "Loads as you reach it. Works with a keyboard and a screen reader.",
      hint: "Hint {{n}}",
      options: "Options",
      question: "Question {{n}}",
    },
  },
  nav: {
    brand: "Quantum Learner",
    product: "Learn",
    site: "Site",
    qdev: "QDEV",
    lessons: "Lessons",
    progress: "Your progress",
    playground: "Playground",
    runbook: "Runbook",
    credentials: "Credentials",
    pricing: "Pricing",
    review: "Review",
    reviewDue: {
      one: "Review, {{count}} card due",
      other: "Review, {{count}} cards due",
    },
    glossary: "Glossary",
    changelog: "Changelog",
    privacy: "Privacy",
    github: "GitHub",
    skipToContent: "Skip to content",
    signIn: "Sign in",
    language: "Language",
    languageMenu: "Choose language",
  },
  footer: {
    copyright: "© 2026 QDEV INC",
    qdevHome: "QDEV, home",
    agents: "For AI agents",
    ariaLabel: "Footer",
  },
  notFound: {
    eyebrow: "404",
    title: "This page does not exist",
    body: "The address may be mistyped, or the page may have moved when Quantum Learner became Learn on quantumdev.io.",
    home: "Go to the home page",
    curriculum: "Browse the curriculum",
    glossary: "Open the glossary",
  },
  foundingTen: {
    label: "Founding Ten",
    ariaLabel: "The Founding Ten — {{claimed}} of {{total}} places claimed",
  },
  lang: {
    en: "English",
    es: "Español",
  },
  schedule: {
    tomorrow: "tomorrow",
    inDays: {
      one: "in {{count}} day",
      other: "in {{count}} days",
    },
  },
  reps: {
    scheduleAdded: "Added to your review — back {{phrase}}.",
    scheduleReviewed: "Reviewed — next review {{phrase}}.",
    scheduleAssisted: "You looked at the answer first, so this card comes back {{phrase}}.",
    scheduleGuessed: "You marked this as a guess, so this card will come back more often. Back {{phrase}}.",
    confidenceLegend: "How sure are you?",
    confidenceSure: "Sure",
    confidenceGuessing: "Guessing",
    explainRight: "Why",
    explainWrong: "What happened",
    dslSyntax:
      "One gate per line, qubits numbered from 0: H 0 · X 1 · RY 0 1.57 · CNOT 0 1 (control, then target)",
    dslPlaceholder: "Type a gate, for example H 0",
    emptyProgram: "Write at least one gate, one per line, as in H 0.",
    yourCircuit: "Your circuit",
    targetState: "Target",
    compareLabel: "Your state and the target",
    nextStep: "Next step",
    showNextStep: "Show the next step",
    compareCloseLabel: "Close",
    compareClose: "The difference is smaller than the figures shown.",
    compareCloser: "At {{basis}}: yours {{learner}}, target {{target}}.",
  },
  keep: {
    yourAnswerRight: "Your answer: {{answer}}. Correct.",
    yourAnswerWrong: "Your answer: {{answer}}. Not quite.",
    tryAgain: "Try again",
    dueBlank:
      "You answered this before. It is due for review, so it starts blank. If you look at your last answer first, this card comes back tomorrow.",
    showAnswer: "Show my last answer",
    restoredSource: "Your last version, kept in this browser.",
    solvedDue:
      "You solved this before. It is due for review, so the editor starts from the starter. If you look at your last version first, this card comes back tomorrow.",
    showVersion: "Show my last version",
    resetStarter: "Reset to starter",
    resetDone: "Editor restored to the starter.",
  },
  marked: {
    chooseOne: "Choose one",
    chooseAll: "Select every right answer",
    typeNumber: {
      one: "Type the number",
      other: "Type a number in each box",
    },
    numberHelp: "A decimal, a fraction or a percentage all work: 0.5, 1/2, 50%.",
    check: "Check answer",
    dontKnow: "I don't know",
    pickFirst: "Pick an answer first, or press I don't know.",
    fillFirst: "Type a number in every box first, or press I don't know.",
    unreadable:
      "“{{entry}}” does not read as a number, so nothing was marked. Write it like 0.5, 1/2 or 50%.",
    lastAnswer: "Your last answer, kept in this browser.",
    hereIsTheAnswer: "Here is the answer.",
    optionRight: "right answer",
    optionPickedRight: "your pick, right",
    optionPickedWrong: "your pick, wrong",
    boxRight: "Right",
    boxWrong: "Not quite.",
    theNumber: "The number is {{answer}}.",
    theNumberWithin: "The number is {{answer}}. Anything within {{tolerance}} of it is right.",
    missedRight: {
      one: "You left out {{count}} right answer. It is marked above.",
      other: "You left out {{count}} right answers. They are marked above.",
    },
    explanation: "Explanation",
  },
  task: {
    eyebrow: "Applied task",
    example: "One full reply to compare yours with",
    codeRegion: "Code in the reply",
    tableRegion: "Table in the reply",
  },
  python: {
    outputHeading: "Output",
    errorHeading: "Error",
    errorAtLine: "Line {{line}}: {{error}}",
    calledFrom: "Called from line {{line}}.",
    braketName: "{{from}} is the Qiskit name. Braket calls it {{to}}.",
    braketNameAngleLast: "{{from}} is the Qiskit name. Braket calls it {{to}} and takes the angle last, after the qubits.",
    notQiskit: "Qiskit is not installed here. Use Braket: from braket.circuits import Circuit",
    showTraceback: "Show full traceback",
    traceback: "Full traceback",
    errorSource: "The line with the error",
    noCircuit: "Assign your circuit to a variable named circuit.",
  },
  review: {
    eyebrow: "Spaced repetition",
    heading: "Review",
    body:
      "Cards you have studied resurface here exactly when you are about to forget them. A few minutes now keeps the whole curriculum fresh.",
    dueCount: {
      one: "{{count}} due now",
      other: "{{count}} due now",
    },
    trackedCount: {
      one: "{{count}} card tracked",
      other: "{{count}} cards tracked",
    },
    pageStatus: "{{due}} due · showing {{shown}} (about {{minutes}} min)",
    pageDone: "{{due}} due · this page is done",
    aboutMinutes: "about {{minutes}} min",
    nextPage: {
      one: "Next {{count}}",
      other: "Next {{count}}",
    },
    nextPageNote: "Cards you leave unanswered come back after the rest.",
    sessionCompleteTitle: "Session complete — every due card reviewed.",
    sessionRevisitTitle: {
      one: "Session done, {{count}} to revisit",
      other: "Session done, {{count}} to revisit",
    },
    sessionRevisitSub:
      "Missed cards come back tomorrow. You can try them again below.",
    reread: "Re-read: {{chapter}}",
    rereadLesson: "Re-read the lesson",
    tryAgain: "Try again (does not change the schedule)",
    showAnswered: "Show the card as you left it",
    hideAnswered: "Hide the card as you left it",
    emptyNoCards: "No cards yet",
    emptyUpToDate: "Nothing due — you're caught up",
    emptyNoCardsHint:
      "Work through a lesson and answer its questions to start building a review schedule.",
    nextDue: {
      one: "Next review: {{date}}, {{count}} card.",
      other: "Next review: {{date}}, {{count}} cards.",
    },
    addReminder: "Add a reminder to my calendar",
    reminderTitle: "Quantum Learner review",
    reminderBody: {
      one: "{{count}} card is due for review.",
      other: "{{count}} cards are due for review.",
    },
    dueLabel: "Due",
    reviewedLabel: "Reviewed",
    itemSr: "Review item {{i}} of {{n}} — {{kind}}{{done}}",
    itemReviewedSuffix: ", reviewed",
    itemRevisitSuffix: ", to revisit",
    revisitLabel: "To revisit",
    openLesson: "Answer it in the lesson",
    cannotAsk: "This card cannot be marked here right now.",
    stuckSummary: "Stuck? Show a correct answer",
    kindLabels: {
      challenge: "Circuit challenge",
      predict: "Prediction",
      bloch: "Bloch target",
      cost: "Cost estimate",
      debug: "Fix the circuit",
      expect: "Expectation value",
      recall: "Recall",
      unknown: "Other",
    },
  },
  reviewCard: {
    eyebrow: "Recall",
    inARow: {
      one: "{{count}} in a row",
      other: "{{count}} in a row",
    },
  },
  quiz: {
    eyebrow: "Quiz",
    hint: "Hint",
    hideHint: "Hide hint",
    hintLabel: "Hint",
    progress: "{{answered}} of {{total}} answered, {{right}} right",
    score: "{{right}} of {{total}} right",
    placementRule:
      "Get {{pass}} of the {{total}} right and you can start at {{lesson}}. Answer them all to see your result.",
    placementPass: "You can start at {{lesson}}.",
    placementStart: "Start with {{lesson}}",
    placementFail: "Starting at {{lesson}} takes {{pass}} of {{total}}.",
    lastResult: "Your last result",
    readFirst: "Read these chapters first:",
    readAgain: "These chapters teach what you missed:",
    startAgain: "Start again",
    startAgainNote: "This clears the answers above. Your review schedule stays as it is.",
    parseError: "quiz parse error",
  },
  workspace: {
    valveDueNow: "Due now",
    valveDueReps: {
      one: "{{count}} Rep due today",
      other: "{{count}} Reps due today",
    },
    valveRetainedOne: {
      one: "{{count}} is a retained skill",
      other: "{{count}} are retained skills",
    },
    valveRetainedWarning:
      "— a miss resets {{them}} to a 1-day interval.",
    valveThemOne: "it",
    valveThemOther: "them",
    ctaReview: {
      one: "Review {{count}} card",
      other: "Review {{count}} cards",
    },
    ctaStart: "Find where to start",
    ctaContinue: "Continue {{title}}",
    ctaLab: "Open the lab",
    headlineNoTracked: "You have not answered a question yet.",
    headlineNothingDue: "Nothing is due right now.",
    headlineNextDue: {
      one: "Nothing is due. Next Rep in {{count}} day.",
      other: "Nothing is due. Next Rep in {{count}} days.",
    },
  },
  home: {
    continueReading: "Continue: {{title}}",
    nextLesson: "Next: {{title}}",
    reviewFirst: {
      one: "Review {{count}} due card first",
      other: "Review {{count}} due cards first",
    },
    eyebrow: "Learn quantum computing, hands-on",
    headlineLead: "Master quantum computing",
    headlineDimPre: "from",
    headlineDimPost: "to production",
    subtitle:
      "From circuit fundamentals to production hybrid workloads — a live playground, notebooks that run in your browser, and a path to real quantum hardware. Free, no install.",
    subtitleWithTutor:
      "From circuit fundamentals to production hybrid workloads — a live playground, a path to real quantum hardware, and an AI tutor in the margin. The lessons are free, right in your browser.",
    signIn: "Sign in",
    startFirstLesson: "Start the first lesson",
    exploreCurriculum: "Explore the curriculum",
    findStart: "Find where to start",
    startHeading: "Where to start",
    startIntro: "Read down the list and stop at the first line that fits you.",
    startRows: {
      "0": "Multiplying a matrix by a column of numbers, by hand, is new to me or long forgotten.",
      "1": "I can do that. I can't yet say how likely a 1 is when I measure 0.6|0⟩ + 0.8|1⟩.",
      "2": "I can do both.",
    },
    startWith: "Start with {{section}}",
    startUnsure: "Not sure? The placement quiz has ten questions and marks your answers. With seven right you can start at Foundations. With fewer, it lists the chapters to read first.",
    startQuiz: "Take the placement quiz",
    sceneFridgeAlt:
      "A dilution refrigerator, the cooling stage of a superconducting quantum computer: five stacked plates joined by posts, with coils and cables between them",
    sceneBlochAlt:
      "A wireframe Bloch sphere with a state vector pointing from its centre to its surface, above concentric ripples",
    sceneMotionPause: "Pause motion",
    sceneMotionPlay: "Play motion",
    poweredBy: "Powered by",
    hudLive: "Simulator live · in-browser",
    hudCounts: "{{sections}} sections · {{notebooks}} notebooks",
    badgeFree: "Free",
    badgeInBrowser: "In-browser",
    badgeNoInstall: "No install",
    notebooksCount: {
      one: "{{count}} notebook",
      other: "{{count}} notebooks",
    },
    featuresHeading: "One place to learn, build, and run",
    bandPlaygroundKicker: "Playground",
    bandPlaygroundTitle: "Sketch circuits, see the quantum state instantly",
    bandPlaygroundBody:
      "Compose gates in a live editor and watch amplitudes, probabilities, and a publication-style circuit diagram redraw on every keystroke. Save circuits locally, share them by URL, and export standard OpenQASM whenever you want to leave.",
    bandPlaygroundCta: "Open the playground",
    bandHardwareKicker: "Real hardware",
    bandHardwareTitle: "Graduate from simulator to real QPUs",
    bandHardwareBody:
      "When an algorithm is ready, the notebooks send it to real quantum processors through Amazon Braket, from your own AWS account. Every run prints its estimated cost before it is submitted, and per-device shot ceilings keep spending in check.",
    bandHardwareCta: "Read the hardware lesson",
    bandCurriculumKicker: "Curriculum",
    bandCurriculumTitle: "Learn by running real notebooks",
    bandCurriculumBody:
      "{{notebooks}} hands-on notebooks across {{sections}} sections take you from your first qubit to production hybrid quantum-classical jobs. Most run directly in your browser — no installation, no setup, just a free account.",
    bandCurriculumBodyNoAccount:
      "{{notebooks}} hands-on notebooks across {{sections}} sections take you from your first qubit to production hybrid quantum-classical jobs. Most run directly in your browser — no installation, no setup, no account.",
    bandCurriculumCta: "Browse the learning path",
    bandTutorKicker: "AI tutor",
    bandTutorTitle: "An AI tutor that knows exactly where you are",
    bandTutorBody:
      "Every lesson carries Ask the margin: press Cmd-K or Ctrl-K, ask what confuses you, and a Claude-powered tutor streams an answer grounded in the exact page you are reading — no tab-switching, no pasting context. A free account has {{trial}} questions; after that, questions cost credits.",
    bandTutorCta: "Meet it inside any lesson",
    toolChallengesTitle: "Challenges that grade themselves",
    toolChallengesBody:
      "Lessons end with hands-on checks — predict a measurement, debug a circuit, estimate a QPU bill — graded instantly in your browser, so you know an idea stuck before you build on it.",
    toolReviewTitle: "Spaced-repetition review",
    toolReviewBody:
      "Key ideas become review cards automatically. A daily queue resurfaces each one right before you would forget it.",
    toolGlossaryTitle: "A glossary that teaches",
    toolGlossaryBody:
      "{{count}} terms with precise definitions, rendered math, and links back to the lessons where each idea is built.",
    accountEyebrow: "Your workspace",
    accountHeading: "Create a free account, keep everything in sync",
    accountBody:
      "One account carries your lesson progress, review cards and saved circuits across devices.",
    progressLocal:
      "Your progress is kept in this browser. Download a copy from the Runbook to keep it or move it to another browser.",
    accountHeadingLocal:
      "Your progress stays in this browser",
    accountBodyLocal:
      "Lesson progress, review cards and saved circuits are kept on this device. Clearing this site's data erases them, and some browsers clear it themselves after a stretch without visits, so download a copy from the Runbook.",
    accountReassurance: "No credit card — the entire curriculum and simulator are free.",
    accountReassuranceNoAccount:
      "No account and no credit card — the entire curriculum and simulator are free.",
    learningPath: "Learning Path",
    sectionsCount: {
      one: "{{count}} section",
      other: "{{count}} sections",
    },
    summaryFallback: "Hands-on lessons and exercises.",
    notebookCount: {
      one: "{{count}} notebook",
      other: "{{count}} notebooks",
    },
    glossaryEyebrow: "Reference",
    glossaryTitle: "Glossary",
    glossaryBody:
      "Look up any quantum term, A to Z — each linked to the lesson that teaches it.",
    glossaryCta: "Browse terms",
    glossaryAria: "Glossary, an A to Z reference of quantum terms",
    playgroundMockTitle: "Live editor",
    playgroundMockProbs: "Measurement probabilities",
    tutorMockTitle: "Ask the margin",
    tutorMockReading: "Reading: 04 — Quantum Algorithms",
    tutorMockQuestion: "Why does Grover's search only need about √N queries?",
    tutorMockAnswer:
      "Each Grover iteration rotates the state a fixed angle toward the marked item, so its amplitude — not just its probability — grows with every step. Amplitudes square into probabilities, which is where the quadratic speedup lives: about π/4·√N iterations instead of N/2 checks.",
  },
  // Where a returning reader goes next (components/next-lesson-link.tsx).
  nextStep: {
    start: "Find where to start",
    allRead: "Every lesson is read.",
    seeProgress: "See your progress",
  },
  // Card display titles + short blurbs for the welcome curriculum grid.
  // Full GUIDE.md prose stays English until Phase 2 content translation.
  sections: {
    "00-linear-algebra": {
      title: "Linear Algebra: The Math Behind Quantum Computing",
      short: "Linear Algebra",
      summary:
        "The language quantum computing is written in, built from high-school algebra. Linear equations, matrix arithmetic, multiplication and the transpose — pure NumPy, no quantum mechanics anywhere in it.",
    },
    "00-prereqs": {
      title: "Prerequisites: From Zero to Ready-for-Quantum",
      short: "Prerequisites",
      summary:
        "Complex numbers, vectors, probability, Dirac notation and the NumPy to work with them, explained from zero. The math, code and intuition the rest of the curriculum builds on.",
    },
    "01-foundations": {
      title: "Quantum Computing Foundations",
      short: "Computing Foundations",
      summary:
        "Qubits, superposition, entanglement, and measurement — taught by running circuits, not by staring at equations alone.",
    },
    "02-hardware": {
      title: "Quantum Hardware on Amazon Braket",
      short: "Hardware on Amazon Braket",
      summary:
        "What a qubit physically is, how each machine trades speed against fidelity, and what QPU time actually costs before you spend a cent.",
    },
    "03-algorithms": {
      title: "Quantum Algorithms",
      short: "Algorithms",
      summary:
        "The canon, hands-on: Deutsch-Jozsa, Grover, the quantum Fourier transform, and phase estimation — built gate by gate.",
    },
    "04-quantum-ml": {
      title: "Quantum Machine Learning",
      short: "Machine Learning",
      summary:
        "Variational circuits as models: encode data, train parameterized gates, and learn what limits a quantum model.",
    },
    "05-quantum-chemistry": {
      title: "Quantum Chemistry & Biochemistry",
      short: "Chemistry & Biochemistry",
      summary:
        "Map molecular Hamiltonians onto qubits, run VQE for ground-state energies, and simulate real molecules with OpenFermion.",
    },
    "06-hybrid-jobs": {
      title: "Production Hybrid Quantum-Classical Jobs",
      short: "Production Hybrid Quantum-Classical Jobs",
      summary:
        "From notebook to production: Braket Hybrid Jobs with priority QPU access, checkpointing, and cost controls.",
    },
  },
  // Per-section gate pitches (why make an account) — richer than card summaries.
  pitches: {
    "00-linear-algebra":
      "Before the qubits, the grids of numbers. Four notebooks take you from solving two equations by hand to multiplying matrices, transposing them and reading a submatrix out of a larger one — with no calculus, no complex numbers and nothing quantum. Every idea in Prerequisites is built out of it.",
    "00-prereqs":
      "Every piece of math the curriculum uses, built from zero: complex numbers, vectors and matrices, probability, and the Python you need to drive it all. No physics degree assumed — finish this section and nothing later will feel like a leap.",
    "01-foundations":
      "Qubits, superposition, entanglement, and measurement — taught by running circuits, not by staring at equations. You will build your first Bell state in the browser and run the test that tells it apart from a pair of matched coins.",
    "02-hardware":
      "What a qubit physically is: superconducting circuits, trapped ions, and neutral atoms, and how each trades speed against fidelity. You will explore Braket's real device catalog, see how noise shapes what each machine can run, and learn what QPU time actually costs before you ever spend a cent.",
    "03-algorithms":
      "The canon, hands-on: Deutsch-Jozsa, Grover search, the quantum Fourier transform, and phase estimation. Each notebook builds the algorithm gate by gate so you see where the quantum advantage comes from — and where it does not.",
    "04-quantum-ml":
      "Variational circuits as machine-learning models: encode data into quantum states, train parameterized gates with PennyLane, and learn what decides whether a quantum model can help at all: the encoding, the cost of its gradients, and barren plateaus.",
    "05-quantum-chemistry":
      "The application quantum computers were invented for. Map molecular Hamiltonians onto qubits, run VQE to find ground-state energies, and simulate real molecules with OpenFermion — the largest section in the curriculum.",
    "06-hybrid-jobs":
      "From notebook to production: package quantum-classical workloads as Braket Hybrid Jobs with priority QPU access, checkpointing, and cost controls. This is how research code becomes something you can ship and re-run.",
  },
  common: {
    copy: "Copy",
    copied: "Copied",
    copyFailed: "Copy failed",
    close: "Close",
    closeDialog: "Close dialog",
    or: "or",
    loading: "Loading…",
    search: "Search",
    previous: "Previous",
    next: "Next",
    open: "Open",
    delete: "Delete",
    confirm: "Confirm?",
    save: "Save",
    cancel: "Cancel",
    notFound: "Not Found",
  },
  theme: {
    switchToLight: "Switch to light theme",
    switchToDark: "Switch to dark theme",
  },
  sidebar: {
    chaptersRead: "{{read}} of {{total}} chapters read",
    checks: "checks {{tried}}/{{total}} · retained {{retained}}",
    checksSr: "{{tried}} of {{total}} checks tried, {{retained}} retained",
    checksHelp:
      "Tried: you answered it and it was graded. Retained: its review interval has reached three weeks.",
    learningPath: "Learning Path",
    openMenu: "Lesson menu",
    closeMenu: "Close lesson menu",
    ofComplete: "{{completed}} of {{total}} complete",
    progressLabel: "Learning path progress",
    completed: "completed",
    navLabel: "Learning path",
    drawerLabel: "Learning path navigation",
  },
  lesson: {
    chapterMinutes: { one: "{{count}} min", other: "{{count}} min" },
    chapterInteractive: { one: "{{count}} interactive", other: "{{count}} interactive" },
    chapterRead: "Read",
    chapterUnread: "Not read yet",
    chaptersRead: "{{read}} of {{total}} chapters read",
    chapterOf: "Chapter {{n}} of {{total}}",
    equationRegion: "Equation, scrolls sideways",
    continueChapter: "Mark read and continue",
    continueTo: "Mark read and continue: {{title}}",
    finishChapter: "Mark read",
    finishThen: "Mark read, next: {{title}}",
    goOnTo: "Continue: {{title}}",
    minutesAfter: "about {{count}} min left after this one",
    // Every time below is an estimate from the lesson's or notebook's own
    // content, so each one says "about".
    aboutMinutes: "about {{count}} min",
    aboutHours: "about {{count}} h",
    lengthTotal: "About {{count}} min to work through",
    lengthLeft: "About {{count}} min left",
    lengthDone: "All {{count}} chapters read",
    lengthComplete: "Completed · about {{count}} min",
    lengthNotebooks: {
      one: "{{count}} notebook to practice in",
      other: "{{count}} notebooks to practice in",
    },
    chaptersUnread: {
      one: "{{count}} chapter not read yet",
      other: "{{count}} chapters not read yet",
    },
    practice: "Practice in a notebook",
    practiceLocal: "runs on your own machine",
    exerciseCount: { one: "{{count}} exercise", other: "{{count}} exercises" },
    notebookCount: { one: "{{count}} notebook", other: "{{count}} notebooks" },
    glossaryLink: "Glossary: {{term}}",
    checksTried: {
      one: "{{tried}} of {{count}} check tried",
      other: "{{tried}} of {{count}} checks tried",
    },
    checkTried: "Check {{n}}, tried",
    checkUntried: "Check {{n}}, not tried yet. Go to it",
    expandAll: "Open all",
    collapseAll: "Close all",
    resume: "Resume: {{n}} {{title}}",
    notebooks: "Notebooks",
    markComplete: "Mark as complete",
    onThisPage: "On this page",
    completionSaved:
      "Completion is saved on this device and counts toward your path progress.",
    runInBrowser: "Run in browser",
    // Starts with the visible label, so a voice-control user who says "Run in
    // browser" reaches it (WCAG 2.5.3), and goes on to name the notebook.
    runAria: "Run in browser: {{label}}",
    viewOnGithub: "View {{label}} on GitHub",
    copyNotebookPath: "Copy notebook path",
    runsInBrowser: "Runs in your browser",
    runsLocally: "This one needs the full Python setup, so it runs on your own machine.",
    openOnGithub: "Open on GitHub",
    downloadNotebook: "Download .ipynb",
    downloadNotebookAria: "Download {{label}} as a notebook file",
    openOnGithubAria: "Open on GitHub: {{label}}",
    notebooksLargerScreen: "Notebooks are easiest on a larger screen.",
    labFirstStart:
      "The first notebook you run in the browser downloads about {{mb}} MB. That can take half a minute, or longer on a slow connection. Later ones start faster.",
    // Shown only where the interface language differs from the notebooks'
    // (they are written in English), so an English reader never sees these.
    notebooksInEnglish: "The notebooks are in English. The explanations are in this lesson.",
    notebookLanguageBadge: "EN",
    notebookLanguageName: "In English",
    // The notebook cards read what the lab has saved in this browser.
    exercisesPassed: "Exercises {{passed}} of {{total}} passed",
    exerciseResultsLag:
      "Exercise results show here after the lab saves your notebook: every two minutes, or at once with the lab's Save button or Ctrl+S (Cmd+S on a Mac).",
    olderCopy: "You have an older saved copy",
    olderCopyOpenLab: "Open the lab's file browser",
    olderCopyOpenLabAria: "Open the lab's file browser: {{label}}",
    olderCopyReset:
      "The lab opens your copy, so you do not see later corrections. To get the current notebook, close it in the lab, then right-click the file in the lab's file browser and choose Delete. On a touch screen, press and hold the file instead; if no menu opens, you need a mouse or trackpad. Your changes to it are deleted too.",
    // The form at the foot of a module. Its questions are in lib/feedback/questions.ts.
    feedback: {
      title: "Help improve this module",
      intro:
        "Your answers show us what to change here. Answer as many as you like. We store them without your name or account.",
      comment: "Anything else we should change?",
      commentHint: "Please leave out names, email addresses and anything private.",
      send: "Send feedback",
      sending: "Sending…",
      clear: "Clear answers",
      empty: "Pick an answer or write a comment first.",
      failed: "Your feedback was not sent. Your answers are still here, so you can try again.",
      sent: "Thank you. We received your feedback on this module.",
    },
  },
  gate: {
    sectionPreview: "Section preview",
    continueToSection: "Continue to section",
    notebookLine: {
      one: "{{count}} hands-on notebook — {{runNote}}",
      other: "{{count}} hands-on notebooks — {{runNote}}",
    },
    runAllOne: "it runs right in your browser",
    runAllMany: "all run right in your browser",
    runSome: {
      one: "{{count}} runs right in your browser",
      other: "{{count}} run right in your browser",
    },
    runNone: "built to run in your own Braket environment",
  },
  auth: {
    signIn: "Sign in",
    signInOrCreate: "Sign in or create an account",
    panelBody:
      "Quantum Learner uses your QDEV account. QDEV's own page asks for your password, then sends you back here.",
    signInWithQdev: "Sign in with your QDEV account",
    opening: "Opening QDEV's sign-in page…",
    noAccountYet: "No QDEV account yet?",
    createAccount: "Create one on quantumdev.io",
    comeBack: "Then come back to this page to sign in.",
    lessonsOpen: "The lessons, the playground and the progress in this browser need no account.",
    signingIn: "Signing you in…",
    startAgain: "Start again",
    checkingAccess: "Checking your access…",
    accountMenu: "Account",
    // Stands where a name would. QDEV gives Learn no name and no email address.
    yourAccount: "Your QDEV account",
    workspace: "Workspace",
    signOut: "Sign out",
    // One per SIGN_IN_ERRORS in lib/login-path.ts, plus notStarted.
    errors: {
      cancelled: "Sign-in was cancelled on QDEV's page. You can try again.",
      failed: "QDEV could not sign you in. Try again.",
      expired: "That sign-in had expired or was already used. Try again.",
      incomplete: "That sign-in did not finish. Try again.",
      timeout: "QDEV took too long to answer, so the sign-in was stopped. Try again.",
      notStarted: "QDEV's sign-in page could not be opened. Check your connection and try again.",
    },
  },
  // Above the page, once sign-in is on: what this tab is not showing, and why.
  accountNotice: {
    claimLabel: "Unclaimed progress on this device",
    claimItems: { one: "item unclaimed", other: "items unclaimed" },
    claimTitle: "This browser has progress made while signed out.",
    claimBody:
      "Your account does not show it yet. Add it, or remove it from this browser if it is not yours.",
    claimAdd: "Add to my account",
    claimDiscard: "Not mine, remove it",
    claimLater: "Not now",
    elsewhereLabel: "Not signed in on this tab",
    elsewhere:
      "You are signed in to Learn in another tab, but not in this one. What you do here is kept in this browser and not in your account.",
    elsewhereSignIn: "Sign in here",
  },
  deleteAccount: {
    title: "Delete your Learn data",
    blurb: "Removes the learning progress Quantum Learner holds for you. Asks for confirmation first.",
    intro: "This permanently removes:",
    itemProgress: "your synced progress on the server",
    itemPrefs: "your email reminder preference",
    itemLocal:
      "this browser's copy of your progress, with your last answers, the chapters you have read and your place in each lesson",
    // Shown only when this browser holds progress no account has claimed.
    alsoSignedOut: {
      one: "Also remove the {{count}} item of progress made in this browser while signed out. Leave this unticked if it is someone else's: it then stays in this browser.",
      other:
        "Also remove the {{count}} items of progress made in this browser while signed out. Leave this unticked if they are someone else's: they then stay in this browser.",
    },
    keeps: "Your QDEV account stays open. You are signed out at the end.",
    keepsBilling:
      "Your QDEV account, your plan, your credits and your payment records stay as they are. You are signed out at the end.",
    noUndo: "There is no undo and no recovery period.",
    confirmLabel: "Type the word below to confirm:",
    deleting: "Deleting…",
    submit: "Delete my Learn data",
    // Followed by the link, as one sentence.
    closeIntro: "Your account is with QDEV. Delete your Learn data first, then",
    closeLink: "close your QDEV account on quantumdev.io",
    closeEndsPlan:
      "Closing it ends a Learn plan at once, with no refund for the time left, and you lose any unused credits, bought ones included.",
    progressFailed:
      "Your synced progress could not be deleted from the server. Nothing was deleted. Try again.",
    prefsFailed: "Your email reminder preference could not be deleted. Nothing was deleted. Try again.",
    prefsFailedAfter:
      "Your synced progress was deleted from the server, but your email reminder preference was not. Try again to finish.",
  },
  tutor: {
    ask: "Ask",
    stop: "Stop",
    thinking: "Thinking…",
    checking: "Checking your account…",
    answerReady: "Answer ready.",
    title: "Ask the margin",
    ariaAsk: "Ask about this lesson",
    ariaDialog: "Lesson tutor",
    ariaClose: "Close tutor",
    groundedIn: "Grounded in:",
    emptyHint:
      "Ask anything about this lesson. I answer only from the lesson text and will nudge you with a question before handing over the full answer.",
    youAsked: "You asked:",
    questionLabel: "Your question",
    placeholder: "e.g. why does the Z-string only act on the lower modes?",
    enterHint: "Enter to send, Shift+Enter for a new line",
    modelLabel: "Tutor model",
    modelOption: "{{model}} (about {{credits}})",
    credits: {
      one: "{{n}} credit",
      other: "{{n}} credits",
    },
    balance: "Balance: {{credits}}",
    trialLeft: {
      one: "{{n}} free question left",
      other: "{{n}} free questions left",
    },
    costTrial: "free question",
    costNothing: "no charge",
    // The server finishes and charges the answer whether or not it is read.
    stopped: "Stopped. The tutor had already started, so this question still counts.",
    cutShort: "This answer reached its length limit and stops here. To go on, ask for the rest as a new question.",
    signIn: "Sign in or create an account",
    seePricing: "See plans and credits",
    checkAgain: "Check again",
    // With `needed` from the server, in place of refusal.not_enough_credits.
    creditsNeeded:
      "Your balance has to cover {{credits}} before this question starts: that is the longest answer this model could give. You pay only for the real length. Nothing was charged.",
    // One sentence per code in TUTOR_CODES (lambda/tutor/tutor-core.mjs), and two
    // for what only the browser can see. A test holds the two lists together.
    refusal: {
      sign_in: "The tutor needs a free QDEV account. A new account has {{n}} free questions. The lesson stays open without one.",
      not_in_plan: "Your plan does not include that model. Choose another one, or see what each plan has.",
      not_enough_credits: "Your credits do not cover this question. Nothing was charged.",
      spending_paused:
        "A refund or dispute left {{owed}} owed, so spending is paused until that is settled. Nothing was charged.",
      trial_used: "You have used your {{n}} free questions. A plan has credits for more.",
      trial_day_limit:
        "You have sent too many free questions today, counting the ones that got no answer. You can ask again after midnight UTC.",
      trial_off: "Free questions are not available right now. The ones you have left are not lost.",
      trial_paused: "Free questions have run out for today, for everyone. They come back at midnight UTC. This one did not count.",
      rate_limited: "Too many questions in a short time. Wait a minute and try again. Nothing was charged.",
      duplicate: "This question was already sent. Nothing more was charged.",
      unavailable: "The tutor is not available right now. Try again later. Nothing was charged.",
      unknown_lesson: "The tutor does not have this lesson. Nothing was charged.",
      bad_request: "The tutor could not read that question. Nothing was charged.",
      too_long: "That question is too long. Shorten it and send it again. Nothing was charged.",
      declined: "The tutor declined to answer that. Try asking it another way. Nothing was charged.",
      failed: "Something went wrong before the answer was finished. Nothing was charged. Try again.",
      unreachable: "Could not reach the tutor. Check your connection.",
      interrupted: "The connection was lost before the answer was finished. If the tutor finished it, the question still counts.",
    },
  },
  glossaryUi: {
    searchLabel: "Search glossary terms",
    searchPlaceholder: "Search terms...",
    jumpToLetter: "Jump to letter",
    jumpTo: "Jump to {{letter}}",
    termCount: {
      one: "{{count}} term",
      other: "{{count}} terms",
    },
    noMatch: "No terms match \"{{query}}\".",
    copyLink: "Copy link",
    copyLinkAria: "Copy link to this term",
    seeAlso: "See also",
    short: {
      "00-linear-algebra": "Linear Algebra",
      "00-prereqs": "Prerequisites",
      "01-foundations": "Foundations",
      "02-hardware": "Hardware",
      "03-algorithms": "Algorithms",
      "04-quantum-ml": "Quantum ML",
      "05-quantum-chemistry": "Chemistry",
      "06-hybrid-jobs": "Hybrid Jobs",
    },
    pageTitle: "Glossary",
    pageBody:
      "An A–Z reference of quantum computing terms, from qubits and gates to VQE and QAOA, each linked to the lesson that teaches it.",
    allTerms: "All terms",
    moreIn: "More in {{section}}",
    onwardHeading: "Keep going",
    learnIt: "Learn it in {{section}}: {{chapter}}",
    openLesson: "Open the {{section}} lesson",
    tryIt: "Try it in the playground",
  },
  workspaceUi: {
    title: "Workspace",
    // The page's name while accounts are off: the same words as its nav link.
    titleLocal: "Your progress",
    loading: "Loading your workspace",
    redirecting: "Redirecting to sign in…",
    noAccounts: "This site has no accounts yet. What you see here is stored in this browser. The Runbook can download a copy.",
    signedOut:
      "You are not signed in. What you see here is stored in this browser. The Runbook can download a copy.",
    fullLedger: "Full ledger →",
    noSkills: "No skills tracked yet. Answer a check in a lesson and it shows here.",
    days: "{{count}} d",
    recordsTitle: "Records",
    recordsSub: "shortest solutions you have found",
    gates: {
      one: "{{count}} gate",
      other: "{{count}} gates",
    },
    modulesComplete: "{{done}} of {{total}} modules complete",
    runInBrowser: "{{count}} notebooks run in-browser",
    notebookCounts: "{{total}} nb · {{runnable}} run",
    openNotebook: "Open ↗",
    openNotebookAria: "Open {{label}} in the browser lab",
    noRunnable: "No browser-runnable notebooks in this module.",
    viewOnGithub: "View on GitHub ↗",
    spectrumHeading: "Retention spectrum: skills by memory stability",
    spectrumLabel: {
      one: "Retention spectrum: {{count}} skill tracked. {{maturing}} maturing (interval under {{days}} days), {{retained}} retained ({{days}} days or more). By interval: {{bins}}.",
      other: "Retention spectrum: {{count}} skills tracked. {{maturing}} maturing (interval under {{days}} days), {{retained}} retained ({{days}} days or more). By interval: {{bins}}.",
    },
    spectrumTracked: "tracked",
    viewDistribution: "View distribution",
    distributionCaption: "Tracked skills by memory-stability interval, split at the {{days}}-day retention threshold",
    localOnly: "This device only — progress is stored locally",
    syncFailed: "Sync failed",
    notYetSynced: "Not yet synced",
    curriculum: "Curriculum",
    theLab: "The lab",
    sectionGroup: "Curriculum section",
    skillsRetention: "Skills in proven retention",
    skillsRetentionSub: "the mastery you can't cram",
    skillsRetentionSr: "skills in proven retention",
    keptSharp: "kept sharp this week",
    withinReach: "Within reach",
    mastery: "Mastery",
    consistency: "Consistency",
    hardware: "Hardware",
    allCredentials: "All {{group}} credentials earned.",
    allCredentialsLink: "All {{n}} credentials →",
    rungProgress: "{{current}} of {{target}} {{unit}}",
    // Plural PAIRS even though English does not inflect here ("1 to go" / "3 to go").
    // resolveLeaf() picks a form per dictionary independently, so a plain string on
    // this side would still render — but es.ts's verb DOES inflect ("falta 1" /
    // "faltan 3"), and these two keys shipped as plain strings in BOTH dictionaries,
    // which is how "faltan 1" reached every track (mastery 4→5, consistency 3→4,
    // hardware 2→3 runs all pass through distance === 1). Matching the shape is what
    // stops the next editor copying an uninflected English leaf into a locale that
    // needs the branch. Same deliberate idiom as credentialsUi.consistencyEvidence.
    distanceToGo: {
      one: "{{distance}} to go",
      other: "{{distance}} to go",
    },
    distanceUnitToGo: {
      one: "{{distance}} {{unit}} to go",
      other: "{{distance}} {{unit}} to go",
    },
    // Unit nouns for the Within-reach readouts. Plural pairs, because each render
    // site agrees the noun with a DIFFERENT number (the target in the progress
    // readout, the distance in the "to go" line) — one baked English suffix could
    // not serve both, and Spanish agreement makes the difference visible.
    unitInRetention: "in retention",
    unitRun: {
      one: "run",
      other: "runs",
    },
    unitShot: {
      one: "shot",
      other: "shots",
    },
    checkingHardware: "Checking your hardware record…",
    hardwareUnavailable: "Hardware record unavailable.",
    allHardware: "All hardware credentials earned.",
    fits: "fits",
    outOfAllowance: "out of allowance",
    interval: "Interval",
    skills: "Skills",
    state: "State",
    maturing: "maturing",
    retained: "retained",
  },
  playgroundUi: {
    title: "Playground",
    compose: "Compose",
    state: "State",
    hardware: "Hardware",
    sampling: "Sampling",
    saved: "Saved circuits",
    circuitName: "Circuit name",
    copyShare: "Copy share link",
    linkCopied: "Link copied:",
    linkNotCopied: "The clipboard is not available here. The link:",
    copyQasm: "Copy OpenQASM",
    openQasm: "OpenQASM 3.0",
  },
  runbookUi: {
    title: "Runbook",
    body:
      "Your mastery ledger: skills carried into proven spaced-repetition retention, your weekly streak, and a contribution graph of every day you practiced.",
    longestStreak: "Longest streak",
    week: {
      one: "week",
      other: "weeks",
    },
    activeThisWeek: "Active this week",
    modulesComplete: "Modules complete",
    dueToReview: "Due to review",
    inactive: "Inactive",
    active: "Active",
    skillsRetention: "Skills in proven retention",
    emptyTitle: "Your Runbook is empty — for now.",
    emptyBody:
      "Answer your first question in a lesson and it lands here. Every day you practice marks the graph; every skill you keep sharp raises the count above it.",
    startLesson: "Start a lesson",
    goToReview: "Go to review",
    backupHeading: "Backup",
    backupLocalOnly: "Your progress is stored in this browser and nowhere else.",
    backupBody: "Download a copy to keep it safe, or to move it to another browser.",
    backupDownload: "Download my progress",
    backupRestore: "Restore from file",
    backupRestoreNote:
      "Restoring merges the file with what is already here. Nothing is removed, and newer progress is kept.",
    backupSavedLabel: "Downloaded",
    backupNothingLabel: "Nothing to download",
    backupNothingToSave: "This browser has no progress yet.",
    backupRestoredLabel: "Restored",
    backupRestored: {
      one: "{{count}} item added or updated.",
      other: "{{count}} items added or updated.",
    },
    backupNothingNew: "Everything in that file was already here.",
    backupSkipped: {
      one: "{{count}} entry was not valid and was left out.",
      other: "{{count}} entries were not valid and were left out.",
    },
    backupRefusedLabel: "Not restored",
    backupInvalid: "That file is not a progress backup. Nothing was changed.",
    backupEmptyFile: "That file had no progress in it. Nothing was changed.",
    backupTooLarge: "That file is too large to be a progress backup. Nothing was changed.",
    backupUnreadable: "That file could not be read. Nothing was changed.",
    backupCopy: "Copy backup as text",
    backupCopiedLabel: "Copied",
    backupCopiedDetail: "The same text is in the field below, to select and copy by hand.",
    backupCopyField: "Backup text",
    backupPasteField: "Paste a backup",
    backupPasteRestore: "Restore from text",
  },
  credentialsUi: {
    title: "Credentials",
    pageTitle: "Your credentials",
    pageBody:
      "Each medal is earned, not awarded — struck from work you can point to. Mastery medals reflect what you hold in retention right now, so they mean exactly what they say.",
    // The earned count carries its own emphasis span, so it stays OUTSIDE this
    // template. Both locales lead with the number, so no word order is lost —
    // a locale that put the count last would need the whole sentence in the key.
    earnedOfTotal: "of {{total}} earned",
    completion: "Completion",
    mastery: "Mastery",
    consistency: "Consistency",
    hardware: "Hardware",
    completionBlurb: "Modules carried to the end.",
    masteryBlurb: "Skills held in proven, spaced-repetition retention.",
    consistencyBlurb: "Weeks of showing up, unbroken.",
    hardwareBlurb:
      "Circuits run on a real quantum computer, through Amazon Braket.",
    // The four medal states. Each is the medal's own chip WORD, so every one of
    // them reaches a screen reader — translating three and leaving one English
    // would break exactly that guarantee.
    earned: "Earned",
    locked: "Locked",
    outOfReach: "Out of reach",
    unverified: "Unverified",
    outOfReachDetail: "{{requirement}} — out of reach on your remaining sponsored budget.",
    // The lab record. The two counts keep their emphasis spans, so the line is
    // assembled from a label, two plural clauses, and the device tail — the same
    // order in both locales.
    recordLabel: "Your record:",
    recordRuns: {
      one: "{{n}} completed run",
      other: "{{n}} completed runs",
    },
    recordShots: {
      one: "{{n}} shot",
      other: "{{n}} shots",
    },
    recordDevice: "on IQM Garnet.",
    allowanceLead: "Earning all three takes:",
    allowancePlan: "{{runs}} runs totalling {{shots}} shots — {{cost}}",
    allowanceTail:
      "If your account holds a hardware allowance, it is one-time and does not refill — how you spend it decides which of these you can still earn.",
    runOnGarnet: "Run on IQM Garnet",
    unverifiedNote:
      "Couldn't verify your hardware record — these medals show as unverified, not locked. Reload to retry.",
    // The SAME medal state (unverified — the record is genuinely unknown, so nothing
    // may be shown as earned or as locked), with the one explanation a throttle
    // licenses. The generic note above ends "Reload to retry", which under a rate
    // limit is advice that makes the situation worse: an immediate reload is another
    // blocked request. This is also the sentence that stops one throttle reading as
    // three different diagnoses on /workspace — it agrees with qpuUi.rateLimitedService.
    unverifiedThrottledNote:
      "Too many requests in a short window, so your hardware record couldn't be checked — these medals show as unverified, not locked. This is a rate limit, not an outage; wait a minute before reloading.",
    // Tier DISPLAY titles, keyed by group (and metric) + threshold. The tier
    // constants in lib/credentials.ts keep their English `title` as stable
    // identity — HARDWARE_TIERS is deep-equal locked to the cross-package fixture
    // lambda/qpu/__fixtures__/hardware-ladder.json — so a `titleKey` field on the
    // tier objects would break that lock. The key is derived from the tier instead.
    tiers: {
      mastery: {
        "1": "First retention",
        "5": "Practiced",
        "15": "Fluent",
        "30": "Deep",
        "50": "Command",
      },
      consistency: {
        "4": "Consistent",
        "12": "Committed",
        "26": "Relentless",
      },
      hardware: {
        runs: {
          "1": "Ran on real hardware",
          "3": "Run series",
        },
        shots: {
          "1000": "Deep sample",
        },
      },
    },
    completionRequirement: "Complete the {{title}} module",
    completionEvidence: "Completed the {{title}} module",
    masteryRequirement: {
      one: "Hold {{n}} skill in proven retention",
      other: "Hold {{n}} skills in proven retention",
    },
    masteryEvidence: {
      one: "{{n}} skill in proven retention",
      other: "{{n}} skills in proven retention",
    },
    consistencyRequirement: {
      one: "Practice {{n}} week in a row",
      other: "Practice {{n}} weeks in a row",
    },
    consistencyEvidence: {
      // English does not inflect here; Spanish does ("semana"/"semanas"), and the
      // plural pair is what carries that across.
      one: "A {{n}}-week streak",
      other: "A {{n}}-week streak",
    },
    // The hardware requirement grammar BRANCHES on the tier's metric: a shots tier
    // rendered through the runs template would read "Complete 1000 runs on real
    // hardware". Two separate keys keep that structural guarantee inside the
    // dictionary too — no locale can collapse them back into one sentence.
    hardwareRunsRequirement: {
      one: "Complete {{n}} run on real hardware",
      other: "Complete {{n}} runs on real hardware",
    },
    hardwareShotsRequirement: {
      one: "Run {{n}} total shot on real hardware",
      other: "Run {{n}} total shots on real hardware",
    },
    hardwareRunsEvidence: {
      one: "{{n}} completed run on IQM Garnet",
      other: "{{n}} completed runs on IQM Garnet",
    },
    hardwareShotsEvidence: {
      one: "{{n}} shot across {{runs}}",
      other: "{{n}} shots across {{runs}}",
    },
  },
  // The real-hardware surface. Only the sentences some branch actually renders live
  // here: the rest of qpu-submit-panel.tsx is still English prose (see the panel's own
  // note), and adding keys nothing reads would be dead dictionary.
  qpuUi: {
    // Two sentences, not one, because the two failures license different claims.
    // A blocked SUBMIT provably spent nothing (the edge rejects before the Lambda
    // reserves), so it says so; a blocked BUDGET READ spent nothing either but has
    // no run to talk about, and its only job is to not read as an outage.
    rateLimitedSubmit:
      "Too many requests in a short window — no budget was spent. Wait a minute and submit again.",
    rateLimitedService:
      "Too many requests in a short window. This is a rate limit, not an outage — wait a minute and try again.",
    // The ladder's own null-record branch (LadderProgress). It sat in the panel as an
    // English module constant while Within-reach — the panel NEXT TO IT on /workspace —
    // said the same thing from workspaceUi.hardwareUnavailable, so a Spanish learner
    // read one fact in two languages side by side. Not a reuse of that key: this is the
    // money surface, and the two clauses the short line drops (the completed runs are
    // safe, and the retry) are exactly what a learner needs where medals are spent.
    recordUnavailable:
      "Your hardware record is unavailable right now, so medal progress can't be shown. Your completed runs are unaffected — reload to retry.",
    // Credit metering (wallet-funded runs).
    // "no credits were taken" is deliberate: the reservation was refused before
    // any debit, and the panel's copy contract bans unqualified "charged".
    walletBalance: "Wallet: {{credits}} credits",
    insufficientCredits:
      "This run needs {{credits}} credits and your wallet doesn't cover it. Nothing was submitted and no credits were taken — top up on the Pricing page to run on hardware.",
  },
  pricingUi: {
    title: "Pricing",
    eyebrow: "Pricing",
    headlineBefore: "The learning is",
    headlineFree: "free",
    // FUTURE TENSE ON PURPOSE. Nothing is metered yet: the tutor answers free and
    // hardware runs are not available (lambda/qpu LIFETIME_CAP_MICROS is 0).
    // This said "is metered" through five rounds of copy audit — the largest text on
    // the page asserting the one thing the page was being corrected for, invisible
    // because the suite pinned the exact string. Flip back to "is metered" in the same
    // commit that lands wallet billing, not before.
    headlineAfter: ". The metal will be metered.",
    heroBody:
      "The entire curriculum, simulator, and playground are free with a free account — forever. One credit wallet will meter what actually costs real money: AI tutoring and paid cloud compute — real quantum hardware and the managed simulators in the rate table below. None of it is metered yet, and hardware runs are not currently available. One credit is one cent, always.",
    heroBodyNoAccount:
      "The entire curriculum, simulator, and playground are free — forever, and today they need no account. One credit wallet will meter what actually costs real money: AI tutoring and paid cloud compute — real quantum hardware and the managed simulators in the rate table below. None of it is metered yet, and hardware runs are not currently available. One credit is one cent, always.",
    creditPeg: "1 credit = $0.01",
    topUpFrom: "Top up from {{amount}}",
    principleLearning: "Learning is the product",
    principleLearningBody:
      "Lessons, notebooks, and the circuit simulator run in your browser, so we can keep them free for everyone, forever. The curriculum never moves behind the wallet.",
    principleWallet: "One wallet, pegged to the dollar",
    principleWalletBody:
      "One credit is one cent — always. Plans include credits monthly, and subscribers can top up from {{min}}; purchased credits never expire, and nothing debits them yet.",
    principleLine: "A clear line",
    // The line has to match the rate table on the same page: SIMULATOR_RATES publishes
    // SV1 and DM1 at credits per minute, so a two-item list closed by an absolute
    // "nothing else will ever cost credits" is a free promise this page's own table
    // contradicts. Name all three metered things, and keep the free side concrete.
    principleLineBody:
      "Credits will meter paid compute and paid tutoring: questions to the AI tutor, runs on real quantum hardware, and minutes on the managed cloud simulators — every rate published below. The curriculum, the browser simulator, and the playground stay free. Today none of the three is metered yet.",
    tiersHeading: "Three ways to fund the wallet",
    tiersIntro:
      "Plus and Pro include a fixed number of credits every month — never an all-you-can-eat plan, so the deal stays honest in both directions. Run out early and you can top up any whole-dollar amount at the same one-cent peg. Top-ups extend a plan rather than replace one.",
    bestForRegulars: "Best for regulars",
    forever: "forever",
    perMonth: "/ month",
    // The credit UNIT, in one place. Every credit figure on the page composes this
    // with lib/pricing.ts formatCreditNumber(): `n` is the already-grouped figure
    // and the raw count picks the form. It must never move back into the formatter
    // — the word was hardcoded English there, and it rendered inside the Spanish
    // page beside Spanish copy on the tier cards, the rate table, the estimator,
    // the wallet chip and the buy button.
    creditsCount: {
      one: "{{n}} credit",
      other: "{{n}} credits",
    },
    creditsEveryMonth: "{{credits}} every month",
    getTier: "Get {{name}}",
    // Shown on the card for the tier the caller is actually on, in place of its
    // buy button: /checkout would happily open a second subscription to the plan
    // they already hold, and the portal is where a plan is changed or cancelled.
    currentPlan: "Current plan",
    managePlan: "Manage billing",
    // The same button's name for assistive tech, where the plan is known.
    managePlanNamed: "Manage billing for {{name}}",
    planAndBilling: "Plan and billing",
    yourBilling: "Your billing",
    planLabel: "Plan",
    balanceLabel: "Balance",
    seePlans: "See plans",
    renewsOn: "Renews on {{date}}",
    endsOn: "Ends on {{date}}. It will not renew.",
    paymentFailed: "Payment failed.",
    paymentFailedBody:
      "The last payment for your subscription did not go through. Open Manage billing to update your card.",
    planPaused: "Plan paused.",
    planPausedBody: "Open Manage billing to see your subscription.",
    balanceUnavailable: "Balance unavailable.",
    balanceUnavailableBody:
      "Your plan and balance did not load. You can still open Manage billing to cancel a plan or update your card.",
    checkBalanceAgain: "Check again",
    checkingBalance: "Checking…",
    // Under a buy button that is waiting to know whether this member has a plan.
    checkingPlan: "Checking your plan…",
    buyingPaused: "You can buy a plan here once your current plan has loaded.",
    // Beside every subscribe button. The amount comes from TIERS.
    renewalTerms:
      "{{price}} every month. Renews automatically until you cancel. Cancel online at any time under Manage billing.",
    readTerms: "Read the subscription terms",
    planYouChose: "This is the plan you chose. Nothing has been charged.",
    // On the other paid card, for someone who already has a plan.
    changePlan:
      "You have {{current}}. To change to {{next}}, cancel {{current}} in Manage billing, then choose {{next}} here when {{current}} ends.",
    settleFirst:
      "You already have a subscription with a problem. Open Manage billing to fix or cancel it before you choose {{next}}.",
    planNotOnSale: "Not on sale right now.",
    salesClosed: "Sales are closed:",
    salesClosedBody:
      " new plans and top-ups cannot be bought right now. You can still manage or cancel your plan below.",
    alreadySubscribedOpening: "You already have a subscription. Opening Manage billing…",
    alreadySubscribed:
      "You already have a subscription, so a second one was not started. Open Manage billing to see it or cancel it.",
    portalFailed: "Could not open the billing portal. Please try again.",
    startFreeWhileWait: "Start free while you wait",
    launchingSoon: "Launching soon",
    launchPricing: "Before you buy:",
    launchPricingBody:
      " wallets are live, but nothing draws them down yet. Nothing is metered and hardware runs are not currently available, so a balance you buy today buys nothing today. Credits never expire and start metering when tutor and hardware billing ship.",
    earlyAccess: "Early access:",
    earlyAccessBody:
      " billing has not launched yet — these are launch prices. Nothing is metered today, and hardware runs are not currently available. When wallets go live, you fund your own from a top-up or a plan.",
    estimatorHeading: "Know the number before you run",
    estimatorIntro:
      "No quantum platform should surprise you with a bill. Price any published backend and any tutor habit here. Before a real hardware run, the workspace shows you its cost and makes you approve it.",
    ratesHeading: "Every rate, published",
    ratesAsOf: "{{date}} rates",
    ratesIntro:
      "The full price list — no enterprise-sales veil. These are the rates metering will charge: QPU runs add a flat {{fee}}-credit task fee, and managed simulators bill by the minute. The browser simulator is free and always will be.",
    aiTutor: "AI tutor",
    tutorTypicalNoTutor:
      "Typical credits per question once tutor metering ships. The tutor is not running on this site yet.",
    quantumHardware: "Quantum hardware",
    hardwarePerShotPlusFee: "Credits per shot, plus the {{fee}}-credit task fee.",
    shotRun: "{{n}}-shot run",
    creditsPerMinute: "{{n}} credits / minute",
    model: "Model",
    credits: "Credits",
    backend: "Backend",
    perShot: "Per shot",
    faqHeading: "Fair questions",
    faqLearningQ: "Is learning really free forever?",
    faqLearningA:
      "Yes. The full curriculum, the browser simulator, the playground, the glossary, and spaced-repetition review are free with a free account, no credit card. That is the product, not a trial.",
    faqLearningANoAccount:
      "Yes. The full curriculum, the browser simulator, the playground, the glossary, and spaced-repetition review are free, with no account and no credit card. That is the product, not a trial.",
    faqCreditsQ: "What do credits buy?",
    faqCreditsA:
      "Nothing yet — that is the honest answer. Nothing on the platform is metered today, and hardware runs are not currently available. When metering ships, credits will buy exactly two things: AI tutor questions and real quantum compute (QPU runs and managed cloud simulators). One credit equals one cent. The workspace shows the exact cost of any hardware run and makes you approve it before anything executes.",
    faqExpireQ: "Do credits expire?",
    faqExpireA:
      "Purchased credits never expire. Monthly Plus and Pro credits roll over for as long as the subscription is active.",
    faqBackendsQ: "Why do backends cost such different amounts?",
    faqBackendsA:
      "Because the machines really do. A trapped-ion shot on IonQ lists at roughly 180 times a superconducting shot on Rigetti. We publish every backend's rate so the price of the physics is never a mystery. Today only IQM Garnet is wired up, and hardware runs are not currently available; choosing your own backend arrives with wallet metering. Before any hardware run executes, the workspace quotes it in AWS dollars from its own table and waits for your approval.",
    faqProviderQ: "What happens when a provider changes its prices?",
    faqProviderA:
      "Hardware rates track the providers' published price sheets (currently the {{date}} revision). Nothing on this page is fetched from a provider: these credit rates are compiled into the site, and the pre-flight check before a hardware run reads its own separate table of AWS dollar rates, also compiled in. A reprice reaches either table only through a new release — which is what the revision date on the rate table records.",
    faqBuyQ: "How do I buy credits?",
    faqBuyA:
      "Right on this page: pick a plan, or top up any whole-dollar amount from ${{min}} to ${{max}} — checkout is a hosted Stripe page, and credits land in your wallet the moment payment completes. Purchased credits never expire — and nothing draws them down yet, so a balance today is a balance waiting for metering to ship.",
    faqWhenQ: "When can I buy credits?",
    faqWhenA:
      "Billing is launching soon; the prices on this page are launch pricing. Until then nothing is metered and hardware runs are not currently available — create your free account now so you are ready the moment wallets go live.",
    faqWhenANoAccount:
      "Billing is launching soon; the prices on this page are launch pricing. Until then nothing is metered, hardware runs are not currently available, and everything you need to learn is free without an account.",
    ctaHeading: "Start learning today. The wallet can wait.",
    ctaBody:
      "Everything you need to learn quantum computing is already free — just a free account, no credit card.",
    ctaBodyNoAccount:
      "Everything you need to learn quantum computing is already free, with no account and no credit card.",
    free: "Free",
    plan: "plan",
    // A refund or dispute that outran the balance leaves a debt, and while it is
    // nonzero both metered backends refuse every spend no matter what the balance
    // says. The chip carries the short label; the sentence is its description.
    spendPaused: "Spending paused",
    spendPausedDetail:
      "A refund or dispute left {{owed}} owed on this wallet. Spending is paused until that is settled, whatever the balance shows.",
    buyCredits: "Buy credits",
    buyCreditsAmount: "Buy {{amount}}",
    starting: "Starting…",
    thisRun: "This run",
    perMonthLabel: "Per month",
    perMoSuffix: " / mo",
    tutorModel: "Tutor model to price",
    modelToPrice: "Model to price",
    // Renders directly above the model chips: the chips are a forecasting control,
    // not an entitlement you can buy. Shown while there is no metered tutor;
    // modelToPriceNote takes its place when there is one.
    modelNotSelectableYetNoTutor:
      "Not selectable yet — the tutor is not running on this site yet. Price any model here to see what metering would cost.",
    // Two preset groups render on this page. They carried the same accessible
    // name, so a screen reader announced two identical "Presets" groups and the
    // only way to tell them apart was to walk into one.
    shotPresets: "Shot presets",
    questionPresets: "Question presets",
    priceHardware: "Price a hardware run",
    // A forecast, and only a forecast. This pane prices eight backends in credits;
    // only one of them (IQM Garnet) is wired to the submit path at all, and the
    // pre-flight quotes AWS dollars from a different table, so it does NOT show this
    // number. Claiming "the same estimate appears before every real submission" was
    // false twice over. The approval gate is real and stays.
    priceHardwareBody:
      "A forecast of metered pricing, not a charge. Hardware runs are not currently available; before any run executes, the workspace pre-flight quotes it in dollars at the AWS list rate — not the credit figure shown here — and nothing runs until you approve that number.",
    shots: "Shots",
    shotsValue: "{{n}} shots",
    priceTutorMonth: "Price a month of tutoring",
    priceTutorBody:
      "Typical questions — long derivations cost proportionally more. This is a forecast of metered pricing, not a charge.",
    questionsPerMonth: "Questions per month",
    questionsValue: "{{n}} questions per month",
    perShotPlusTask:
      "{{perShot}} credits per shot + {{fee}} credits per task.",
    aboutCreditsPerQ: {
      one: "{{model}} would cost about {{count}} credit per question once metering ships. {{note}}",
      other: "{{model}} would cost about {{count}} credits per question once metering ships. {{note}}",
    },
    topUpTitle: "Top up any amount",
    topUpBody:
      "{{credits}} per dollar — the $0.01 peg, always. Whole dollars from ${{min}} to ${{max}}, for subscribers who run out mid-month.",
    amountPresets: "Amount presets",
    customAmount: "Custom amount (USD)",
    invalidAmount: "Enter a whole dollar amount from ${{min}} to ${{max}}.",
    topUpFootnote:
      "Top-ups require an active plan. Purchased credits never expire, and you will see the exact amount on the Stripe checkout page before paying.",
    checkoutFailed: "Could not start checkout. Please try again.",
    // The Checkout return legs. "On the way", never "added": the webhook grants
    // the credits, so at the moment this renders the balance may not have moved.
    checkoutSuccess:
      "Payment received. Your credits are on the way — they land in your wallet once Stripe confirms the payment, which is usually a matter of seconds.",
    checkoutSuccessPlan:
      "Payment received. Your plan and credits are on the way. They appear here once Stripe confirms the payment, usually within seconds.",
    checkoutPlanArrived: "Payment received. {{name}} is active and your balance is {{credits}}.",
    checkoutCreditsArrived: "Payment received. Your balance is now {{credits}}.",
    // Followed by the support address as a link.
    checkoutLate:
      "Payment received. It has not reached your balance yet. Reload this page in a few minutes, and if nothing has changed, write to",
    checkoutCancelled: "Checkout cancelled — nothing was charged.",
    dismissNotice: "Dismiss",
    // The server's 403, said plainly. Top-ups are a subscriber convenience, so
    // "try again" is advice that cannot work for a free account — this states the
    // rule the footnote already carries, at the moment it actually bites.
    topUpNeedsPlan:
      "Top-ups need an active plan, and this account does not have one yet. Start a plan above, then come back to top up.",
    // Tier marketing (names Free/Plus/Pro stay English product names). Every bullet
    // here must be true of the deployed system TODAY — the tier cards are the point of
    // sale, so a roadmap item a buyer could read as included belongs nowhere in them.
    // The not-yet-metered status is carried by launchPricingBody/earlyAccessBody, which
    // render directly ABOVE the cards in both billing states — a buyer meets it on the
    // way to every purchase control, not after all three of them.
    freeTagline: "The entire learning platform. No card, no clock.",
    freeFootnote: "Free forever. Learning never moves behind the wallet.",
    freeF0: "Full curriculum — every section, every notebook",
    freeF1: "Unlimited browser simulation — circuits run on your machine",
    freeF2: "Playground, glossary, spaced-repetition review",
    freeF3: "Progress and saved circuits synced across devices",
    freeF3Local:
      "Progress and saved circuits kept in your browser",
    freeF4: "{{trial}} free questions to the AI tutor",
    plusTagline: "Monthly credits, included with your subscription.",
    plusFootnote: "Cancel anytime. Purchased credits never expire.",
    plusF0: "Everything in Free",
    // {{credits}} and {{bonus}} are interpolated from TIERS by tierCopy — never
    // typed here. This key read "1,900 credits every month" as literal copy, in
    // both locales, beside the grant line the card renders from the data; a
    // reprice moved one and left the card showing two different grants. It also
    // carried a comment claiming the grant is "worth less than the sticker
    // price", which pricing.test.ts contradicts: parity is the asserted FLOOR.
    plusF1: "{{credits}} every month",
    plusF2: "Credits roll over while you are subscribed",
    // The model names come from the server's own roster.
    plusTutor: "Tutor models: {{models}}",
    proTagline: "The largest monthly credit bundle.",
    proFootnote: "For the heaviest users. Cancel anytime; credits never expire.",
    proF0: "Everything in Plus",
    proF1: "{{credits}} every month — a {{bonus}}% bonus over pay-as-you-go",
    proTutor: "Tutor models: {{models}}",
    // ---- the tutor charges credits (isTutorMetered) ----
    // Each key replaces the one of the same name without "Metered". Everything here
    // is true once the tutor is metered, whether or not the store is open; hardware
    // runs are still not available.
    headlineAfterMetered: ". The AI tutor runs on credits.",
    heroBodyMetered:
      "The entire curriculum, simulator, and playground are free, forever. Credits pay for questions to the AI tutor, because every answer costs real money to run. Hardware runs are not currently available. One credit is one cent, always.",
    principleWalletBodyMetered:
      "One credit is one cent, always. Plans include credits every month, and subscribers can top up from {{min}}. Purchased credits never expire.",
    principleLineBodyMetered:
      "Credits pay for questions to the AI tutor. The curriculum, the browser simulator, and the playground stay free. Runs on quantum hardware and minutes on the managed simulators will cost credits too, at the rates below, once this site offers them.",
    launchPricingBodyMetered:
      " credits pay for questions to the AI tutor. Hardware runs are not currently available, so credits do not buy those today. Purchased credits never expire.",
    earlyAccessBodyMetered:
      " plans and top-ups are not on sale yet, and these are the launch prices. The AI tutor is open: an account without a plan has {{trial}} free questions. Hardware runs are not currently available.",
    ratesIntroMetered:
      "The full price list. Tutor questions are charged today. The hardware and managed simulator rates are published ahead of time: hardware runs are not currently available. A hardware run will add a flat {{fee}}-credit task fee, and managed simulators will bill by the minute. The browser simulator is free and always will be.",
    tutorTypical:
      "Typical credits per question. A long question or a long answer costs more. The tutor shows the exact charge after each answer.",
    faqCreditsAMetered:
      "Questions to the AI tutor. Before an answer starts, your balance has to cover the longest answer the model could give. You pay only for the real length, and an answer that fails is not charged. One credit equals one cent. Hardware runs are not currently available, so credits do not pay for quantum compute today.",
    faqTutorQ: "Which tutor models does each plan have?",
    faqTutorA:
      "An account without a plan has {{trial}} free questions to {{free}}, once. When the free questions of the whole site run out for a day, they come back at midnight UTC. Plus has {{plus}}. Pro has {{pro}}. If you cancel, purchased credits you have left still work with the Plus models.",
    faqBackendsAMetered:
      "Because the machines really do. A trapped-ion shot on IonQ lists at roughly 180 times a superconducting shot on Rigetti. We publish every backend's rate so the price of the physics is never a mystery. Hardware runs are not currently available on this site.",
    faqBuyAMetered:
      "Right on this page: pick a plan, or, with a plan, top up any whole-dollar amount from ${{min}} to ${{max}}. Checkout is a hosted Stripe page, and credits land in your wallet once the payment completes. Purchased credits never expire.",
    faqWhenAMetered:
      "Plans and top-ups are not on sale yet; the prices on this page are the launch prices. Until then an account has {{trial}} free questions to the AI tutor, and everything else you need to learn is free.",
    modelToPriceNote: "Plus has {{plus}}. Pro has {{pro}}.",
    priceTutorBodyMetered:
      "Typical questions. Long derivations cost more. This is an estimate, not a charge.",
    aboutCreditsPerQMetered: {
      one: "{{model}} costs about {{count}} credit per question. {{note}}",
      other: "{{model}} costs about {{count}} credits per question. {{note}}",
    },
    proFootnoteMetered: "For the heaviest users. Cancel anytime. Purchased credits never expire.",
    // Hardware technology descriptors for rate table
    techSuperconducting108: "Superconducting, 108 qubits",
    techSuperconducting: "Superconducting",
    techNeutralAtom: "Neutral-atom analog",
    techTrappedIon: "Trapped-ion",
    simSv1: "State-vector simulator, up to 34 qubits",
    simDm1: "Density-matrix (noise) simulator, up to 17 qubits",
    tutorNoteHaiku: "Fast and sharp — the everyday tutor.",
    tutorNoteSonnet: "Deeper reasoning for tougher derivations.",
    tutorNoteOpus: "Full-strength reasoning, circuit review.",
    tutorNoteFable: "The frontier model, for the hardest questions.",
  },
  privacyUi: {
    title: "Privacy",
    eyebrow: "Policy",
    lead:
      "The short version: your learning progress lives in your browser. Signing in is optional and uses your QDEV account. When you are signed in and sync is open, we keep a copy of that progress so it can follow you across devices, and you can delete that copy yourself.",
    whatWeStore: "What we store",
    storeLocal:
      "Without an account, everything — lesson progress, review cards, widget state — is stored only in your browser's local storage. Nothing identifies you and nothing leaves your device except the requests that fetch the site itself and anything you choose to send us, such as feedback on a module.",
    storeCircuits:
      "Circuits you save in the playground follow the same rule: they live in your browser's local storage and, if you sign in, are included in the synced progress snapshot described below.",
    storeServerIntro:
      "When you sign in, we store only what the features open on this site need, on our servers (AWS, us-east-2 region):",
    storeAccount:
      "the id of your QDEV account, a random string that stands for you. Your email address and password stay with QDEV: you enter them on QDEV's sign-in page, and this site is given neither",
    storeProgress:
      "a snapshot of your learning progress (sections completed, review-card scheduling state), in Amazon DynamoDB, keyed to your account",
    storePrefs:
      "your review-reminder email preference — off unless you turn it on — and, if you do, the date we last emailed you",
    storeHardware:
      "if you run a circuit on real quantum hardware, a record of that run (device, shot count, cost, and a hash of the circuit) to enforce hardware spending limits",
    storeBilling:
      "if you buy a plan or credits, your plan, your credit balance and a record of each payment. Stripe, our payment provider, takes your email address and card on its own page; your card details never reach us",
    storeTutor:
      "If you ask the lesson tutor a question, the question and the surrounding lesson context are sent to our tutor service (AWS, us-east-2), which forwards them to Anthropic, the AI provider, to generate the answer.",
    // The next three only while the tutor charges credits (isTutorMetered).
    storeTutorRecords:
      "For the tutor we also keep, under your account's id, how many free questions you have used, your plan and credit balance, and the credits set aside while an answer is being written. We do not keep the question or the answer.",
    storeTutorLogs:
      "Our service logs keep one record of each question for 30 days: your account's id, the model, the token counts and the credits it cost.",
    storeFeedback:
      "If you send feedback at the end of a module, we store the answers you picked, your comment, the module, the page's language and the date (AWS, us-east-2). We store no name, email address, account or network address with it, signed in or not. The comment is stored as you wrote it, so leave out anything private. A weekly summary, comments included, goes to our own inbox.",
    storeAggregates:
      "Separately from any account, our servers keep a daily count of how the site is used: how many people reached the site, how many people signed in, how many opened each lesson notebook, how many opened each course section, how many course sections a day's visitors reached, and which section a day's readers got furthest into. These counts are worked out after the fact from our web host's ordinary access logs — the records of the requests that fetch the site — and only the daily totals are kept. While a day is being counted, its requests are grouped by network address so that automated crawlers can be told apart from people, and so that one person opening the same notebook twice is counted once; those addresses are used for the count and then discarded, never written down. What we keep contains no addresses, no user agents, no request URLs and no identifier of any kind, and nothing that connects one day to another. On a quiet day, when only a handful of people visit, these totals are necessarily a coarse description of that handful's reading — but never of who they are.",
    whatWeDont: "What we don't collect",
    noAnalytics:
      "No analytics or tracking scripts in your browser. Nothing is added to the page to watch you: no analytics script, no tracking cookie, no beacon, no visitor identifier. We do count usage, but only on our own servers and only as daily totals; the section above says exactly what those totals are.",
    noAds: "No advertising, and no data is sold or shared for advertising.",
    noCookies:
      "No tracking cookies. Sign-in tokens are kept in your browser's per-tab session storage. QDEV's sign-in page, at its own address, sets the cookie that keeps you signed in there.",
    noThirdParty:
      "No third-party fonts, CDNs, or beacons — the site and its in-browser Python runtime are served from our own origin. (One exception: if our copy of the Python runtime fails to load, the browser falls back to fetching it from the public jsDelivr CDN.)",
    emails: "Emails",
    emailsBody:
      "Review-reminder emails are strictly opt-in: the default is off, and nothing is sent unless you enable them in your workspace. When enabled, you get at most one email every 7 days, and only when you actually have review cards due. Every email contains a one-click unsubscribe, and you can turn reminders off in your workspace at any time.",
    retention: "Retention and deletion",
    retentionDelete:
      "Server-side data is kept until you delete it. When you are signed in, your workspace has a \"Delete your Learn data\" control that permanently removes your synced progress, your email preference and this browser's copy, with the chapters you have read and your place in each lesson — in that order, and it stops and tells you if any step fails. Progress made in this browser while signed out is removed too if you tick the box for it. There is no undo and no recovery period. Records of payments and hardware runs are kept, and your QDEV account stays open.",
    retentionClose:
      "Your account belongs to QDEV. Delete your Learn data first, because once the account is closed you cannot sign in here to do it. On quantumdev.io you can",
    retentionCloseLink:
      "close your QDEV account",
    retentionTutor:
      "Deleting your data from your workspace does not remove the tutor's records: the number of free questions used, the plan and the credit balance stay on our servers. Write to the address below to ask about them.",
    retentionFeedback:
      "Module feedback is deleted from our database about 12 months after you send it. Nothing in it says who sent it, so we cannot find yours to remove it sooner.",
    retentionLogs:
      "Operational service logs (used for debugging and abuse prevention) are retained in AWS CloudWatch for 30 days and then deleted automatically. Our web host's access logs, which record the requests that fetch the site, are kept on the host's own schedule and are not retained by us; once a day we read the previous day's logs, produce the daily totals described above, and keep only those totals. The totals are kept indefinitely.",
    contact: "Contact",
    contactBody: "Questions about this policy or your data:",
    lastUpdated: "Last updated {{date}}.",
  },
  changelogUi: {
    eyebrow: "What's new",
    title: "Changelog",
    lead: "Every change a learner can see, newest first. The record starts here — earlier work is not listed, and nothing is announced before it is live.",
    kindNew: "New",
    kindImproved: "Improved",
    kindFixed: "Fixed",
    seeIt: "Go and see it",
    empty: "Nothing has shipped since this page began. Check back soon.",
  },
  // The hands-on layer: every lesson widget, the graders and the circuit
  // parser, the code editor, the playground and the runbook's ledger.
  // widget-source-english.test.ts keeps new words out of the components.
  widgets: {
    verdict: {
      solved: "Solved",
      wrong: "Not quite",
      error: "Could not check",
      correct: "Correct",
      fixed: "Fixed",
      onTarget: "On target",
    },
    common: {
      check: "Check",
      lockPrediction: "Lock in prediction",
      allowedGates: "Allowed gates:",
      openPlayground: "Open in Playground",
      qubits: {
        one: "{{count}} qubit",
        other: "{{count}} qubits",
      },
      copyState: "Copy state notation",
      copyPython: "Copy state as runnable Python",
      thetaAria: "Polar angle theta in radians",
      phiAria: "Azimuthal angle phi in radians",
      thetaDegrees: "Polar angle theta in degrees",
      phiDegrees: "Azimuthal angle phi in degrees",
      radians: "{{value}} radians",
      mostLikely: "Most likely outcome {{basis}} at {{pct}}.",
      rotationAria: "Rotation angle theta in radians",
      run: "Run",
      reset: "Reset",
      pauseAnimation: "Pause animation",
      playAnimation: "Play animation",
      iterations: {
        one: "{{count}} iteration",
        other: "{{count}} iterations",
      },
      seconds: "{{value}} seconds",
      nIterations: "{{n}} iterations",
      energyHa: "energy (Ha)",
    },
    best: {
      solved: {
        one: "Solved in {{count}} gate",
        other: "Solved in {{count}} gates",
      },
      fixed: {
        one: "Fixed in {{count}} gate",
        other: "Fixed in {{count}} gates",
      },
      match: " — your best is {{best}}. Can you match it?",
      isBest: " — your best.",
    },
    grade: {
      yourCircuit: "Your circuit: {{error}}",
      gateNotAllowedChallenge: "The {{gate}} gate isn't allowed for this challenge — try [{{allowed}}].",
      gateNotAllowedRep: "The {{gate}} gate isn't allowed for this Rep — try [{{allowed}}].",
      correctCircuit: "Correct — your circuit prepares the target state.",
      wrongCircuit: "Not quite — the resulting state doesn't match the target yet.",
      correctFix: "Correct — your fix prepares the target state.",
      tooManyQubits: "Your circuit uses {{n}} qubits, beyond the {{max}}-qubit limit for in-browser grading.",
      unchanged: "You haven't changed the bug yet — the circuit still prepares the same wrong state it started with.",
      changedNotTarget: "Your edit changed the state, but it doesn't match the target yet.",
      correctPy: "Correct — verified against the reference state vector.",
      wrongPy: "Your code ran, but its state doesn't match the target yet.",
      raised: "Your code raised: {{error}}",
      nonFinite: "Your circuit produced a non-finite amplitude, so it can't be graded. Check for an out-of-domain angle — np.arcsin or np.arccos of a value outside [-1, 1] returns nan, which spreads through the whole state vector.",
      unreadable: "The grader couldn't read your circuit's state vector. Run it again — if it keeps happening, reload the page to restart the Python environment.",
      graderFailed: "Python grader failed: {{error}}",
    },
    py: {
      bootFailure: "Couldn't start Python: {{error}}",
      booting: "Booting Python (first run takes a few seconds)…",
      bootingSlow: "Still starting Python — the runtime is a few megabytes and still downloading…",
      running: "Running your code…",
      runningSlow: "Still working — check your code for a loop that never ends…",
      timeout: {
        one: "Execution stopped after {{count}} second, so the Python environment was shut down and reset. Check your code for an infinite loop (like `while True:`), then run it again.",
        other: "Execution stopped after {{count}} seconds, so the Python environment was shut down and reset. Check your code for an infinite loop (like `while True:`), then run it again.",
      },
      reset: "The Python environment was reset because an earlier run timed out. Run again to restart it.",
      crashed: "The Python runtime crashed. Run again to restart it.",
      unreachable: "couldn't load the Python runtime from this site or the CDN. A network block, proxy, or ad-blocker may be preventing it — check your connection and reload.",
    },
    dsl: {
      atLine: "line {{line}}: {{message}}",
      extraToken: "{{what}}: unexpected extra token \"{{token}}\" — one instruction per line",
      qubitsCount: "qubits directive needs a non-negative count",
      cnotNeeds: "{{gate}} needs a control and a target qubit, as in {{gate}} 0 1 (control 0, target 1)",
      cnotDiffer: "CNOT control and target must differ",
      rotNeeds: "{{gate}} needs a target qubit and an angle in radians, as in {{gate}} 0 1.57",
      badAngle: "{{gate}}: bad angle \"{{angle}}\"",
      singleNeeds: "{{gate}} needs a target qubit, as in {{gate}} 0",
      unknownGate: "unknown gate \"{{gate}}\" — the gates here are {{known}}",
      maxQubits: "circuit lab supports up to {{max}} qubits",
    },
    predict: {
      eyebrow: "Predict",
      single: "Which single outcome is most likely?",
      multi: "Which basis states are reachable?",
      simulated: "Simulated outcome",
      correct: "Correct prediction.",
      wrong: "Not quite — compare the simulated outcome above.",
    },
    expect: {
      eyebrow: "Expectation value",
      observable: "observable {{label}}",
      question: "What is {{label}} for this state?",
      region: "What a measurement returns",
      story: "The single-shot story",
      storyBody: "One measurement of {{observable}} returns an eigenvalue, +1 or −1 — never {{value}} itself. It reads +1 with probability (1 + {{label}})/2 = {{pPlus}}, and the long-run average of those ±1 readings is the expectation {{value}}. Every VQE energy term and QML cost function is estimated exactly this way.",
      correct: "Correct — {{label}} = {{value}}.",
      wrong: "Not quite — {{label}} = {{value}}.",
    },
    costEstimate: {
      eyebrow: "Cost estimate",
      run: {
        one: "{{shots}} shots × {{count}} task",
        other: "{{shots}} shots × {{count}} tasks",
      },
      question: "What does this run cost?",
      lock: "Lock in estimate",
      region: "Itemized cost",
      itemized: "Itemized",
      taskFees: "Task fees — {{tasks}} × {{fee}}",
      shots: "Shots — {{tasks}} × {{shots}} × ${{perShot}}",
      total: "Total",
      buys: "What those shots buy: at p = 0.5 the standard error of an estimated probability is 1/(2√N) — {{shots}} shots per task pin an outcome to about ±{{se}}%. Shots purchase statistical precision, not hardware fidelity.",
      correct: "Correct — this run costs {{cost}}.",
      wrong: "Not quite — this run costs {{cost}}.",
    },
    bloch: {
      targetEyebrow: "Bloch target",
      target: "Target {{ket}}",
      within: "within {{tol}}",
      fromMemory: "from memory",
      checkPosition: "Check position",
      offBy: "Off by {{miss}} — outside the {{tol}} tolerance.",
      onTarget: "On target — {{deg}} from {{ket}}.",
      buildEyebrow: "Build a state",
    },
    debug: {
      eyebrow: "Fix the circuit",
      editorLabel: "The circuit to fix",
      reset: "Reset to the broken circuit",
      resetDone: "Editor restored to the original broken circuit.",
    },
    challenge: {
      eyebrow: "Your turn",
      tierNote: "graded with real qcsim in your browser",
    },
    runnable: {
      eyebrow: "Run it yourself",
      running: "Running…",
      run: "Run",
      noOutput: "(no output)",
      outputRegion: "Python output",
    },
    cost: {
      free: "Free",
      perMinute: "${{rate}}/min",
      perTaskShot: "${{task}}/task + ${{shot}}/shot",
    },
    sr: {
      percent: "{{value}} percent",
      hartree: "{{value}} hartree",
      angstrom: "{{value}} angstrom",
      blochVector: "Bloch vector x {{x}}, y {{y}}, z {{z}}",
    },
    circuit: {
      ariaEmpty: {
        one: "Quantum circuit: {{count}} qubit, no gates. All qubits measured.",
        other: "Quantum circuit: {{count}} qubits, no gates. All qubits measured.",
      },
      aria: {
        one: "Quantum circuit: {{count}} qubit, depth {{depth}}. {{list}}. All qubits measured.",
        other: "Quantum circuit: {{count}} qubits, depth {{depth}}. {{list}}. All qubits measured.",
      },
      region: "Circuit diagram, scrollable",
      lastValid: "Last valid circuit: {{sentence}}",
    },
    lab: {
      eyebrow: "Live circuit",
    },
    scrolly: {
      eyebrow: "Walkthrough",
      beat: "Beat {{n}} / {{total}}",
      previous: "Previous beat",
      next: "Next beat",
    },
    dj: {
      constant: "Constant",
      balanced: "Balanced",
      live: "Verdict: {{verdict}}. All-zeros probability {{pct}}.",
      oracle: "Oracle",
      note: "One query decides it: all-zeros with certainty means the function never varies; any other outcome means it splits its inputs evenly.",
      oracles: {
        constant0: "f(x) = 0 (always)",
        constant1: "f(x) = 1 (always)",
        parity: "f(x) = parity of x",
        lowbit: "f(x) = lowest bit of x",
      },
    },
    scrubber: {
      eyebrow: "Wavefunction scrubber",
      summary: "Step {{step}} of {{last}}. Most likely outcome {{basis}} at {{pct}}.",
      aria: "Step through the circuit",
      valueText: "step {{step}} of {{last}}",
      display: "step {{step}}/{{last}}",
    },
    shots: {
      eyebrow: "Shots sampler",
      count: "{{n}} shots",
      live: "Sampled {{shots}} shots. Most-probable |{{basis}}⟩: empirical {{empirical}}, exact {{exact}}.",
      label: "Shots:",
      hint: "Press Run to sample {{shots}} shots and compare to the exact probability.",
      exactTitle: "Exact: {{pct}}",
      barBoth: "Basis {{basis}}: empirical {{empirical}}, exact {{exact}}",
      barExact: "Basis {{basis}}: exact {{exact}}",
      empirical: "Empirical frequency",
      exact: "Exact probability",
    },
    correlation: {
      eyebrow: "Correlation",
      measurements: {
        one: "{{count}} measurement",
        other: "{{count}} measurements",
      },
      live: "Entangled measured {{entangled}}, product measured {{product}}; {{measurements}} total.",
      entangled: "Entangled",
      product: "Product",
      last: "Last:",
      measure: "Measure",
    },
    grover: {
      markedChip: "marked = |{{basis}}⟩",
      live: "Success probability {{pct}} at {{iterations}}.",
      success: "success P(marked) = ",
      optimal: "optimal = {{iterations}}",
      sliderAria: "Number of Grover iterations",
      sliderValue: "{{iterations}}, success {{pct}}",
      qubits: "qubits",
      marked: "marked",
    },
    qft: {
      notePeriod: "period r = {{value}} → spikes every N/r = {{spacing}} (N = {{N}})",
      noteBasis: "basis input |{{basis}}⟩ → uniform spectrum (N = {{N}})",
      chip: "{{n}} qubits · N = {{N}}",
      input: "Input state",
      output: "QFT output (magnitude)",
    },
    noise: {
      channels: {
        depolarizing: {
          label: "Depolarizing",
          param: "Depolarizing p",
        },
        "amplitude-damping": {
          label: "Amplitude damping",
          param: "Damping γ",
        },
        "bit-flip": {
          label: "Bit flip",
          param: "Flip probability",
        },
      },
      summary: "Largest shift at basis {{basis}}: ideal {{ideal}}, noisy {{noisy}}.",
      eyebrow: "Noise",
      fidelity: "fidelity {{pct}}%",
      ideal: "ideal",
      noisy: "noisy",
      channel: "Channel",
    },
    calc: {
      tasks: {
        one: "{{count}} task",
        other: "{{count}} tasks",
      },
      mins: {
        one: "{{count}} min",
        other: "{{count}} mins",
      },
      taskFee: "Task fee — {{tasks}} at {{rate}} each",
      shotFee: "Shot fee — {{tasks}} x {{shots}} shots at {{rate}}",
      compute: "Compute — {{mins}} x {{tasks}} at {{rate}}/min",
      eyebrow: "Cost calculator",
      device: "Device",
      retired: "{{device}} is retired — AWS withdrew it, so this prices a run you can no longer submit.",
      tasksLabel: "Tasks",
      shotsPerTask: "Shots per task",
      minutesPerTask: "Minutes per task",
      item: "Item",
      usd: "USD",
      total: "Total",
      nudge: "Develop on LocalSimulator (free) first; move to a QPU only when validated.",
    },
    encoding: {
      labels: {
        angle: "Angle",
        amplitude: "Amplitude",
        iqp: "IQP / ZZ",
      },
      eyebrow: "Encoding",
      live: "{{map}} feature map. Most probable basis state {{basis}} at {{pct}}.",
      singlePrefix: "Single qubit ",
      reducedPrefix: "Qubit {{n}} reduced ",
      single: "single qubit",
      map: "Map",
      mapAria: "Feature-map encoding",
      feature: "Feature {{name}}",
    },
    ham: {
      listTapered: "Single-qubit tapered H2 Hamiltonian: 3 weighted Pauli terms at bond length {{r}}, largest magnitude {{mag}}.",
      listFull: "Four-qubit Jordan-Wigner H2 Hamiltonian: 15 weighted Pauli terms at bond length {{r}}, largest magnitude {{mag}}.",
      eyebrow: "H2 Hamiltonian",
      basisChip: "STO-3G minimal basis",
      chipTapered: "1q / 3 terms",
      chipFull: "4q / 15 terms",
      liveTapered: "Tapered 1-qubit H2 at R = {{r}}. Largest term {{label}} = {{coeff}} hartree.",
      liveFull: "4-qubit H2 at R = {{r}}. Largest term {{label}} = {{coeff}} hartree.",
      sliderAria: "H2 bond length R in angstrom",
      sliderValue: "{{r}}; coefficients c0 {{c0}}, cz {{cz}}, cx {{cx}} hartree",
      showFull: "Show full 4-qubit Hamiltonian",
      applyTaper: "Apply Z2 symmetry tapering",
      sampledAt: "sampled at R = {{r}}",
      reduction: "4 qubits / 15 terms \u00a0->\u00a0 1 qubit / 3 terms",
      taperNote: "Tapering exploits H2's Z2 parity symmetries to drop the 4-qubit / 15-term operator to 1 qubit / 3 terms. The savings grow fast: H2O in STO-3G needs 14 qubits before tapering or active-space reduction, which is why larger molecules lean on active spaces.",
      provenance: "Every coefficient above is read directly from one row of the committed {{molecule}} fixture (basis {{basis}}); none are interpolated or invented.",
    },
    kernel: {
      lesson: {
        iqp: "Push the scale past ~3 and the entangling map over-encodes: its ZZ phase carries the feature product, so it grows with the square of the scale — the boundary gains structure it cannot justify and accuracy falls away again.",
        angle: "This map wraps much later — its rotation angles grow only linearly with scale, so accuracy keeps climbing well past where the entangling map has already folded onto itself. Only near the top of the slider does it begin to alias too.",
      },
      eyebrow: "Quantum kernel",
      boundaryAria: "Quantum-kernel decision boundary over the plane for the {{dataset}} dataset with the {{map}} feature map at scale {{scale}}.",
      caption: "+1 region shaded · class points overlaid",
      accuracy: "quantum-kernel training accuracy =",
      baseline: "linear baseline (training) =",
      map: "map",
      mapAria: "Quantum feature map",
      scale: "scale",
      scaleAria: "Feature-map scale",
      note: "The fidelity kernel lifts the data into Hilbert space, so a quantum map separates rings a linear baseline cannot.",
    },
    paramCompile: {
      barAria: "{{label}}: {{seconds}} wall-clock.",
      eyebrow: "Parametric compilation",
      iterChip: "{{n}} iter",
      live: "Compile once and reuse saves {{saved}} ({{pct}} less wall-clock) over {{n}} iterations.",
      naive: "recompile every iteration",
      reused: "compile once, reuse",
      saved: "saved",
      less: "({{pct}} less wall-clock)",
      iterations: "iterations",
      compilePer: "compile / circuit",
      runPer: "run / circuit",
      iterAria: "Number of loop iterations",
      iterValue: "{{n}} iterations",
      compileAria: "Per-circuit compile time in seconds",
      runAria: "Per-circuit run time in seconds",
      note: "Braket compiles a FreeParameter circuit once and reuses it across iterations on transpiled / superconducting QPUs. Per-circuit compile time is an illustrative input that varies by device and circuit; the compile-once-and-reuse behavior is a real Braket feature.",
    },
    vqc: {
      boundaryAria: "VQC decision boundary over the feature plane with all {{n}} training points scattered on top.",
      lossPartial: "Mean-squared-error loss over the last {{shown}} of {{step}} training steps.",
      lossAll: "Mean-squared-error loss over {{shown}} training steps.",
      srName: " — variational quantum classifier trainer",
      chipAngle: "2q angle",
      boundary: "decision boundary",
      objective: "MSE objective · y max {{max}}",
      readout: "step {{step}} · loss {{loss}} · accuracy ",
      train: "Train ({{n}}×)",
      note: "A 2-qubit angle-encoded PQC trained by full-batch parameter-shift gradient descent. Each Train burst runs {{n}} iterations; watch the boundary sharpen as the curve descends.",
    },
    topology: {
      swaps: {
        one: "{{count}} SWAP",
        other: "{{count}} SWAPs",
      },
      graphAria: "{{topo}} topology with {{n}} qubits. Gate targets q{{a}} and q{{b}}. Shortest path requires {{swaps}}.",
      eyebrow: "Connectivity",
      toMake: "to make q{{a}} and q{{b}} adjacent",
      extraGates: "(+{{n}} two-qubit gates)",
      path: "path: {{path}}",
      qubitA: "Qubit A",
      qubitB: "Qubit B",
      names: {
        "all-to-all": "all-to-all",
        line: "line",
        ring: "ring",
        grid: "grid",
      },
    },
    vqe: {
      curveAria: "Variational energy E(theta) for tapered H2 at bond length {{r}}. Current angle {{theta}} radians gives {{energy}}, {{above}} above the exact ground floor {{floor}}.",
      eyebrow: "VQE energy landscape",
      ansatzChip: "1q ansatz",
      liveOptimizing: "Optimizing toward the variational floor.",
      live: "Energy {{energy}}, {{above}} above the exact ground floor {{floor}}.",
      floor: "floor {{value}}",
      caption: "E(θ) over θ ∈ [-π, π]",
      floorGap: "floor {{floor}} · gap {{gap}}",
      thetaAria: "Ansatz angle theta in radians",
      optimizing: "Optimizing…",
      optimize: "Optimize",
      note: "Optimize runs parameter-shift gradient descent from the current angle and slides θ down to the variational floor. Here the floor equals the {{exact}} ground energy only because the 1-qubit ansatz is exact for tapered {{h2}} (STO-3G); in general VQE need not reach the exact energy. Energies in hartree.",
      exact: "exact",
    },
    checkpoint: {
      eyebrow: "Checkpointing",
      chip: "{{n}} iters",
      live: "Failure at iteration {{fail}}, checkpoint every {{every}}: {{saved}} iterations saved ({{without}} redone without, {{with}} with).",
      intro: "A long VQE sweep over the H2 dissociation curve runs as {{n}} job iterations. When the managed instance is reclaimed at the failure point, a restart redoes the shaded work. save_job_checkpoint resumes from the last checkpoint instead.",
      none: "No checkpoint",
      noneAria: "No-checkpoint timeline of {{n}} iterations. Failure at iteration {{fail}}. A restart redoes all {{wasted}} completed iterations.",
      every: "Checkpoint every {{every}}",
      everyAria: "Checkpointed timeline of {{n}} iterations with a checkpoint every {{every}}. Failure at iteration {{fail}}. The last checkpoint is at {{last}}, so a restart redoes only {{wasted}} iterations.",
      failAt: "fail at",
      failAria: "Iteration at which the managed instance is reclaimed",
      everyLabel: "checkpoint every",
      everySliderAria: "Checkpoint interval in iterations",
      wastedNo: "wasted, no checkpoint",
      wastedWith: "wasted, with checkpoint",
      saved: "iterations saved",
      note: "Concept visualization of save_job_checkpoint / load_job_checkpoint. Counts are exact from the model: a restart without checkpointing redoes every completed iteration, while a checkpoint every {{every}} iterations bounds the lost work to the steps since the last save.",
    },
    qaoa: {
      graphAria: "MaxCut graph with {{n}} vertices and {{edges}} edges.",
      live: "Expected cut {{expected}} of {{max}} maximum.",
      landscapeAria: "Expected-cut landscape: {{hName}} {{hRange}} on the horizontal axis, {{vName}} {{vRange}} on the vertical axis. Grid maximum {{max}}.",
      srRange: {
        horizontal: "0 to pi/2",
        vertical: "0 to pi",
      },
      axes: "{{h}} horizontal · {{v}} vertical",
      expected: "expected cut =",
      max: "(max = {{max}})",
      gammaAria: "QAOA cost angle gamma in radians",
      betaAria: "QAOA mixer angle beta in radians",
      bitOrder: "bit order: vertex 0 on the left (matches the graph)",
    },
    devices: {
      region: "Scrollable device table",
      eyebrow: "Devices",
      technologyLabel: "Technology",
      shown: {
        one: "{{count}} device shown",
        other: "{{count}} devices shown",
      },
      notLive: ", {{n}} not accepting tasks",
      caption: "Quantum devices by technology. Rows with a tinted background are analog (non-gate-model) hardware. The status column says whether Amazon Braket accepts tasks for a device today: offline devices are down temporarily, retired devices are gone for good.",
      model: "Model",
      statusLabel: "Status",
      vendor: "Vendor",
      qubits: "Qubits",
      connectivityLabel: "Connectivity",
      gateModel: "Gate model",
      cost: "Cost",
      yes: "Yes",
      no: "No",
      analogLegend: "Analog (non-gate-model) device",
      statusTitle: {
        online: "Amazon Braket accepts tasks for this device.",
        offline: "Temporarily not accepting tasks (calibration or maintenance). Expected back.",
        retired: "Permanently retired by AWS. It will never accept a task again.",
      },
      status: {
        online: "Online",
        offline: "Offline",
        retired: "Retired",
      },
      sortBy: "Sort by {{label}}",
      technology: {
        All: "All",
        "Trapped ion": "Trapped ion",
        Superconducting: "Superconducting",
        "Neutral atom": "Neutral atom",
        Simulator: "Simulator",
      },
      connectivity: {
        "All-to-all": "All-to-all",
        "Square lattice": "Square lattice",
        Lattice: "Lattice",
        Analog: "Analog",
        "\u2014": "—",
      },
      notes: {
        noise: "noise",
      },
    },
    barren: {
      local: {
        flat: "holds a nearly flat band",
        slight: "tilts down only slightly",
        eroding: "has started to erode, though it is still far from the global collapse",
      },
      eyebrow: "Barren plateaus",
      depthChip: "depth = {{depth}}",
      samplesChip: "{{n}} samples",
      global: "global cost (solid)",
      localLegend: "local cost (dashed)",
      title: "Variance of the parameter-shift gradient versus qubit count, log10 scale. The global-cost curve (solid) collapses exponentially — the barren plateau. At depth {{depth}} the local-cost curve (dashed) {{behaviour}}.",
      xAxis: "qubits n",
      readout: "Gradient variance at {{n}} qubits — global ≈ 10{{g}}, local ≈ 10{{l}}",
      power: " to the power {{e}}",
      depth: "depth",
      depthAria: "Ansatz depth (number of layers)",
      layers: "{{n}} layers",
      callout: "The global-cost curve’s gradient variance vanishes roughly like 2{{exp}}: the optimizer faces an exponentially flat plateau. The local cost buys trainability rather than immunity — raise the depth slider and watch its band start to tilt as well. (Cerezo 2021 shows it collapses too once depth grows past this slider’s range.)",
    },
    jw: {
      ariaCreation: "Jordan-Wigner image of creation operator on mode {{mode}} of {{modes}}: {{z}} Z factors on the lower modes, an X or Y factor on mode {{mode}}, identity above.",
      ariaAnnihilation: "Jordan-Wigner image of annihilation operator on mode {{mode}} of {{modes}}: {{z}} Z factors on the lower modes, an X or Y factor on mode {{mode}}, identity above.",
      eyebrow: "Jordan-Wigner mapping",
      zFactors: {
        one: "{{count}} Z parity factor",
        other: "{{count}} Z parity factors",
      },
      liveCreation: "Creation operator {{op}}: X-string {{x}}, {{z}}.",
      liveAnnihilation: "Annihilation operator {{op}}: X-string {{x}}, {{z}}.",
      reference: "Hartree-Fock reference",
      ketAria: "Hartree-Fock occupation ket for {{e}} electrons in {{m}} spin-orbitals: {{ket}}, qubit 0 leftmost.",
      mode: "Operator mode",
      select: "Select spin-orbital {{q}}",
      type: "Operator type",
      creation: "creation",
      annihilation: "annihilation",
      zString: "· Z-string on q0…q{{last}}",
      strings: "X-string {{x}} · Y-string {{y}}",
      withChain: "The trailing Z-string counts the parity of every lower-index orbital (q0 through q{{last}}). That product of Z operators is what encodes fermionic antisymmetry: flipping occupation on mode {{mode}} must respect the sign of how many electrons sit below it.",
      noChain: "Mode 0 has no lower-index orbitals, so there is no trailing Z-string — the operator is just (X {{sign}} iY) / 2 on q0. The parity bookkeeping appears only for higher modes.",
      tail: "The mapping is exact and deterministic — pure combinatorics, big-endian with qubit 0 on the left.",
    },
    job: {
      eyebrow: "Standalone vs Hybrid Job",
      iterAria: "Number of iterations",
      tasks: "tasks / iteration",
      tasksAria: "Quantum tasks each iteration submits",
      tasksValue: {
        one: "{{count}} task per iteration",
        other: "{{count}} tasks per iteration",
      },
      product: "quantum tasks: {{n}} iterations × {{per}} per iteration = {{tasks}}, at {{shots}} shots each",
      queue: "queue wait / iteration",
      queueAria: "Illustrative general-queue wait per standalone iteration, in seconds",
      compute: "run time / task",
      computeAria: "Illustrative device run time per quantum task, in seconds",
      provider: "provider",
      providerAria: "Quantum provider (per-shot QPU rates)",
      instance: "instance",
      instanceAria: "SageMaker ML instance for the Hybrid Job classical code",
      standalone: "Standalone tasks",
      hybrid: "Hybrid Job",
      standaloneNote: "general queue, no instance",
      hybridNote: "priority access, {{s}}s startup + instance",
      wall: "wall-clock",
      totalCost: "total cost",
      wallAria: "{{label}} wall-clock bar: {{value}}.",
      costAria: "{{label}} cost bar: {{value}}.",
      delta: "priority access saves {{saved}} of wall-clock; the managed instance adds {{added}}.",
      honesty: "Three inputs are {{illustrative}}: the queue wait (real device queue times vary widely with demand), the run time per task (it depends on the device, the circuit and the shots), and the one-time {{s}}s container startup this model assumes for the Hybrid Job — that startup is what sets the break-even, so a short run can legitimately finish sooner standalone. An iteration's tasks are assumed to wait in the queue once and then run one after another, each submitted and billed as its own task. On AQT, IQM and Rigetti devices a program set can pack up to 100 circuits into one task with one task fee; this model does not include that. The QPU per-task / per-shot rates are {{published}} rates; the ML-instance hourly rates are representative on-demand prices. The teaching point: a Hybrid Job trades a small managed-instance charge for a large wall-clock reduction via priority access.",
      illustrative: "illustrative",
      published: "Braket's published",
    },
    pes: {
      plotAria: "STO-3G H2 potential energy surface. Bond length from {{rMin}} to {{rMax}} on the x axis, energy from {{yHi}} to {{yLo}} on the y axis. The FCI curve has its minimum near {{eq}}; at the marker {{mark}} the FCI energy is {{fci}}, the Hartree-Fock energy is {{hf}}, and the correlation gap is {{gap}}.",
      eyebrow: "Potential energy surface",
      chip: "H₂ dissociation",
      xAxis: "bond length R (Å)",
      restrictedHf: "restricted HF",
      equilibrium: "equilibrium",
      sliderAria: "Bond length scrubber in angstrom",
      sliderValue: "{{r}}; FCI {{fci}}, Hartree-Fock {{hf}}, gap {{gap}}",
      gap: "HF − FCI gap",
      lowestR: "lowest sampled R",
      minFci: "min FCI",
      fciAt: "FCI at {{r}}",
      depthTo: "depth to {{r}}",
      callout: "As the bond breaks, the HF−FCI gap (static correlation) widens: restricted Hartree-Fock keeps both electrons paired in one spatial orbital and cannot describe the two atoms pulling apart, so it fails to dissociate. Full CI captures the multi-reference character and bends to the correct asymptote. The VQE markers sit on the FCI curve because the tapered single-qubit ansatz reaches the exact STO-3G ground energy.",
      honesty: "Honesty note: this is the STO-3G FCI curve, not the experimental exact PES. A minimal basis recovers full correlation only within its own tiny orbital space; the true potential energy surface needs a far larger basis. Two limits are visible above. The molecule is not yet dissociated at the right edge — the curve is still climbing, and its own STO-3G limit 2·E(H) = −0.9332 Ha sits 1.4 mHa{{above}} the reading at 2.70 Å, so the dashed line and the “depth to 2.70 Å” figure are a lower bound rather than a dissociation energy. And STO-3G overbinds: its full well depth is 0.204 Ha (5.55 eV) against the measured 0.174 Ha (4.75 eV), with its own minimum near 0.737 Å against the measured 0.741 Å — the 0.75 Å above is simply the lowest point on this 0.05 Å grid.",
      above: " above",
    },
    metrics: {
      phase: {
        met: "target met",
        unmet: "target not met",
        running: "running",
        ready: "ready",
      },
      streaming: "Streaming {{n}} iterations.",
      convergedMet: "Converged to {{energy}} at iteration {{i}}; target energy met.",
      convergedUnmet: "Converged to {{energy}} at iteration {{i}}; target energy not met.",
      resetStatus: "Reset; not started.",
      plotAria: "Live VQE convergence metric. Iteration from 0 to {{last}} on the x axis, energy from {{yHi}} to {{yLo}} on the y axis. A dashed target energy sits at {{target}}.",
      plotStarted: "At iteration {{i}} the energy is {{energy}}.",
      plotIdle: "Not started; the full curve is previewed.",
      eyebrow: "Live job metrics",
      metricChip: "metric: energy",
      targetEnergy: "target energy",
      iteration: "iteration",
      energy: "energy",
      target: "target",
      streamingButton: "Streaming…",
      stream: "Stream",
      caption: "This is what {{logMetric}} → CloudWatch shows while a Hybrid Job runs: each point is one optimizer iteration the managed device reports back, and the dashed line is a target energy your algorithm script can check each iteration to return early once it is reached. That halt is your code — Braket's {{stopping}} is a separate wall-clock backstop and takes only {{maxRuntime}}.",
      honesty: "Honesty note: the curve is a genuine single-qubit VQE optimization from the verified chemistry kernel ({{lesson}}) — real parameter-shift gradient descent on the tapered H₂ Hamiltonian. Only the framing as job monitoring is illustrative; no AWS call is made.",
    },
    error: {
      withMessage: "{{label}} error: {{message}}",
      bare: "{{label}} error",
      failedToLoad: "failed to load",
    },
    editor: {
      loading: "Loading editor…",
      failed: "Couldn't load the editor. Reload the page to retry.",
      reload: "Reload page",
      aria: "Editable Python code",
      keyboard: "Tab indents. To move focus out of the editor, press Escape, then Tab — or toggle with Ctrl+M (Ctrl+Shift+M on macOS).",
      plain: "Plain text",
      plainKeyboard: "Tab inserts four spaces. To move focus out, press Escape, then Tab.",
    },
    sectionCard: {
      aria: "{{title}}, section {{n}}",
    },
    playground: {
      eyebrow: "Sandbox",
      intro: "Sketch circuits of up to four qubits and watch the exact quantum state respond as you type — no run button — then export a finished circuit as OpenQASM, ready for real hardware.",
      presets: {
        Superposition: "Superposition",
        "Bell pair": "Bell pair",
        "GHZ-3": "GHZ-3",
        "GHZ-4": "GHZ-4",
        Interference: "Interference",
        Ramsey: "Ramsey",
      },
      gates: {
        one: "{{count}} gate",
        other: "{{count}} gates",
      },
      sourceAria: "qsim circuit source",
      insert: "Insert {{template}}",
      groups: {
        Basis: "Basis",
        Phase: "Phase",
        Rotate: "Rotate",
        Entangle: "Entangle",
      },
      thetaHint: "theta binds to the slider",
      presetsLabel: "Presets",
      syntaxNote: "One instruction per line, up to {{max}} qubits — a line starting with # is a comment.",
      initialState: "initial state |{{zeros}}⟩",
      afterGate: "after gate {{step}} of {{last}}: {{instruction}}",
      ideal: "Ideal simulation — exact amplitudes, no noise.",
      seed: "Seed",
      resample: "Resample",
      barAria: "Basis {{basis}}: sampled {{sampled}}, exact {{exact}}",
      samplingNote: "Sampled counts (seed {{seed}}), not exact probabilities — each tick marks the exact value. Samples always draw from the final state; real hardware adds device noise on top of this sampling spread.",
      download: "Download .qasm",
      bytes: "{{bytes}} bytes — submit cap {{cap}} bytes",
      exportOnly: "This export runs anywhere OpenQASM 3.0 is accepted — hardware submission is not enabled on this build.",
      savedStatus: "Saved \"{{name}}\"",
      namePlaceholder: "Name this circuit",
      save: "Save",
      editing: "editing {{name}} — Save updates it",
      nothingSaved: "Nothing saved yet — name a circuit above to keep it on this device.",
      loadAria: "Load {{name}}",
      load: "Load",
      confirmDelete: "Confirm delete {{name}}",
      deleteAria: "Delete {{name}}",
      atCap: "Save limit reached ({{max}}) — delete a circuit to make room.",
      saveErrors: {
        noName: "give the circuit a name",
        nameTooLong: "name is too long ({{max}} characters max)",
        empty: "the circuit is empty",
        tooLong: "circuit is too long ({{max}} characters max)",
        atCap: "save limit reached ({{max}}) — delete a circuit first",
        storage: "could not save — storage is unavailable",
      },
    },
    runbook: {
      eyebrow: "Mastery",
      intro: "The record of what you have actually made durable — skills carried into proven, spaced-repetition-verified retention, and the weeks you kept them there.",
      keptSharp: "{{n}} kept sharp this week",
      retentionNote: "Cards whose spacing interval has grown past {{days}} days — knowledge that has survived being nearly forgotten and come back.",
      day: {
        one: "day",
        other: "days",
      },
      card: {
        one: "card",
        other: "cards",
      },
      ofTotal: "of {{total}}",
      activityAria: "Activity over the last {{weeks}} weeks",
      lastWeeks: "Last {{weeks}} weeks",
      activeDays: "active {{n}} of the last {{days}} days",
      noActivityYet: "no activity yet",
      weekStreak: "Week streak",
      freezeHolding: "a freeze is holding a missed week",
      freezes: {
        one: "{{count}} freeze earned, in reserve",
        other: "{{count}} freezes earned, in reserve",
      },
      earnFreeze: "earn a freeze every 10 skills retained",
      heatmapAria: "Activity heatmap for the last {{weeks}} weeks: active on {{active}} of {{days}} days.",
      viewDays: "View active days",
      cellActive: "{{date}}: active",
      cellInactive: "{{date}}: no activity",
    },
    code: {
      generic: "code",
      snippet: "{{kind}} snippet",
      copy: "Copy {{kind}} snippet",
      wrap: "Toggle word wrap",
    },
    answer: {
      blochTarget: "Target state: {{state}}",
      circuit: "One correct circuit: `{{steps}}`",
      seeLesson: "See the lesson for the target circuit.",
      cost: "{{cost}} — {{tasks}} × ({{perTask}} + {{shots}} × ${{perShot}})",
      expectation: "{{label}} = {{value}} for `{{steps}}`",
      topOutcome: "Most likely outcome: {{kets}} (~{{pct}}%)",
      or: " or ",
      nonzero: "Nonzero basis states: {{kets}}",
    },
  },
};
