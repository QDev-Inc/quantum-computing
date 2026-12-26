import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import ts from "typescript";

/**
 * NO WORDS IN A WIDGET'S SOURCE.
 *
 * widgets-spanish.test.tsx renders the widgets in Spanish and looks for
 * English it already knows. This is the half that needs no list: it reads
 * the source of the hands-on layer and fails on any word written straight
 * into the markup, where the reader's language cannot reach it. A new button
 * captioned `Retry`, or a new `aria-label="Zoom in"`, fails here on the day
 * it is written, before anyone thinks to look at it under Spanish.
 *
 * What counts as a word written into the JSX:
 *
 *   text      JSX text between tags                      <button>Retry</button>
 *   naming    a literal in an attribute a reader or a    aria-label="Zoom in"
 *             screen reader gets (NAMING_ATTRIBUTES)     label={`${n} shots`}
 *   child     a literal inside a `{…}` child             {done ? "Yes" : "No"}
 *
 *   option    a literal under a naming key of an object    options={{ ariaLabel: "Code" }}
 *             handed to a component as a prop
 *
 * A literal handed to a function is not flagged: `t("widgets.x")` is the
 * fix, and a className helper is not prose.
 *
 * What it cannot see: a sentence built in a variable above the markup and
 * rendered by name. The graders and the summary lines were that shape, and
 * the rendered suite covers them.
 */

const WEB = join(__dirname, "..", "..");

/** The hands-on layer: every widget, the playground, and the pages item 19 named. */
const FILES = [
  ...readdirSync(join(WEB, "src/components/quantum"))
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => `src/components/quantum/${f}`),
  ...readdirSync(join(WEB, "src/components/playground"))
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => `src/components/playground/${f}`),
  "src/components/code-editor.tsx",
  "src/components/code-block.tsx",
  "src/components/section-card.tsx",
  "src/components/runbook-dashboard.tsx",
  "src/app/playground/page.tsx",
];

/**
 * Not scanned, and why. The hardware money surfaces render only where a QPU
 * backend is configured (the live site has none), and their copy is held in
 * the source on purpose, where
 * __tests__/infra/hardware-copy-honesty.test.ts reads it for claims the
 * deployed system cannot keep. Moving that copy to the dictionary would take
 * it out of that guard's sight, so it stays until the guard reads the
 * dictionary too.
 *
 * The submit panel is one such surface from top to bottom. The playground's
 * hardware panel is not: its export half (the OpenQASM, copy, download, the
 * byte count) is what every reader of the live site gets, so the file is
 * scanned and only the branch behind `configured ?` is left out.
 */
const HARDWARE_MONEY_SURFACES = new Set(["src/components/quantum/qpu-submit-panel.tsx"]);

/** Per file: the condition whose true branch is a hardware money surface. */
const MONEY_BRANCH: Record<string, string> = {
  "src/components/playground/hardware-panel.tsx": "configured",
};

/** Attributes whose value a reader sees or a screen reader speaks. */
const NAMING_ATTRIBUTES = new Set([
  "aria-label",
  "aria-valuetext",
  "aria-description",
  "aria-roledescription",
  "title",
  "placeholder",
  "alt",
  // Props of the shared widget parts that end up as one of the above.
  "label",
  "ariaLabel",
  "ariaValueText",
  "eyebrow",
  "note",
  "unitLabel",
  "display",
  "sub",
  "labelPrefix",
  "legend",
  "summary",
  "caption",
  "heading",
  "message",
]);

/**
 * English that is right where it is: names of algorithms, people and
 * methods, API identifiers and notation are the same in both languages.
 */
