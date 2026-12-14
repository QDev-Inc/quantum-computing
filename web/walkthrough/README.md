# Course walkthrough

A browser pass over the whole course, the way a learner meets it. It runs
every night (`.github/workflows/walkthrough.yml`) and on demand:

```sh
cd web
npm run build        # the walkthrough drives the static export in web/out
npm run test:walk
```

It is separate from `npm run test:e2e`, which samples a few notebooks so a
pull request stays quick. This one covers everything and takes much longer.

| Spec | What it does | What a failure means |
|---|---|---|
| `lessons.walk.ts` | Opens each lesson in English and Spanish, opens every chapter and scrolls through it so every interactive block mounts. | A block rendered its error card (`data-widget-error`), a formula failed (`.katex-error`), a chapter opened empty, a script threw, or a request failed or left the site. |
| `notebooks.walk.ts` | Runs every browser-runnable notebook top to bottom in the JupyterLite lab, exercises unsolved. | A cell raised, a cell never ran, an exercise check passed without an answer, or a request failed or left the site. |

Both lists come from `src/lib/content-manifest.json`, so a new section or a
newly runnable notebook is walked without editing a spec.

What it cannot tell you: whether an exercise is solvable from what the lesson
taught, or whether an explanation is clear. `tests/test_exercise_checks.py`
proves each check accepts its stored answer; whether a person can get there is
a question for a reader, human or agent.
