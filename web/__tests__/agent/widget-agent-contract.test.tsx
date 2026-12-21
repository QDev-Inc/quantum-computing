/**
 * @jest-environment jsdom
 */
/**
 * THE AGENT CONTRACT OF EVERY WIDGET KIND (docs/agent-access.md, "Adding a
 * widget kind", step 4).
 *
 * An agent driving a browser reads and works a lesson through the
 * accessibility tree: roles, names and live regions. Each kind, mounted from
 * the first block of it in the English lessons (or a fixture below for a
 * kind no lesson uses yet), must give an agent
 *
 *   1. a named group or a heading to find it by;
 *   2. an accessible name on every control;
 *   3. a report of what changed: a live region, or, where every control is a
 *      slider, the slider's own aria-valuetext (announced as it moves); a
 *      widget with no control changes nothing and needs neither;
 *   4. canvases kept out of the tree (aria-hidden), the text carrying the state;
 *
 * and each graded check must, in addition,
 *
 *   5. offer exactly the options curriculum.json lists, in its order;
 *   6. say "solved" when given the reference answer from
 *      curriculum-answers.json, through its controls alone.
 */
import { WIDGET_COMPONENTS, installMatchMedia } from "../_support/widget-env";
import "@testing-library/jest-dom";
import { fireEvent, render, screen, within, cleanup } from "@testing-library/react";
import { computeAccessibleName } from "dom-accessibility-api";
import { WIDGET_LANGS } from "@/components/quantum/widget-langs";
import { fenceText } from "@/lib/agent/fence-text";
import { answersFor } from "@/lib/agent/curriculum";
import { parseChallenge } from "@/lib/challenge-schema";
import { WIDGET_FENCES } from "../_support/guides";

beforeAll(() => installMatchMedia());
beforeEach(() => localStorage.clear());
afterEach(cleanup);

/** Kinds no English lesson uses yet: a block written for this suite. */
const FIXTURES: Record<string, string> = {};

/** The first block of each kind in the English lessons; for a challenge, the first in the circuit language. */
function firstBlocks(): Record<string, string> {
  const out: Record<string, string> = { ...FIXTURES };
  for (const f of WIDGET_FENCES.filter((x) => x.guide.locale === "en")) {
    if (f.lang in out && !FIXTURES[f.lang]) continue;
    if (f.lang === "qchallenge" && parseChallenge(f.body).spec?.tier === "py") continue;
    out[f.lang] = f.body;
  }
  return out;
}
const BLOCKS = firstBlocks();

const CONTROL_ROLES = ["button", "checkbox", "radio", "slider", "spinbutton", "textbox", "combobox", "switch", "tab", "link", "listbox", "menuitem"];

it("has a block and a component for every kind the renderer knows", () => {
  expect(Object.keys(BLOCKS).sort()).toEqual([...WIDGET_LANGS].sort());
  expect(Object.keys(WIDGET_COMPONENTS).sort()).toEqual([...WIDGET_LANGS].sort());
});

describe.each([...WIDGET_LANGS].sort())("%s", (lang) => {
  const Widget = WIDGET_COMPONENTS[lang];
  const source = BLOCKS[lang];
  const mount = () => render(<Widget source={source} />);

  it("is found by a named group or a heading", () => {
    const { container } = mount();
    const groups = within(container).queryAllByRole("group").filter((g) => computeAccessibleName(g).trim());
    const regions = within(container).queryAllByRole("region").filter((g) => computeAccessibleName(g).trim());
    const headings = within(container).queryAllByRole("heading");
    expect(groups.length + regions.length + headings.length).toBeGreaterThan(0);
  });

  it("names every control", () => {
    const { container } = mount();
    const unnamed = CONTROL_ROLES.flatMap((role) =>
      within(container)
        .queryAllByRole(role)
        .filter((el) => !computeAccessibleName(el).trim())
        .map((el) => `${role}: ${el.outerHTML.slice(0, 120)}`),
    );
    expect(unnamed).toEqual([]);
  });

  it("reports what its controls change", () => {
    const { container } = mount();
    const controls = CONTROL_ROLES.flatMap((role) => within(container).queryAllByRole(role));
    if (!controls.length) return;
    const live = container.querySelectorAll('[aria-live], [role="status"], [role="alert"], [role="log"], output');
    const slidersSpeak = controls.every((c) => c.getAttribute("role") === "slider" || (c as HTMLInputElement).type === "range")
      && controls.every((c) => c.getAttribute("aria-valuetext"));
    expect(live.length > 0 || slidersSpeak).toBe(true);
  });

  it("keeps every canvas out of the accessibility tree", () => {
    const { container } = mount();
    const exposed = [...container.querySelectorAll("canvas")].filter((c) => !c.closest('[aria-hidden="true"]'));
    expect(exposed.map((c) => c.outerHTML.slice(0, 80))).toEqual([]);
  });
});