const LEFT_IN_ENGLISH = new Set([
  // Names.
  "Grover",
  "Fourier",
  "DeutschJozsa", // "Deutsch–Jozsa", its dash written as an entity
  "VQC",
  "VQE",
  "QAOA",
  "FCI",
  "HF",
  "STO-3G FCI",
  // Identifiers: a language tag, a dataset, two feature-map names, API names.
  "python",
  "py",
  "blobs",
  "angle",
  "iqp",
  "log_metric",
  "stopping_condition",
  "maxRuntimeInSeconds",
  // Notation.
  "iY) / 2",
  "rad",
  "iter",
  // One formula, as drawn (its exponent is a <sup>) and as read.
  "|ψ⟩ = cos(θ/2)|0⟩ + e",
  "sin(θ/2)|1⟩",
  "|ψ⟩ = cos(θ/2)|0⟩ + e^(iφ) sin(θ/2)|1⟩",
]);

const hasWord = (text: string) => /[A-Za-zÀ-ÿ]{2,}/.test(text);

/** JSX text with its entities dropped, so `&middot;` is not read as a word. */
const plain = (text: string) =>
  text
    .replace(/&[#\w]+;/g, "")
    .replace(/\s+/g, " ")
    .trim();

interface Hit {
  where: string;
  kind: "text" | "naming" | "child" | "option";
  text: string;
}

/** The static text of a literal: a template's own characters, without its slots. */
function staticText(node: ts.Node): string | null {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(" ");
  }
  return null;
}

/** Literals an expression can evaluate to, not counting what it hands to a function. */
function literalsOf(node: ts.Node, out: string[] = []): string[] {
  const own = staticText(node);
  if (own !== null) {
    out.push(own);
    // A template's slots can hold further literals: `${done ? "yes" : "no"}`.
    if (ts.isTemplateExpression(node)) {
      for (const span of node.templateSpans) literalsOf(span.expression, out);
    }
    return out;
  }
  if (ts.isCallExpression(node) || ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
    return out;
  }
  if (ts.isJsxFragment(node)) return out;
  // `a === "x" ? …`: the compared literal is not rendered.
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (
      op === ts.SyntaxKind.EqualsEqualsEqualsToken ||
      op === ts.SyntaxKind.ExclamationEqualsEqualsToken ||
      op === ts.SyntaxKind.EqualsEqualsToken ||
      op === ts.SyntaxKind.ExclamationEqualsToken
    ) {
      return out;
    }
  }
  if (ts.isConditionalExpression(node)) {
    literalsOf(node.whenTrue, out);
    literalsOf(node.whenFalse, out);
    return out;
  }
  ts.forEachChild(node, (child) => {
    literalsOf(child, out);
  });
  return out;
}

/**
 * The failure card that stands in for a block whose own JSON is wrong. Its
 * label is the fence language the author wrote and its message is for the
 * author, who writes the lessons in English. The card's frame ("… error:")
 * is in the dictionary.
 */
function isAuthoringError(attribute: ts.JsxAttribute): boolean {
  const tag = attribute.parent.parent.tagName.getText();
  return tag.endsWith("ErrorCard") || tag === "BoundaryError";
}

/** Is this property of an object literal written inside a JSX attribute's value? */
function isInsideJsxAttribute(node: ts.Node): boolean {
  for (let up: ts.Node | undefined = node.parent; up; up = up.parent) {
    if (ts.isJsxAttribute(up)) return true;
    if (ts.isCallExpression(up) || ts.isFunctionLike(up)) return false;
  }
  return false;
}

