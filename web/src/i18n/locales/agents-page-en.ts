import type { TranslationDict } from "../types";

/** The /agents page (app/agents/page.tsx). Spanish twin: agents-page-es.ts. */
export const agentsPageEn: TranslationDict = {
  metaTitle: "For AI agents",
  metaDescription:
    "What an AI assistant can read on Quantum Learner and how to use the course with a learner: every lesson as markdown, the curriculum as data, reference answers for after an attempt, and notebooks that run on your own computer.",
  title: "For AI agents",
  lede: "Everything on this site can be read by an AI assistant, and the course can be used with one. This page lists what is published for them and how to use it with a learner.",
  onThisPage: "On this page",
  files: {
    heading: "Files for assistants",
    llms: "Start here: what is on the site, in plain text, with every file below.",
    lessons: "Every lesson as markdown. Spanish copies are under /es/learn/.",
    lessonsList: "The lessons",
    curriculum: "Every lesson, chapter, notebook, glossary term and check, as questions with their hints and how the site grades them.",
    curriculumEs: "The same, in Spanish.",
    answers: "Reference answers, one per check, for after a learner's attempt.",
    answersEs: "The same, in Spanish.",
    siteJson: "Every public page with its full markdown.",
    glossary: "Each glossary term also has a markdown copy at /glossary/<term>/index.md.",
    schemas: "The JSON Schema of each data file:",
    sitemap: "The pages listed for search engines.",
  },
  teaching: {
    heading: "Teaching with this course",
    intro: "If you are helping someone learn, this order keeps the learning theirs:",
    decision:
      "The reference answers are published openly because they already ship with every lesson page and in the public repository, and an assistant needs them to check a learner's work. They sit in a separate file so that the default path, the lesson and the curriculum, holds the question and the hints only, and seeing the key takes a second, deliberate step.",
  },
  run: {
    heading: "Run it on your own computer",
    wheel: "The simulator the browser notebooks use installs with pip:",
    notebooks:
      "Every notebook card in a lesson has a Download .ipynb link, and curriculum.json lists each notebook's download and source URLs.",
    check: "From a clone of the repository, this checks a notebook's exercises and prints one line per exercise:",
    usage: "Then import qcsim before anything else. It registers the braket.* module names, so every Python check's starter, `from braket.circuits import Circuit`, runs against it:",
    checkJson:
      "Add --json for a JSON report whose `checks` list gives each exercise's status: correct, not_yet, not_attempted, error or missing.",
    noAws: "No AWS account is needed.",
  },
  playground: {
    heading: "The playground's circuit language",
    lines: "One instruction per line. A line that starts with # is a comment.",
    gates: "Gates: {{gates}}. CX is accepted for CNOT, with the control qubit first.",
    qubits: "Up to {{n}} qubits, numbered from 0. A rotation takes an angle in radians, or theta to follow the slider.",
    share: "A link opens a circuit in the playground. Its form is /playground#c= followed by the base64url (unpadded) of a JSON object:",
    fields: "v is 1, src is the circuit, name is an optional title of up to {{name}} characters, and t is an optional slider angle in radians.",
    example: "This link opens a Bell pair, H 0 then CNOT 0 1:",
    qasm: "The playground can also export a circuit as OpenQASM 3.",
    qcsim:
      "To grade a learner's playground circuit yourself, write it as qcsim Python. Each instruction is one call on a Circuit, and the state vector lists amplitudes in basis order with qubit 0 as the leftmost bit, as the site does. The answers file gives each challenge's and debug's reference this way too, under `python`, with its exact `amplitudes`.",
    qcsimInstruction: "Playground",
    qcsimCall: "qcsim",
  },
  browserOnly: {
    heading: "Tools that keep their state in this browser",
    intro:
      "These pages work from what this browser has stored, with no server behind them. Each is operable through the accessibility tree like the lessons: an item on the review queue is the same named check group as on its lesson.",
    backup:
      "Progress can be moved as a backup from the Runbook: download it as a file, or copy it as text and paste it back. Its format:",
  },
  notAvailable: {
    intro: "This build has no backend for the following, and nothing on the site offers them:",
    none: "Every backend is on.",
  },
  fileLabel: "File",
  whatLabel: "What it holds",
};
