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
  (`scripts/agent/build-agent-files.mjs`) fails otherwise. `/lab` is checked
  when the export holds it; `AGENT_REQUIRE_LAB=1` (set in `amplify.yml`) makes
  a missing lab fatal.
- **R2. No claim about a backend that is off.** Sign-in, sync, the tutor,
  review emails, billing and hardware runs are never offered. They appear only
  in a generated "Not available on this site" list, built from the
  live-features switches (`web/src/lib/agent/availability.ts`). When a switch
  turns on, its line disappears and nothing positive is added automatically:
  turning a backend on in the agent files is a deliberate edit.
- **R3. No model ids, account numbers, markup or margin math, and no email
  address** other than `info@quantumdev.io` and `support@quantumdev.io`, in any
  generated agent file (`__tests__/_support/agent-copy.ts`, `r3Hits`).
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
| `/robots.txt` | `src/app/robots.txt/route.ts` → `lib/agent/robots.ts` | Allows everything; a comment block names the agent files |
| `/site.json` | postbuild | Every public page with its full markdown (schema `site.v1`) |
| `/<page>/index.md`, `/index.md` | postbuild, `scripts/agent/html-to-markdown.mjs` | A markdown copy of each public HTML page, beside its `.html` |
| `/learn/<slug>/index.md`, `/es/learn/<slug>/index.md` | `src/app/(es/)learn/[section]/index.md/route.ts` → `lib/agent/lesson-markdown.ts` | Each lesson from its source, every widget written as a check block with hints, no answers |
| `/curriculum.json`, `/es/curriculum.json` | `lib/agent/curriculum.ts` | Lessons, chapters with minutes, notebooks with download and source URLs, glossary, and every check as a question with hints and its grading method |
| `/curriculum-answers.json`, `/es/…` | `lib/agent/curriculum.ts` (`curriculumAnswers`) | Reference answers, keyed by check id, for after an attempt |
| `/schemas/*.v1.schema.json` | `lib/agent/schemas.ts`, committed | JSON Schemas for the four data files and the playground share link; `UPDATE_AGENT_SCHEMAS=1 npx jest schemas-committed` rewrites them |
| `/agents`, `/es/agents` | `components/agents/agents-page-content.tsx` | The human-readable page for agents and for people who work with them |
| `/lab/files/<section>/notebooks/<file>.ipynb` | the lab build | Each notebook, linked as "Download .ipynb" on every notebook card |

In the pages themselves:

- **Every widget renders as text until it loads** (`lib/agent/fence-text.ts`,
  `WidgetPlaceholder` in `widget-fence.tsx`): title, summary, prompt, facts,
  starter or broken code, deterministic options, and hints behind one
  `<details>` per tier. A link to `#check-<id>` mounts that check on arrival.
- **Closed chapters are in the static HTML** as `data-closed`, not `hidden`.
- **schema.org markup** (`lib/agent/json-ld.ts`): a WebSite and a free Course
  on the home page, a LearningResource and BreadcrumbList on each lesson, a
  DefinedTermSet on the glossary index, a DefinedTerm on each term page. None
  of it names an offer, a price or an account.
- **Operable through the accessibility tree**: Monaco exposes its buffer; each
  runnable cell has a Plain text switch (`ql-editor-plain`, a browser
  preference that does not sync); Bloch angles take a typed value in degrees;
  playground errors name their line; the Runbook backup can be copied and
  pasted as text, and carries a read-only `summary` per lesson.
- **`scripts/check_notebook.py`** (also `make check-notebook NB=…`) runs a
  notebook headlessly and reports each exercise check as `correct`, `not_yet`,
  `not_attempted` or `error`, as text or JSON.

`web/src/lib/agent/pages.json` lists every route: public pages with whether
they have a Spanish twin and how their markdown is made, tools that are
browser-only, and exemptions (`/login`, `/auth/callback`, the e2e fixtures,
the Founding Ten gift pages), each with a reason.

`customHttp.yml` serves `.md` as `text/markdown`, `llms.txt` as `text/plain`,
`.ipynb` as `application/x-ipynb+json`, the JSON files with
`Access-Control-Allow-Origin: *`, and the lesson markdown with
`X-Robots-Tag: noindex` (lessons stay out of search until the founder decides
otherwise; see "Left out").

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

1. Ask the learner to commit an answer before you show anything.
2. If they are stuck or wrong, give hint 1, then hint 2, in order.
3. Grade their answer with the method in `grading`. qcsim reproduces the
   site's simulator. A circuit can be right without matching the reference.
4. Show the reference only after an attempt, and say it is one correct answer
   among many.
5. Send them to the check on the site (its url) so it joins their review
   schedule. Spaced review is where retention comes from.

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
4. Its controls need accessible names, a live status region, and a typed
   alternative to any drag (see `LabeledSlider`'s `exact`).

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
> the live-features switches. A new widget kind needs a `fenceText` case and a
> summary in both languages, and a new page an entry in
> `web/src/lib/agent/pages.json`, or the coverage tests fail. Answers never go
> inline with a question.
