# Design: Learn

Learn (learn.quantumdev.io) is built on the **Quantum Design System**, the system quantumdev.io uses. The system is the source of truth. This document records how Learn applies it and the decisions Learn had to make on its own.

The working reference for the system is `DESIGN.md` and `tokens/` in `QDev-Inc/qdev-home`. `web/src/styles/qds/` holds byte-for-byte copies of the token files. Do not edit them here; copy them again when the system changes.

## The system in brief

- **Monochrome.** White `#FFFFFF`, satin black `#0F1013`, and a cold grey ramp between them. There is no accent hue: `--accent` is ink. No gradient, glow, drop shadow or fog.
- **Two themes.** The system's root is dark. `[data-theme="light"]` on `<html>` is light, and the site defaults to it. The operating system's setting is not consulted.
- **Thin.** Structure is a 1px hairline at 8% ink. Type runs at weights 200 to 400, with 500 and 600 only where hierarchy needs them.
- **Three faces.** Sora for display and UI. Jost 400, uppercase, +0.05em for names only. JetBrains Mono for anything machine-shaped: code, numbers, a domain, a wire label.
- **Small corners.** 2, 3, 4 and 6px. Nothing is a pill except a dot.
- **Still.** Hover and press change colour over 120ms. Nothing enters, slides, bounces or scales.
- **Sentence case, no emoji, no exclamation marks.**

## How the tokens reach the page

`globals.css` imports the system's five token files unlayered, then Tailwind. Where a token shares a name with a Tailwind theme variable, the system's value wins, so these utilities carry the system's scale:

| Utility | Value |
| --- | --- |
| `text-xs` to `text-6xl` | 12, 13, 18, 22, 28, 36, 48, 64, 88px (`text-base` is set to 15px, the system's body size) |
| `rounded-xs`, `-sm`, `-md`, `-lg` | 2, 3, 4, 6px (`rounded-xl` and up are set to 6px) |
| `leading-tight`, `-snug`, `-normal`, `-relaxed` | 1.05, 1.2, 1.5, 1.65 |
| `max-w-sm`, `-md`, `-lg`, `-xl` | 640, 960, 1200, 1440px |

For a fixed width, use an arbitrary value such as `max-w-[28rem]`.

The app's older token names (`--ink`, `--mut`, `--bd`, `--surface-1`, `--warm`) remain and resolve from the system's semantic tokens, so both themes follow from `colors.css`.

Colour in a component is always a token: `text-(--text-secondary)`, `border-(--bd)`, `bg-(--surface-accent-subtle)`. A test fails on any raw palette utility such as `text-gray-500` or `bg-white`.

## Layout

- **Nav.** The system's bar: sticky, 56px, the canvas at 80% over a 12px blur, a hairline bottom. The QDEV mark sits at the left with the product's lockup, "Learn", beside it. The links hang from the right in the label type, secondary ink, stepping to primary on hover. The current page's link is primary with a 1px ink underline on the bar's bottom edge. Below 1024px the links move to a second, scrollable row under the bar; that row scrolls away with the page and only the bar stays pinned (`--site-nav-h`, 57px with its hairline). On a lesson page below 1024px the bar also holds the button that opens the lesson list, at its left; nothing floats over the text.
- **Page edge.** Content hangs from the left edge with 32px of padding, 20px below 768px. There is no centred container.
- **Where to start.** Three rows on hairlines above the home page's learning path. Each row opens with two squares, filled for what a reader of that row can already do and hollow for what they cannot, then the sentence that says the same, then the lesson.
- **Sections.** Separated by a hairline and space, never by a colour band.
- **Footer.** A hairline top, the mark and the links on one line, the copyright and the domain in mono on another.
- **Lessons.** A fixed sidebar of the eight sections, the lesson at a reading measure, and an "On this page" rail from 1280px. A 1px ink line on the nav's hairline shows how far the reader has scrolled.
- **Chapters.** A lesson is listed as chapters, one per `##` heading; a long container section such as "Concepts" lists its `###` parts instead. A closed chapter is one row on a hairline: its index in mono, its title, its reading time and count of interactive exercises in mono, a square that is filled once read, and a chevron. One chapter is open to begin with, the first the reader has not finished or the one their link points into. An open chapter's heading stays pinned under the nav. "Mark read and continue" closes it and opens the next. Nothing animates: a chapter opens in place. A closed chapter stays in the document, so the browser's find-in-page reaches it and opens it.

## Type roles

| Role | Setting | Used for |
| --- | --- | --- |
| Display | Sora 200, up to 64px, -0.02em | The home page's statement |
| Page title | Sora 300, up to 48px | A page's or a lesson's title |
| Section title in prose | Sora 400, 28px, then 500, 22px | A lesson's second and third levels |
| Lockup | Jost 400, uppercase, +0.05em | "Learn" in the nav; section names on the home page |
| Body | Sora 400, 15px, line-height 1.65 in lessons | Text |
| Body large | Sora 300, 18px | A page's lede |
| Eyebrow | Sora 500, 11px, uppercase, +0.14em | A widget's or a panel's label |
| Mono | JetBrains Mono 400, 12 to 13px | Code, numbers, wire labels, the domain |

## One ink, so state is a form

The system has no hue, so nothing may depend on telling two colours apart. Every state that is a colour elsewhere is a different form here.

| State | Form |
| --- | --- |
| An option the learner has selected | Filled in ink |
| The true answer, after a reveal | A solid ink outline, with a check before its label |
| A wrong pick | A dashed outline, with a cross before its label |
| A verdict | A panel headed by its word, "Solved" or "Not quite", with a solid left rule for right and a dashed one for wrong |
| Caution | A dashed outline |
| A negative magnitude | A hollow bar, where a positive one is filled |
| A medal earned | A filled disc with a check; locked is a dashed ring |
| A chapter read | A filled square, where an unread one is hollow |
| Relative phase | Grey steps, with ink at zero phase |

## Components

- **Card.** The surface step inside a 1px outline with a 6px radius (`.glass`, a name kept from an earlier theme). No shadow.
- **Primary button.** The ink fill with on-accent text and 2px corners.
- **Secondary button.** A 1px outline that strengthens on hover.
- **Text action.** Ink with a 1px underline, the system's plain link action (`.text-action`).
- **Badge.** 20px tall, a 1px outline, 3px corners, 11px uppercase (`.badge`).
- **Data bar.** A 6px ink fill on the track, square-ended.
- **Circuit.** The system's circuit: wires in `--wire`, gate boxes on the canvas inside a `--border-strong` outline with 2px corners, mono labels, control dots and target rings in ink. Every gate family is drawn the same way; the label says which gate it is.
- **Code block.** The surface step inside a 1px outline. Syntax is monochrome: keywords in medium weight, names in primary ink, strings and numbers in secondary, comments italic. The in-lesson Python editor uses the same scheme.
- **Curriculum row.** One row on a hairline: the section's index in mono, its title, one line of summary, the notebook count in mono. The whole row is the link.

## The 3D figures

The home page carries two figures drawn in three.js (`src/components/welcome/scenes.tsx`): a dilution refrigerator and a wireframe Bloch sphere over ripples. Solids wear the satin body the QDEV mark wears and reflect a procedural studio; everything else is a hairline in ink.

Each figure turns about its vertical axis at 0.07 radians per second, the mark's own speed. The turn stops when the figure is off screen and under reduced motion, and a "Pause motion" control stops both figures (WCAG 2.2.2). A still of each figure, rendered from the scene by `scripts/scenes/render-posters.mjs`, is in the markup, so there is something to see before three.js loads, without script, and without WebGL. The still is ink on transparency and is shown inverted in the dark theme.

## Departures from the system

Each one is a recorded decision.

1. **A filled primary button.** quantumdev.io's home page has none. Learn is an application with forms and graded exercises, and uses the system's ink fill for the one primary action in a view.
2. **Cards.** Widgets, panels and the playground sit in outlined cards. The system's pages use rows on hairlines; an interactive widget needs a boundary.
3. **The eyebrow's line-height is 1.3**, where the system sets 1. Some of Learn's labels wrap on a phone.
4. **A 28px theme toggle with a 44px target.** The button draws at the system's 28px; an invisible 8px margin widens the pointer target.
5. **Two ambient figures.** The system lets one thing move by itself, the mark's turn. Learn has no hero mark; its two figures turn at the mark's speed and can be paused.
6. **KaTeX's math fonts** are the one typeface outside the system, as on quantumdev.io's posts.

## Where the system's values are written as literals

Three consumers cannot read a CSS variable. Each has a test that binds its literals to the token file, or a note saying why not.

- The Python editor's themes, `src/lib/editor-theme.ts` (bound by `__tests__/lib/editor-theme.test.ts`).
- The browser-chrome `themeColor` in `src/app/layout.tsx` (bound by `__tests__/app/theme-color.test.ts`).
- The 3D Bloch sphere's ring grey in `src/components/quantum/bloch-sphere-3d.tsx` (the system's gray-400, not bound).

## Do and don't

Do use a semantic token for every colour. Do check both themes with the toggle. Do give every state a form and a word.

Don't add a hue, a gradient, a glow or a shadow. Don't add a timed entrance or a hover lift. Don't use uppercase outside the lockup, the eyebrow and the badge. Don't use emoji.