function scan(rel: string, sourceText?: string): Hit[] {
  const source = sourceText ?? readFileSync(join(WEB, rel), "utf8");
  const file = ts.createSourceFile(rel, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const hits: Hit[] = [];
  const at = (node: ts.Node) =>
    `${rel}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
  const flag = (node: ts.Node, kind: Hit["kind"], raw: string) => {
    const text = plain(raw);
    if (hasWord(text) && !LEFT_IN_ENGLISH.has(text)) hits.push({ where: at(node), kind, text });
  };

  const moneyCondition = MONEY_BRANCH[rel];

  const visit = (node: ts.Node) => {
    if (
      moneyCondition &&
      ts.isConditionalExpression(node) &&
      node.condition.getText() === moneyCondition
    ) {
      // The branch a configured QPU backend turns on is left to the honesty
      // guard; the other branch is what the live site renders.
      visit(node.condition);
      visit(node.whenFalse);
      return;
    }
    if (ts.isPropertyAssignment(node) && isInsideJsxAttribute(node)) {
      const name = ts.isStringLiteral(node.name) ? node.name.text : node.name.getText();
      if (NAMING_ATTRIBUTES.has(name)) {
        for (const text of literalsOf(node.initializer)) flag(node, "option", text);
      }
    }
    if (ts.isJsxText(node)) {
      flag(node, "text", node.text);
    } else if (ts.isJsxAttribute(node)) {
      const name = node.name.getText();
      const init = node.initializer;
      if (init && NAMING_ATTRIBUTES.has(name) && !isAuthoringError(node)) {
        if (ts.isStringLiteral(init)) flag(init, "naming", init.text);
        else if (ts.isJsxExpression(init) && init.expression) {
          for (const text of literalsOf(init.expression)) flag(init, "naming", text);
        }
      }
    } else if (
      ts.isJsxExpression(node) &&
      node.expression &&
      (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))
    ) {
      for (const text of literalsOf(node.expression)) flag(node, "child", text);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return hits;
}

describe("the hands-on layer's source", () => {
  it("covers the widget files", () => {
    expect(FILES.length).toBeGreaterThan(55);
    for (const rel of HARDWARE_MONEY_SURFACES) expect(FILES).toContain(rel);
    for (const rel of Object.keys(MONEY_BRANCH)) expect(FILES).toContain(rel);
    expect(FILES).toContain("src/components/code-block.tsx");
  });

  it.each(FILES.filter((rel) => !HARDWARE_MONEY_SURFACES.has(rel)))(
    "%s holds no words of its own",
    (rel) => {
      expect(scan(rel)).toEqual([]);
    },
  );

  it("finds a word when there is one", () => {
    // The scanner run on the one surface it is told to skip: if it found
    // nothing there, it would find nothing anywhere.
    const hits = scan("src/components/quantum/qpu-submit-panel.tsx");
    expect(hits.some((h) => h.kind === "text")).toBe(true);
    expect(hits.some((h) => h.kind === "naming")).toBe(true);
    expect(hits.some((h) => h.kind === "child")).toBe(true);
  });

  it("finds a word in an options object handed to a component", () => {
    // Monaco's name for its textarea is not an attribute: it sits in the
    // `options` prop.
    const rel = "src/components/code-editor.tsx";
    const real = readFileSync(join(WEB, rel), "utf8");
    expect(real).toContain('ariaLabel: t("widgets.editor.aria")');
    const english = real.replace('ariaLabel: t("widgets.editor.aria")', 'ariaLabel: "Editable Python code"');
    expect(scan(rel, english)).toEqual([
      expect.objectContaining({ kind: "option", text: "Editable Python code" }),
    ]);
  });

  it("reads the playground's export half and leaves only the configured branch", () => {
    const rel = "src/components/playground/hardware-panel.tsx";
    const real = readFileSync(join(WEB, rel), "utf8");
    // The branch that is left out does hold words, so the exemption is doing
    // something, and it is the only thing in the file that does.
    expect(real).toContain("Send to real hardware");
    expect(scan(rel)).toEqual([]);

    const slotted = 't("widgets.playground.bytes", {';
    expect(real).toContain(slotted);
    const english = real.replace(
      /\{t\("widgets\.playground\.bytes", \{[\s\S]*?\}\)\}/,
      "{compiled.bytes} bytes — submit cap {QASM_SUBMIT_BYTE_CAP} bytes",
    );
    expect(english).not.toBe(real);
    expect(scan(rel, english).map((h) => h.text)).toEqual(["bytes — submit cap", "bytes"]);
  });
});
