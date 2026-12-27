# Agent access

Quantum Learner treats an AI agent as a first-class reader (founder,
2026-12-21: "make sure that every single aspect of this site is executable by
AI agents"). An agent can read every lesson, check and glossary term as text,
grade a learner's work the way the site does, and drive every exercise in a
browser through the accessibility tree. This file holds the rules that keep it
true, the map of what serves what, and how to extend it.

## Rules

Tests enforce each of these. A change that breaks one fails the build or the
suite, not a review.

- **R1. Nothing names what is not live.** Every URL in `llms.txt`,
  `robots.txt`, `site.json`, the four `curriculum*.json` files and the
  `/agents` page must exist in `web/out` after the build. The postbuild
  (`scripts/agent/build-agent-files.mjs`) fails otherwise. A URL ending in
  `/` counts only when its folder holds `index.html` (or a sibling `.html`),
  because the host serves no directory listing. `/lab` is checked
  when the export holds it; `AGENT_REQUIRE_LAB=1` (set in `amplify.yml`) makes
  a missing lab fatal.
- **R2. No claim about a backend that is off.** Sign-in, sync, the tutor,
  review emails, billing and hardware runs are never offered while they are
  off. They appear only in a generated "Not available on this site" list, built
  from the live-features switches (`web/src/lib/agent/availability.ts`). When a
  switch turns on, its line disappears. For sign-in, billing and the tutor the
  other half is written already, behind the same switches: "Using a QDEV
  account" (`web/src/lib/agent/account-tasks.ts`; see below) and "The lesson
  tutor" (`web/src/lib/agent/tutor-api.ts`). For any other backend nothing
  positive is added automatically, and describing it is a deliberate edit. The
  patterns
  (`claimHits` in `__tests__/_support/agent-copy.ts`) cover all six backends
  in both languages, and a match preceded by a negation in its clause does not
  count.
- **R3. No model ids, account numbers, markup or margin math, and no email
  address** other than `info@quantumdev.io` and `support@quantumdev.io`, in any
  generated agent file (`__tests__/_support/agent-copy.ts`, `r3Hits`).
- **Where R2 and R3 are checked.** `llms-txt.test.ts` and `agents-page.test.tsx`
  hold the hand-written files. `__tests__/agent/built-files.test.ts` holds what
  the postbuild converts from the site's own pages: R3 over every document in
  `site.json` (each page copy is checked to equal its document), R2 over every
  site page and browser tool. It skips without a build; CI runs it after
  `npm run build` with `AGENT_REQUIRE_OUT=1`. Its exemptions are named in the
  file, each with its reason: lessons and glossary terms are held to R3 only
  (course prose about Braket, where "priority" and "runs on hardware" are AWS
  and physics facts); a page with a reader's note in `pages.json` is exempt
  from R2, because the note is what makes it true to read. Three carry one:
  `/pricing` (nothing is on sale), `/changelog` (a dated history, which may
  name a retired address) and `/privacy` (which of its sections describe
  something that is off). The note sits under the copy's `Canonical:` line.
  `noteWhen` gives `/pricing` and `/privacy` other wordings once a setting
  makes the first one false (`if`: any of the settings named; `all`: every one
  of them); `noteFor` in the postbuild picks by the build's
  own environment.
- **R4. Answers live in a separate layer**, never inline with the question.
  See "The answer decision" below.
- **R5. Every widget kind and every public page has an agent path**, or an
  explicit exemption with a reason. `__tests__/agent/widget-coverage.test.ts`
  and `__tests__/agent/page-coverage.test.ts` fail otherwise, naming the kind
  or the page.

## What serves what

| URL | Built by | What it is |
|---|---|---|
| `/llms.txt` | `src/app/llms.txt/route.ts` → `lib/agent/llms.ts` | The index an agent reads first: lessons, data files, how to run it locally, the teaching order, browser-only tools, what is not available |
| "The lesson tutor" in `/llms.txt` and `/agents` | `lib/agent/tutor-api.ts` | How to ask the tutor, in its panel by stable ids or over HTTP: address, headers, body, stream format, refusal codes. Printed only while the tutor answers questions (`isTutorMetered`). It names no model (R3): the tutor's status answer lists them |
| `/robots.txt` | `src/app/robots.txt/route.ts` → `lib/agent/robots.ts` | Allows everything; a comment block names the agent files |
| `/site.json` | postbuild | Every public page with its full markdown (schema `site.v1`) |
| `/<page>/index.md`, `/index.md` | postbuild, `scripts/agent/html-to-markdown.mjs` | A markdown copy of each public HTML page, beside its `.html` |
| `/learn/<slug>/index.md`, `/es/learn/<slug>/index.md` | `src/app/(es/)learn/[section]/index.md/route.ts` → `lib/agent/lesson-markdown.ts` | Each lesson from its source, every widget written as a check block with its hints, no answers. The Spanish copy's header says the lesson page shows English until Español is chosen in its Language menu |
| `/curriculum.json`, `/es/curriculum.json` | `lib/agent/curriculum.ts` | Lessons, chapters with minutes, notebooks with download and source URLs, exercise count, estimated minutes and the chapter each one practises, glossary, every check as a question with its options or fields, its hints and its grading method (`option-choice` with `select` one or all, `numeric-answer` with a tolerance per field, or one of the circuit methods; every sentence in the file's language, the bit order stated), `simulator` (wheel, install line, a usage snippet and the note that `import qcsim` comes first), and `site.pageLanguage` |
| `/curriculum-answers.json`, `/es/…` | `lib/agent/curriculum.ts` (`curriculumAnswers`) | Reference answers, keyed by check id, for after an attempt. A challenge or debug reference carries the playground program, the same circuit as runnable qcsim Python, its exact amplitudes and the qubit count; a predict or expect card carries its `explanation`; a quiz question or recall card carries the right `options` or `numbers`, the known wrong answers with why each is wrong, and its `explanation` |
| `/review-questions.json`, `/es/review-questions.json` | `lib/review-chapters.ts` | The site's own file, not one for agents: every quiz question and recall card with its check, by review-card id. `/review` fetches it only when a due card kept no question it can ask. It holds the key, so `llms.txt` does not list it |
| `/schemas/*.v1.schema.json` | `lib/agent/schemas.ts`, committed | JSON Schemas for the four data files, the progress backup and the playground share link; `UPDATE_AGENT_SCHEMAS=1 npx jest schemas-committed` rewrites them. `robots.txt` names each file: `/schemas/` itself has no index page |
| `/agents`, `/es/agents` | `components/agents/agents-page-content.tsx` | The human-readable page for agents and for people who work with them |
| `/lab/files/<section>/notebooks/<file>.ipynb` | the lab build | Each notebook, linked as "Download .ipynb" on every notebook card |

In the pages themselves:

- **Every widget renders as text until it loads** (`lib/agent/fence-text.ts`,
  `WidgetPlaceholder` in `widget-fence.tsx`): title, summary, prompt, facts,
  starter or broken code, the options in the order the page shows them or the
  label of each number to give, and the hints the page shows
  before an attempt, behind one `<details>` per tier. A link to `#check-<id>`
  mounts that check on arrival.
- **Hints by when the page shows them.** `hints` are offered before an
  attempt (a quiz question's or recall card's hint, a cost-estimate hint with
  its prices filled in).
  `hintsAfterMiss` appear only after a wrong answer (a challenge's or debug's
  nudge then recipe, a Bloch target's hint); the lesson markdown labels them
  so, and the placeholder never shows them. A predict or expect card's `hint`
  is the explanation the widget shows after the learner commits, so it is in
  the answers file as `explanation` and nowhere in the question layer.
- **Closed chapters are in the static HTML** as `data-closed`, not `hidden`.
- **schema.org markup** (`lib/agent/json-ld.ts`): a WebSite and a free Course
  on the home page, a LearningResource and BreadcrumbList on each lesson, a
  DefinedTermSet on the glossary index, a DefinedTerm on each term page. None
  of it names an offer, a price or an account.
- **Operable through the accessibility tree**: every widget card is a group
  named by its heading (an activity by heading and prompt); a recall card and
  each quiz question is a group named by its question (`data-question` holds
  the check id), its options are `aria-pressed` buttons or checkboxes, its
  number boxes are named by label and question, "Check answer" and "I don't
  know" commit, and the verdict, the right answer and the reason are in a
  status; a quiz's score and where to start are in a status of their own;
  Monaco exposes its buffer; each runnable cell has
  a Plain text switch (`ql-editor-plain`, a browser preference that does not
  sync); Bloch angles take a typed value in degrees; a walkthrough marks its
  current caption `aria-current="step"` and, once stepped with its buttons,
  holds that step while it is on screen; playground errors name their line,
  and "Copy share link" reports the link in a status, as text to select;
  the Runbook backup can be copied and pasted as text, and carries a read-only
  `summary` per lesson whose `next.url` opens the next check.
- **`scripts/check_notebook.py`** (also `make check-notebook NB=…`) runs a
  notebook headlessly and reports each exercise check as text, or with
  `--json` as a JSON report whose `checks` list gives each exercise's status:
  `correct`, `not_yet`, `not_attempted`, `error` or `missing`.
- **The agent layer's words stay on the server.** `agent-en/es.ts` and
  `agents-page-en/es.ts` are read through `lib/agent/agent-dict.ts`
  (`agentT`); the shipped dictionaries keep only the placeholder's strings.
  `__tests__/agent/agent-dict.test.ts` fails if any client module reaches
  them, directly or through another module.

`web/src/lib/agent/pages.json` lists every route: public pages with whether
they have a Spanish twin and how their markdown is made, tools that are
browser-only, and exemptions (`/login`, `/auth/callback`, the e2e fixtures,
the Founding Ten pages), each with a reason. `/founding-ten` describes tiers
conferred by joining and subscribing, both off here, so it stays out of
`site.json` and the page copies until the founder decides what it says.

`customHttp.yml` serves `.md` as `text/markdown`, `llms.txt` as `text/plain`,
`.ipynb` as `application/x-ipynb+json`, the JSON files with
`Access-Control-Allow-Origin: *`, and the lesson markdown with
`X-Robots-Tag: noindex` (lessons stay out of search until the founder decides
otherwise; see "Left out").

## Using a QDEV account

Every action a person can take has a path an assistant can follow, and the
password and the payment are handed to the person in words. While sign-in is on,
`llms.txt` and `/agents#account` list these, each only while its switch is on:

| Task | Link | Control | Needs |
|---|---|---|---|
| Sign in | `/login?next=<path>` | `sign-in-with-qdev` | sign-in |
| Create an account | `https://quantumdev.io/account/?from=learn#sign-up` | `create-qdev-account` | sign-in |
| Check the plan and credits | `/workspace#billing` | section `billing` | billing |
| Buy a plan | `/pricing?plan=plus`, `/pricing?plan=pro` | heading `plan-plus`, `plan-pro` | the store |
| Cancel, change the card | `/workspace#billing` | "Manage billing" | billing |
| Keep progress made before signing in | `/workspace`; the same notice is on any page after signing in | `add-earlier-progress`, or `remove-earlier-progress` to delete it | sign-in |
| Sign out | any page | `account-sign-out`, in the account menu | sign-in |
| Delete the progress kept here | `/workspace` | `delete-learn-data`; in its panel, the box `delete-signed-out-progress` | sign-in |
| Close the account | `https://quantumdev.io/account/#settings-close` | `close-qdev-account` | sign-in |

The ids are a contract. They live in `web/src/lib/account-ids.ts`, the
components take them from there, and tests pin the names. A sign-in that did not
finish returns to `/login` with `?error=` (`cancelled`, `failed`, `expired`,
`incomplete` or `timeout`) and says the reason in an alert. Each browser tab
signs in by itself; signing out in one signs out all of them.

## The answer decision

Reference answers are published openly, in a separate, labelled layer:
`curriculum-answers.json`. They are never in the HTML text, the lesson
markdown or `curriculum.json`.

- **Retrieval practice and the generation effect.** Committing an answer before
  seeing one is what makes it stick. The site already enforces this with
  lock-in before reveal and tiered hints, so the default path an agent takes
  (curriculum.json, the markdown, the static HTML) carries the question and the
  hints only. Seeing the key takes a deliberate second fetch of a file named
  for after an attempt.
- **Hiding is not available.** The answers already ship in each lesson's
  flight payload, in GUIDE.md and in `tests/solutions` on the public repo.
  Withholding them from agents protects nobody and stops honest agents from
  verifying a learner's work.
- **Verification beats comparison.** Many circuits are correct, so the answers
  file carries the target state and the grading method, and an agent can grade
  the learner's own circuit with qcsim the way the site does.
  `__tests__/agent/curriculum.test.ts` runs every published reference through
  the real graders.

The teaching order, published in both data files, on `/agents` and in
`llms.txt`:

1. Send the learner to the check on the site (its url) to commit their answer
   there first, with Sure or Guessing. The site's lock-in records the real
   attempt, which is what schedules its review.
2. If they are stuck, give the hints in `hints`, in order, before they answer.
   "I don't know" is an answer too: the page shows the right one and brings
   the check back soon. The `hintsAfterMiss` tiers appear on the page after a
   wrong answer.
3. Grade their answer with the method in `grading`. qcsim runs the same
   state-vector math as the site's simulator (import it first; the playground
   mapping is on `/agents`). A circuit can be right without matching the
   reference.
4. Show the reference last. For a circuit, say it is one correct answer among
   many.
5. If you show an answer before the learner has answered on the site, tell
   them to leave that check until it comes back in review: a first solve made
   after seeing the answer is graded as if it were their own.

Why this order: the site's review grade comes from the first on-site solve
and the confidence given with it (`ratingForSolve`, `ratingForPrediction` in
`challenge-review.ts`). An agent that showed the answer and then sent the
learner to the check would turn a reveal into a clean first solve, and the
card would come back too late.

Kept intact: review scheduling and kept answers are unchanged; a deep link
opens a check but never prefills or submits it; hints stay one tier at a time.

## Adding a widget kind

A fence token added to `WIDGET_LANGS` fails `widget-coverage.test.ts` until:

1. `fenceText` in `lib/agent/fence-text.ts` has a `case` for it (there is no
   default branch on purpose). Put in only what the widget shows before an
   attempt: never a target program, an answer, a blind target or a computed
   correct option.
2. `TITLE_KEY` names its heading key, and `agent.widget.<kind>.summary` exists
   in `agent-en.ts` and `agent-es.ts`.
3. For a check: `METHOD_BY_KIND`, `KIND_NAME` and a `case` in `answersFor` in
   `lib/agent/curriculum.ts`, and a grader test in `curriculum.test.ts`. The
   curriculum schema's kind enum follows `KIND_NAME`; regenerate the committed
   schemas.
4. It must keep the agent contract, which
   `__tests__/agent/widget-agent-contract.test.tsx` checks per kind by
   mounting the first block of it in the English lessons (or a fixture for a
   kind no lesson uses): a named group or heading (a `WidgetCard` with an
   eyebrow is one already), an accessible name on every control, a live
   region or slider value text reporting what changes, canvases kept out of
   the tree, and, for a check, the options `curriculum.json` lists and a
   "solved" status when driven with the published reference. Any drag needs
   a typed alternative (see `LabeledSlider`'s `exact`).

## Adding a public page

1. Add its route to `web/src/lib/agent/pages.json`: `markdown: "html"` for a
   page whose exported HTML converts cleanly, `"none"` for a browser-only tool
   (and a paragraph under `agent.tools` saying what it does), or an `exempt`
   entry with a reason. `page-coverage.test.ts` fails on a `page.tsx` that has
   none.
2. A Spanish twin under `src/app/es` needs `es: true` on the English entry,
   besides the three steps CLAUDE.md already lists for Spanish pages.
3. Build. The postbuild writes its `index.md`, adds it to `site.json` and
   checks every link it carries.

## Left out, on purpose

- Indexing the lessons (sitemap entries, dropping `noindex`) is the open item
  25 decision. Lessons are `noindex, follow`, and their markdown carries
  `X-Robots-Tag: noindex`, so these files cannot pre-empt it.
- Spanish lesson HTML at `/es/learn/<slug>`: lessons follow the saved
  language by decision; agents get `/es/learn/<slug>/index.md` and
  `es/curriculum.json`.
- Licence and training signals (Content-Signal, License, `license.xml`): the
  LICENSE file, the footer and QDEV's Terms disagree today. `llms.txt` links
  the repository and says its LICENSE file states the terms.
- Prefilling an answer from the URL makes skipping the learner's own attempt
  easy, against the founder's second priority.
- `/.well-known/ai-catalog.json`: Learn has no MCP server.
- The QDEV connector reading Learn's `site.json` is a qdev-home change.

## Proposed CLAUDE.md paragraph

For the founder to adopt; this branch does not edit CLAUDE.md.

> **Agent access.** An AI agent is a first-class reader. `docs/agent-access.md`
> holds the rules (R1 to R5) and the map. The build writes `llms.txt`,
> `site.json`, a markdown copy of every public page and lesson, and
> `curriculum.json` with its answers in a separate file; the postbuild fails
> on any URL in them that the export does not hold. Nothing in them offers a
> backend that is off: the "Not available on this site" list is generated from
> the live-features switches, and `built-files.test.ts` checks the converted
> page copies against the same rules. A new widget kind needs a `fenceText`
> case, a summary in both languages and the agent contract
> (`widget-agent-contract.test.tsx`), and a new page an entry in
> `web/src/lib/agent/pages.json`, or the coverage tests fail. Answers never go
> inline with a question, and an agent sends the learner to commit on the site
> before it shows one.
