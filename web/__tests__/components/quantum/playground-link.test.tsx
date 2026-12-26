/**
 * @jest-environment jsdom
 *
 * "Open in Playground" on the lesson's circuit cards: at once where the card
 * only shows a circuit, and after an answer where the card asks about one.
 */
import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import { CircuitLab } from "@/components/quantum/circuit-lab";
import { WavefunctionScrubber } from "@/components/quantum/wavefunction-scrubber";
import { PredictWidget } from "@/components/quantum/predict-widget";
import { Challenge } from "@/components/quantum/challenge";
import { DebugCircuitWidget } from "@/components/quantum/debug-circuit-widget";
import { PlaygroundLink } from "@/components/quantum/playground-link";
import { MAX_SHARE_SRC, decodeShareHash } from "@/lib/circuit-url";

const link = () => screen.queryByRole("link", { name: /^open in playground/i });
/** What the playground would load from the link. */
const opens = () => {
  const href = link()!.getAttribute("href")!;
  expect(href).toMatch(/^\/playground#c=/);
  return decodeShareHash(href.slice(href.indexOf("#")));
};
const edit = (value: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value } });
const check = () => fireEvent.click(screen.getByRole("button", { name: "Check" }));

const predict = JSON.stringify({
  id: "pl-predict",
  prompt: "Which outcome is most likely?",
  program: "X 0\nCNOT 0 1",
  mode: "top-outcome",
});
const challenge = JSON.stringify({
  id: "pl-challenge",
  prompt: "Build a Bell pair.",
  starter: "H 0",
  target: { program: "H 0\nCNOT 0 1" },
  qubits: 2,
});
const debug = JSON.stringify({
  id: "pl-debug",
  prompt: "Fix the Bell pair.",
  broken: { program: "H 0\nCNOT 1 0" },
  target: { program: "H 0\nCNOT 0 1" },
  qubits: 2,
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

describe("Open in Playground", () => {
  it.each([
    ["live circuit", CircuitLab],
    ["scrubber", WavefunctionScrubber],
  ])("carries the %s card's circuit, and names its gates", (_, Card) => {
    render(<Card source={"H 0\nCNOT 0 1"} />);
    expect(opens()).toEqual({ src: "H 0\nCNOT 0 1" });
    expect(link()).toHaveAccessibleName("Open in Playground: H q0, CNOT 0→1");
    expect(link()).toHaveTextContent(/^Open in Playground$/);
  });

  it.each([
    ["live circuit", CircuitLab],
    ["scrubber", WavefunctionScrubber],
  ])("carries the angle set on the %s card's slider", (_, Card) => {
    render(<Card source="RY 0 theta" />);
    fireEvent.change(screen.getByRole("slider", { name: /rotation/i }), { target: { value: "1.2" } });
    expect(opens()!.src).toBe("RY 0 theta");
    expect(opens()!.t).toBeCloseTo(1.2, 1);
  });

  it("waits for a prediction, then opens the circuit asked about", () => {
    render(<PredictWidget source={predict} />);
    expect(link()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "|00⟩" }));
    expect(link()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /lock in/i }));
    expect(opens()).toEqual({ src: "X 0\nCNOT 0 1" });
  });

  it.each([
    ["challenge", Challenge, challenge],
    ["debug", DebugCircuitWidget, debug],
  ])("waits for a check on a %s card, then opens the learner's circuit, not the target", (_, Card, source) => {
    render(<Card source={source} />);
    expect(link()).toBeNull();
    edit("X 0\nCNOT 0 1");
    expect(link()).toBeNull();
    check();
    expect(opens()).toEqual({ src: "X 0\nCNOT 0 1" });
    // The verdict describes the checked text, and so does the link.
    edit("H 0\nCNOT 0 1");
    expect(link()).toBeNull();
    check();
    expect(opens()).toEqual({ src: "H 0\nCNOT 0 1" });
  });

  it.each([
    ["challenge", Challenge, challenge],
    ["debug", DebugCircuitWidget, debug],
    // Two qubits by its target alone.
    ["unsized challenge", Challenge, JSON.stringify({ ...JSON.parse(challenge), qubits: undefined })],
  ])("keeps the %s card's qubit count when the circuit leaves a qubit idle", (_, Card, source) => {
    render(<Card source={source} />);
    edit("X 0");
    check();
    expect(opens()).toEqual({ src: "qubits 2\nX 0" });
    // The name lists gates, and the qubit count is not one.
    expect(link()).toHaveAccessibleName("Open in Playground: X q0");
  });

  it("is not offered for text that is not a circuit", () => {
    render(<Challenge source={challenge} />);
    edit("HH 0");
    check();
    expect(link()).toBeNull();
  });

  it("stays off /review, where leaving would drop the batch", () => {
    render(<PredictWidget source={predict} surface="review" />);
    fireEvent.click(screen.getByRole("button", { name: "|00⟩" }));
    fireEvent.click(screen.getByRole("button", { name: /lock in/i }));
    expect(link()).toBeNull();
  });

  it("renders nothing for a circuit too long for a link", () => {
    render(<PlaygroundLink source={"X 0\n".repeat(MAX_SHARE_SRC / 4 + 1)} />);
    expect(link()).toBeNull();
  });
});
