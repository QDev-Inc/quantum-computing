import { readFileSync } from "fs";
import { join } from "path";
import { translate } from "@/i18n";

/**
 * A SPANISH LESSON NAMES A CONTROL AS THE WIDGET WRITES IT.
 *
 * Where a lesson's prose points at a control of the figure beside it ("the
 * Qubit A / Qubit B dropdowns below"), the Spanish prose must use the words
 * the Spanish widget shows. The widgets were English when the lessons were
 * translated, so the prose quoted English labels; once the widgets followed
 * the reader's language, a quoted label pointed at nothing on the page.
 *
 * Each row is one such mention: the lesson, the dictionary keys the sentence
 * quotes, and the English label it must no longer quote.
 */

const ROOT = join(__dirname, "..", "..", "..");
const es = (key: string) => translate("es", key);

const MENTIONS: { guide: string; quotes: string; stale: RegExp }[] = [
  {
    guide: "02-hardware",
    quotes: `${es("widgets.topology.qubitA")} / ${es("widgets.topology.qubitB")}`,
    stale: /Qubit A|Qubit B/,
  },
  {
    guide: "05-quantum-chemistry",
    quotes: `«${es("widgets.ham.applyTaper")}»`,
    stale: /interruptor de taper/,
  },
];

describe("Spanish lessons and the controls they point at", () => {
  it.each(MENTIONS)("$guide quotes the widget's own Spanish label", ({ guide, quotes, stale }) => {
    const text = readFileSync(join(ROOT, guide, "GUIDE.es.md"), "utf8");
    expect(text).toContain(quotes);
    expect(text).not.toMatch(stale);
  });

  it("the labels quoted are Spanish ones", () => {
    expect(es("widgets.topology.qubitA")).toBe("Cúbit A");
    expect(es("widgets.ham.applyTaper")).not.toBe(translate("en", "widgets.ham.applyTaper"));
  });
});