/** The status text an agent reads after answering: every live region's text. */
const liveText = (container: HTMLElement) =>
  [...container.querySelectorAll('[aria-live], [role="status"], [role="alert"]')].map((n) => n.textContent ?? "").join(" ");

/** The option button whose label reads as `value` (an option label is formatted: "$160.30", "1.00"). */
function optionFor(value: number): HTMLElement {
  const match = screen
    .getAllByRole("button")
    .filter((b) => /^[-$\d.,−+]+$/.test(b.textContent!.trim()))
    .find((b) => Math.abs(Number(b.textContent!.replace(/[$,]/g, "").replace("−", "-")) - value) < 1e-9);
  if (!match) throw new Error(`no option reads ${value}`);
  return match;
}

const ANSWER: Record<string, (ref: Record<string, unknown>) => void> = {
  qchallenge: (ref) => {
    fireEvent.change(screen.getByRole("textbox", { name: "Your circuit" }), { target: { value: String(ref.program) } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
  },
  qdebug: (ref) => {
    fireEvent.change(screen.getByRole("textbox", { name: "The circuit to fix" }), { target: { value: String(ref.program) } });
    fireEvent.click(screen.getByRole("button", { name: /^check$/i }));
  },
  qpredict: (ref) => {
    for (const o of ref.outcomes as string[]) {
      const box = screen.queryByRole("checkbox", { name: o });
      fireEvent.click(box ?? screen.getByRole("button", { name: o }));
      if (!box) break;
    }
    fireEvent.click(screen.getByRole("button", { name: /lock in/i }));
  },
  qexpect: (ref) => {
    fireEvent.click(optionFor(Number(ref.value)));
    fireEvent.click(screen.getByRole("button", { name: /lock in/i }));
  },
  qcostestimate: (ref) => {
    fireEvent.click(optionFor(Number(ref.dollars)));
    fireEvent.click(screen.getByRole("button", { name: /lock in/i }));
  },
  qblochtarget: (ref) => {
    // The exact fields commit on Enter or blur, as a typed value should.
    for (const [name, value] of [[/theta.*degrees/i, ref.thetaDeg], [/phi.*degrees/i, ref.phiDeg]] as const) {
      const field = screen.getByRole("spinbutton", { name });
      fireEvent.change(field, { target: { value: String(value) } });
      fireEvent.blur(field);
    }
    fireEvent.click(screen.getByRole("button", { name: /check position/i }));
  },
};

describe.each(Object.keys(ANSWER).sort())("%s, answered with the published reference", (lang) => {
  const Widget = WIDGET_COMPONENTS[lang];
  const source = BLOCKS[lang];

  it("offers the options curriculum.json lists, in its order", () => {
    const options = fenceText(lang, source, "en").options;
    if (!options?.length) return;
    render(<Widget source={source} />);
    const rendered = options.map((o) => screen.queryByRole("checkbox", { name: o }) ?? screen.queryByRole("button", { name: o }));
    expect(options.filter((_, i) => !rendered[i])).toEqual([]);
    const order = rendered.map((el) => el!.compareDocumentPosition(rendered[0]!));
    expect(order.slice(1).every((pos) => pos & Node.DOCUMENT_POSITION_PRECEDING)).toBe(true);
  });

  it("says solved", () => {
    const [ref] = Object.values(answersFor(lang, source)).map((a) => a.reference as Record<string, unknown>);
    const { container } = render(<Widget source={source} />);
    const before = liveText(container);
    ANSWER[lang](ref); // each fireEvent flushes on its own, as a real click does
    const after = liveText(container);
    expect(after).not.toBe(before);
    expect(after).toMatch(/\b(Solved|Correct|Fixed|On target)\b/);
    expect(after).not.toMatch(/Not quite/);
  });
});
